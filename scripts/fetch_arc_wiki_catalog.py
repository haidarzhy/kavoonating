#!/usr/bin/env python3
"""Fetch the live ARC Raiders catalog from arcraiders.wiki MediaWiki Cargo API.

Generates database/data/arc_raiders_catalog.json with:
- All Cargo items + all Category:Weapons base weapons + weapon tiers & any referenced items
- All crafting recipes (including weapon craft/upgrade tiers and Research Station blueprints)
- All Speranza recycling and Topside salvaging outputs
- All Workshop / Hideout station upgrades
- Canonical direct https://arcraiders.wiki/w/images/... URLs via batched imageinfo queries

Uses sequential polite requests (~0.35s delay + retries) to avoid wiki rate-limit timeouts.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

API_URL = "https://arcraiders.wiki/w/api.php"
SOURCE_URL = "https://arcraiders.wiki"
USER_AGENT = "KavoonatingCatalogSync/1.0 (https://arcraiders.wiki; polite-sequential)"
REQUEST_DELAY_SEC = 0.35

RARITY_SORT_MAP = {
    "common": 1,
    "uncommon": 2,
    "rare": 3,
    "epic": 4,
    "legendary": 5,
    "amplified": 6,
}

ROMAN_TIERS = {"I": 1, "II": 2, "III": 3, "IV": 4}

STATION_IMAGE_FILES = {
    "Explosives Station": "File:Explosives Station 1.png",
    "Gear Bench": "File:Gear Bench 1.png",
    "Gunsmith": "File:Gunsmith 1.png",
    "Medical Lab": "File:Medical Lab 1.png",
    "Refiner": "File:Refiner 1.png",
    "Research Station": "File:Research Station 1.png",
    "Scrappy": "File:Scrappy.png",
    "Utility Station": "File:Utility Station 1.png",
    "Workbench": "File:Workbench 1.png",
}


def mw_api(params: dict[str, Any], retries: int = 4) -> dict[str, Any]:
    query = dict(params)
    query["format"] = "json"
    url = f"{API_URL}?{urllib.parse.urlencode(query)}"
    for attempt in range(retries):
        try:
            time.sleep(REQUEST_DELAY_SEC)
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            if attempt == retries - 1:
                raise RuntimeError(f"MediaWiki API failed after {retries} tries: {url}") from exc
            wait = 1.5 * (attempt + 1)
            print(f"  [retry {attempt + 1}/{retries}] {exc} — sleeping {wait:.1f}s", file=sys.stderr)
            time.sleep(wait)
    raise AssertionError("unreachable")


def cargo_query_all(tables: str, fields: str, order_by: str | None = None) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        params: dict[str, Any] = {
            "action": "cargoquery",
            "tables": tables,
            "fields": fields,
            "limit": 500,
            "offset": offset,
        }
        if order_by:
            params["order_by"] = order_by
        data = mw_api(params)
        batch = [entry["title"] for entry in data.get("cargoquery", [])]
        rows.extend(batch)
        if len(batch) < 500:
            break
        offset += 500
    return rows


def clean_text(raw: Any) -> str:
    if raw is None:
        return ""
    text = html.unescape(str(raw))
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    # Strip [[Page|Label]] -> Label and [[Page]] -> Page
    text = re.sub(r"\[\[[^|\]]+\|([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"\[\[([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"'''?", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def slugify(name: str) -> str:
    s = html.unescape(name).strip().lower()
    s = s.replace("&", " and ")
    s = re.sub(r"['\"`’“”]", "", s)
    s = re.sub(r"[^a-z0-9]+", "-", s)
    s = re.sub(r"-+", "-", s).strip("-")
    return s


def parse_float(raw: Any) -> float | None:
    s = clean_text(raw).replace(",", "")
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    return float(m.group(0)) if m else None


def parse_int(raw: Any) -> int | None:
    s = clean_text(raw).replace(",", "")
    m = re.search(r"-?\d+", s)
    return int(m.group(0)) if m else None


def normalize_rarity(raw_rarity: Any, raw_sort: Any = None, item_type: str = "") -> tuple[str, int]:
    r = clean_text(raw_rarity)
    if r:
        key = r.lower()
        canonical = r.title() if key in RARITY_SORT_MAP else r
        sort_val = RARITY_SORT_MAP.get(key)
        if sort_val is None:
            sort_val = parse_int(raw_sort) or 0
        return canonical, sort_val
    sort_val = parse_int(raw_sort)
    if sort_val and sort_val > 0:
        inv = {v: k.title() for k, v in RARITY_SORT_MAP.items()}
        return inv.get(sort_val, "Common"), sort_val
    if item_type in ("Blueprint", "Quest Item"):
        return "Common", 1
    return "Common", 1


def normalize_file_title(raw: str | None) -> str | None:
    if not raw:
        return None
    val = clean_text(raw)
    if not val:
        return None
    if not val.lower().startswith("file:"):
        val = f"File:{val}"
    return val


def resolve_image_urls(file_titles: set[str]) -> dict[str, str]:
    """Batch-resolve MediaWiki File: titles to canonical direct image URLs."""
    resolved: dict[str, str] = {}
    unique_titles = sorted({t for t in file_titles if t})
    batch_size = 50
    for i in range(0, len(unique_titles), batch_size):
        batch = unique_titles[i : i + batch_size]
        res = mw_api(
            {
                "action": "query",
                "prop": "imageinfo",
                "iiprop": "url",
                "redirects": 1,
                "titles": "|".join(batch),
            }
        )
        query = res.get("query", {})
        norm_map = {n["from"]: n["to"] for n in query.get("normalized", [])}
        redir_map = {r["from"]: r["to"] for r in query.get("redirects", [])}
        pages_by_title: dict[str, str] = {}
        for page in query.get("pages", {}).values():
            ii = page.get("imageinfo")
            if ii and ii[0].get("url"):
                pages_by_title[page["title"]] = ii[0]["url"]

        for orig in batch:
            cur = norm_map.get(orig, orig)
            cur = redir_map.get(cur, cur)
            if cur in pages_by_title:
                resolved[orig] = pages_by_title[cur]
                resolved[cur] = pages_by_title[cur]
    return resolved


def parse_infobox_weapon(wikitext: str) -> dict[str, str]:
    """Extract key=value fields from {{Infobox weapon ...}}."""
    m = re.search(r"\{\{\s*Infobox\s+weapon\b", wikitext, re.IGNORECASE)
    if not m:
        return {}
    start = m.end()
    depth = 2
    idx = start
    while idx < len(wikitext) and depth > 0:
        if wikitext[idx : idx + 2] == "{{":
            depth += 2
            idx += 2
        elif wikitext[idx : idx + 2] == "}}":
            depth -= 2
            idx += 2
        else:
            idx += 1
    block = wikitext[start : max(start, idx - 2)]
    fields: dict[str, str] = {}
    for line in block.splitlines():
        line = line.strip()
        if not line.startswith("|"):
            continue
        if "=" not in line:
            continue
        k, v = line[1:].split("=", 1)
        fields[k.strip().lower()] = v.strip()
    return fields


def fetch_weapons() -> list[dict[str, Any]]:
    cm = mw_api(
        {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": "Category:Weapons",
            "cmnamespace": 0,
            "cmlimit": 100,
        }
    )
    titles = sorted(p["title"] for p in cm.get("query", {}).get("categorymembers", []))
    weapons: list[dict[str, Any]] = []
    for i in range(0, len(titles), 50):
        batch = titles[i : i + 50]
        res = mw_api(
            {
                "action": "query",
                "prop": "revisions",
                "rvprop": "content",
                "rvslots": "main",
                "titles": "|".join(batch),
            }
        )
        for page in res.get("query", {}).get("pages", {}).values():
            title = page["title"]
            revs = page.get("revisions", [])
            wikitext = revs[0].get("slots", {}).get("main", {}).get("*", "") if revs else ""
            box = parse_infobox_weapon(wikitext)
            name = clean_text(box.get("name")) or title
            rarity, rarity_sort = normalize_rarity(box.get("rarity"))
            weapon_class = clean_text(box.get("type"))
            ammo = clean_text(box.get("ammo"))
            quote = clean_text(box.get("weaponquote"))
            desc_parts = [p for p in [quote, f"{weapon_class} ({ammo})" if weapon_class and ammo else weapon_class] if p]
            description = " — ".join(desc_parts) if desc_parts else f"{name} weapon."
            raw_sell = html.unescape(box.get("sellprice", ""))
            tier_prices = [
                parse_int(part)
                for part in re.split(r"<br\s*/?>|\n", raw_sell, flags=re.IGNORECASE)
                if parse_int(part) is not None
            ]
            weapons.append(
                {
                    "name": name,
                    "wiki_page": title,
                    "image_file": normalize_file_title(box.get("image")),
                    "rarity": rarity,
                    "rarity_sort": rarity_sort,
                    "description": description,
                    "weight": parse_float(box.get("weight")),
                    "stack_size": 1,
                    "sell_price": tier_prices[0] if tier_prices else None,
                    "tier_prices": tier_prices,
                }
            )
    weapons.sort(key=lambda w: w["name"])
    return weapons


def split_weapon_tier(name: str, base_weapons_by_lower: dict[str, dict[str, Any]]) -> tuple[dict[str, Any], int] | None:
    m = re.match(r"^(.+?)\s+(I|II|III|IV)$", name.strip())
    if not m:
        return None
    base_name = m.group(1).strip()
    tier = ROMAN_TIERS[m.group(2)]
    base = base_weapons_by_lower.get(base_name.lower())
    if base:
        return base, tier
    return None


EXTRA_IMAGE_FALLBACKS = {
    "Gun Parts": "File:Simple Gun Parts.png",
}


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    out_path = repo_root / "database" / "data" / "arc_raiders_catalog.json"

    print("1/6 Fetching Cargo table: items...")
    raw_items = cargo_query_all(
        "items",
        "_pageName=page,name,image,rarity,description,type,raritysort,location,weight,stacksize,sellprice",
        order_by="_pageName",
    )
    print(f"    -> {len(raw_items)} Cargo items")

    print("2/6 Fetching Category:Weapons pages...")
    base_weapons = fetch_weapons()
    print(f"    -> {len(base_weapons)} base weapons")

    print("3/6 Fetching Cargo table: crafting...")
    raw_crafting = cargo_query_all(
        "crafting",
        "_pageName=page,resultItem,resultQty,ingredients,requireBlueprint,requireStation,requireSkill",
        order_by="resultItem",
    )
    print(f"    -> {len(raw_crafting)} crafting rows")

    print("4/6 Fetching Cargo table: recycling...")
    raw_recycling = cargo_query_all(
        "recycling",
        "_pageName=page,recipeType,inputItem,outputItem,outputQty",
        order_by="inputItem",
    )
    print(f"    -> {len(raw_recycling)} recycling/salvaging rows")

    print("5/6 Fetching Cargo table: workshopUpgrades...")
    raw_upgrades = cargo_query_all(
        "workshopUpgrades",
        "_pageName=page,station,stationLevel,itemPage,itemName,qty",
        order_by="station,stationLevel",
    )
    print(f"    -> {len(raw_upgrades)} workshop upgrade rows")

    # Detect duplicate display names in Cargo items (e.g. "Colorful Shoes (Rare/Epic/Legendary)")
    raw_name_counts: dict[str, int] = {}
    for row in raw_items:
        n = (clean_text(row.get("name")) or clean_text(row.get("page"))).lower()
        if n:
            raw_name_counts[n] = raw_name_counts.get(n, 0) + 1

    # Build item registry keyed by lowercase name AND slug
    items_by_slug: dict[str, dict[str, Any]] = {}
    name_to_slug: dict[str, str] = {}
    file_requests: set[str] = set(STATION_IMAGE_FILES.values()) | set(EXTRA_IMAGE_FALLBACKS.values())
    item_file_map: dict[str, str] = {}  # slug -> File:...
    tier_candidate_files: dict[str, str] = {}  # slug -> optional File:WeaponName I.png

    def register_item(record: dict[str, Any], image_file: str | None) -> str:
        name = clean_text(record["name"])
        slug = slugify(name)
        if not slug:
            raise ValueError(f"Empty slug for item name: {record!r}")

        # Avoid name or slug collisions cleanly
        if name.lower() in name_to_slug:
            return name_to_slug[name.lower()]
        if slug in items_by_slug:
            existing = items_by_slug[slug]
            name_to_slug[name.lower()] = existing["slug"]
            return existing["slug"]

        record["name"] = name
        record["slug"] = slug
        items_by_slug[slug] = record
        name_to_slug[name.lower()] = slug
        wiki_page = record.get("wiki_page") or name
        if wiki_page.lower() not in name_to_slug:
            name_to_slug[wiki_page.lower()] = slug
        if image_file:
            item_file_map[slug] = image_file
            file_requests.add(image_file)
        return slug

    # Register Cargo items
    for row in raw_items:
        base_name = clean_text(row.get("name")) or clean_text(row.get("page"))
        if not base_name:
            continue
        wiki_page = clean_text(row.get("page")) or base_name
        name = wiki_page if raw_name_counts.get(base_name.lower(), 0) > 1 else base_name
        item_type = clean_text(row.get("type")) or "Misc"
        rarity, rarity_sort = normalize_rarity(row.get("rarity"), row.get("raritysort"), item_type)
        raw_locs = clean_text(row.get("location"))
        locations = sorted({loc.strip() for loc in raw_locs.split(",") if loc.strip()})
        image_file = normalize_file_title(row.get("image"))
        register_item(
            {
                "slug": "",
                "name": name,
                "wiki_page": wiki_page,
                "image_url": "",
                "rarity": rarity,
                "rarity_sort": rarity_sort,
                "item_type": item_type,
                "locations": locations,
                "description": clean_text(row.get("description")),
                "weight": parse_float(row.get("weight")),
                "stack_size": parse_int(row.get("stacksize")),
                "sell_price": parse_int(row.get("sellprice")),
                "is_weapon": False,
                "base_weapon": None,
                "tier": None,
            },
            image_file,
        )

    # Register base weapons
    base_weapons_by_lower: dict[str, dict[str, Any]] = {}
    for w in base_weapons:
        base_weapons_by_lower[w["name"].lower()] = w
        base_weapons_by_lower[w["wiki_page"].lower()] = w
        register_item(
            {
                "slug": "",
                "name": w["name"],
                "wiki_page": w["wiki_page"],
                "image_url": "",
                "rarity": w["rarity"],
                "rarity_sort": w["rarity_sort"],
                "item_type": "Weapon",
                "locations": [],
                "description": w["description"],
                "weight": w["weight"],
                "stack_size": w["stack_size"],
                "sell_price": w["sell_price"],
                "is_weapon": True,
                "base_weapon": w["name"],
                "tier": None,
            },
            w["image_file"],
        )

    # Collect every item name referenced in crafting, recycling, and workshopUpgrades
    referenced_names: dict[str, str] = {}  # lower -> display name

    def note_ref(raw_name: str, wiki_page_hint: str | None = None) -> str:
        name = clean_text(raw_name)
        if not name:
            return ""
        if name.lower() not in referenced_names:
            referenced_names[name.lower()] = name
        return name

    parsed_crafting_raw: list[dict[str, Any]] = []
    for row in raw_crafting:
        result_name = note_ref(row.get("resultItem", ""))
        if not result_name:
            continue
        result_qty = parse_int(row.get("resultQty")) or 1
        if result_qty < 1:
            result_qty = 1
        station = clean_text(row.get("requireStation")) or None
        require_blueprint = bool(clean_text(row.get("requireBlueprint")))
        require_skill = clean_text(row.get("requireSkill")) or None

        raw_ing = html.unescape(row.get("ingredients") or "")
        ing_counts: dict[str, int] = {}
        ing_order: list[str] = []
        for token in raw_ing.split(","):
            token = token.strip()
            if not token:
                continue
            parts = [p.strip() for p in token.split(":")]
            if len(parts) < 2:
                continue
            ing_name = note_ref(parts[0], parts[2] if len(parts) >= 3 else None)
            qty = parse_int(parts[1])
            if not ing_name or qty is None or qty <= 0:
                continue
            if ing_name not in ing_counts:
                ing_order.append(ing_name)
                ing_counts[ing_name] = 0
            ing_counts[ing_name] += qty

        if not ing_order:
            continue

        parsed_crafting_raw.append(
            {
                "result_name": result_name,
                "result_qty": result_qty,
                "station": station,
                "require_blueprint": require_blueprint,
                "require_skill": require_skill,
                "ingredients": [(n, ing_counts[n]) for n in ing_order],
            }
        )

    parsed_salvage_raw: list[tuple[str, str, int, str]] = []
    for row in raw_recycling:
        method = clean_text(row.get("recipeType")).lower()
        if method not in ("recycling", "salvaging"):
            continue
        in_name = note_ref(row.get("inputItem", ""))
        out_name = note_ref(row.get("outputItem", ""))
        qty = parse_int(row.get("outputQty"))
        if not in_name or not out_name or qty is None or qty <= 0:
            continue
        parsed_salvage_raw.append((in_name, out_name, qty, method))

    parsed_upgrades_raw: dict[tuple[str, int], dict[str, int]] = {}
    for row in raw_upgrades:
        station = clean_text(row.get("station"))
        level = parse_int(row.get("stationLevel"))
        item_name = note_ref(row.get("itemName") or row.get("itemPage") or "")
        qty = parse_int(row.get("qty"))
        if not station or level is None or level < 1 or not item_name or qty is None or qty <= 0:
            continue
        key = (station, level)
        reqs = parsed_upgrades_raw.setdefault(key, {})
        reqs[item_name] = reqs.get(item_name, 0) + qty

    # Resolve any referenced items not yet in items_by_slug (weapon tiers + currencies/extras)
    missing_non_weapon: list[str] = []
    for lower_name, display_name in sorted(referenced_names.items()):
        if lower_name in name_to_slug or slugify(display_name) in items_by_slug:
            if lower_name not in name_to_slug:
                name_to_slug[lower_name] = slugify(display_name)
            continue
        tier_match = split_weapon_tier(display_name, base_weapons_by_lower)
        if tier_match:
            base, tier = tier_match
            tier_prices = base.get("tier_prices", [])
            sell_price = tier_prices[tier - 1] if 0 <= tier - 1 < len(tier_prices) else base["sell_price"]
            tier_slug = register_item(
                {
                    "slug": "",
                    "name": display_name,
                    "wiki_page": base["wiki_page"],
                    "image_url": "",
                    "rarity": base["rarity"],
                    "rarity_sort": base["rarity_sort"],
                    "item_type": "Weapon",
                    "locations": [],
                    "description": base["description"],
                    "weight": base["weight"],
                    "stack_size": 1,
                    "sell_price": sell_price,
                    "is_weapon": True,
                    "base_weapon": base["name"],
                    "tier": tier,
                },
                base["image_file"],
            )
            # Also try tier-specific wiki file if it exists (e.g. File:Ferro I.png)
            cand_file = f"File:{display_name}.png"
            tier_candidate_files[tier_slug] = cand_file
            file_requests.add(cand_file)
        else:
            missing_non_weapon.append(display_name)

    # Fetch extra metadata/image guesses for any non-weapon referenced items (e.g. Research Points)
    if missing_non_weapon:
        print(f"    -> Resolving {len(missing_non_weapon)} extra referenced items: {missing_non_weapon}")
        extra_meta: dict[str, dict[str, Any]] = {}
        for i in range(0, len(missing_non_weapon), 50):
            batch = missing_non_weapon[i : i + 50]
            res = mw_api(
                {
                    "action": "query",
                    "prop": "pageimages|extracts",
                    "piprop": "original",
                    "exintro": 1,
                    "explaintext": 1,
                    "exsentences": 2,
                    "redirects": 1,
                    "titles": "|".join(batch),
                }
            )
            query = res.get("query", {})
            norm_map = {n["from"]: n["to"] for n in query.get("normalized", [])}
            redir_map = {r["from"]: r["to"] for r in query.get("redirects", [])}
            by_title = {p["title"]: p for p in query.get("pages", {}).values()}
            for name in batch:
                cur = redir_map.get(norm_map.get(name, name), norm_map.get(name, name))
                if cur in by_title:
                    extra_meta[name] = by_title[cur]

        for name in missing_non_weapon:
            page = extra_meta.get(name, {})
            page_title = page.get("title", name)
            desc = clean_text(page.get("extract", ""))
            orig_url = page.get("original", {}).get("source", "")
            cand_file = EXTRA_IMAGE_FALLBACKS.get(name, f"File:{name}.png")
            file_requests.add(cand_file)
            item_type = "Currency" if "point" in name.lower() or "coin" in name.lower() else "Misc"
            slug = register_item(
                {
                    "slug": "",
                    "name": name,
                    "wiki_page": page_title,
                    "image_url": orig_url,
                    "rarity": "Common",
                    "rarity_sort": 1,
                    "item_type": item_type,
                    "locations": [],
                    "description": desc,
                    "weight": None,
                    "stack_size": None,
                    "sell_price": None,
                    "is_weapon": False,
                    "base_weapon": None,
                    "tier": None,
                },
                cand_file,
            )
            # Also try Icon_{name}.png for currencies like Research Points
            icon_cand = f"File:Icon {name}.png"
            tier_candidate_files[slug] = icon_cand
            file_requests.add(icon_cand)

    print(f"6/6 Resolving {len(file_requests)} wiki image URLs via batched imageinfo...")
    resolved_urls = resolve_image_urls(file_requests)
    print(f"    -> Resolved {len(resolved_urls)} canonical file mappings")

    # Apply canonical image URLs to items
    for slug, item in items_by_slug.items():
        # Prefer tier-specific image if present on wiki, else registered image_file, else existing image_url
        tier_cand = tier_candidate_files.get(slug)
        base_file = item_file_map.get(slug)
        if tier_cand and tier_cand in resolved_urls:
            item["image_url"] = resolved_urls[tier_cand]
        elif base_file and base_file in resolved_urls:
            item["image_url"] = resolved_urls[base_file]
        elif not item.get("image_url"):
            item["image_url"] = ""

    def resolve_slug(name: str) -> str:
        key = clean_text(name).lower()
        if key in name_to_slug:
            return name_to_slug[key]
        s = slugify(name)
        if s in items_by_slug:
            return s
        raise KeyError(f"Unresolved item reference: {name!r}")

    # Finalize crafting_recipes (deduplicate exact duplicate recipes)
    crafting_recipes: list[dict[str, Any]] = []
    seen_recipes: set[tuple[Any, ...]] = set()
    for r in parsed_crafting_raw:
        res_slug = resolve_slug(r["result_name"])
        ing_list = [{"item_slug": resolve_slug(n), "qty": q} for n, q in r["ingredients"]]
        dedup_key = (
            res_slug,
            r["result_qty"],
            r["station"],
            r["require_blueprint"],
            r["require_skill"],
            tuple((x["item_slug"], x["qty"]) for x in ing_list),
        )
        if dedup_key in seen_recipes:
            continue
        seen_recipes.add(dedup_key)
        crafting_recipes.append(
            {
                "result_slug": res_slug,
                "result_qty": r["result_qty"],
                "station": r["station"],
                "require_blueprint": r["require_blueprint"],
                "require_skill": r["require_skill"],
                "ingredients": ing_list,
            }
        )
    crafting_recipes.sort(key=lambda x: (x["result_slug"], x["station"] or "", len(x["ingredients"])))

    # Finalize salvage_outputs (deduplicate by (input_slug, output_slug, method))
    salvage_dedup: dict[tuple[str, str, str], int] = {}
    for in_name, out_name, qty, method in parsed_salvage_raw:
        key = (resolve_slug(in_name), resolve_slug(out_name), method)
        if key not in salvage_dedup or qty > salvage_dedup[key]:
            salvage_dedup[key] = qty
    salvage_outputs = [
        {
            "input_slug": inp,
            "output_slug": out,
            "output_qty": qty,
            "method": method,
        }
        for (inp, out, method), qty in sorted(salvage_dedup.items())
    ]

    # Finalize workshop_upgrades
    workshop_upgrades: list[dict[str, Any]] = []
    for (station, level), req_map in sorted(parsed_upgrades_raw.items(), key=lambda kv: (slugify(kv[0][0]), kv[0][1])):
        station_slug = slugify(station)
        station_file = STATION_IMAGE_FILES.get(station, f"File:{station} 1.png")
        station_image_url = resolved_urls.get(station_file, "")
        reqs = sorted(
            [{"item_slug": resolve_slug(n), "qty": q} for n, q in req_map.items()],
            key=lambda x: x["item_slug"],
        )
        workshop_upgrades.append(
            {
                "station": station,
                "station_slug": station_slug,
                "level": level,
                "station_image_url": station_image_url,
                "requirements": reqs,
            }
        )

    items_list = sorted(items_by_slug.values(), key=lambda x: x["slug"])

    catalog = {
        "generated_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": SOURCE_URL,
        "items": items_list,
        "crafting_recipes": crafting_recipes,
        "salvage_outputs": salvage_outputs,
        "workshop_upgrades": workshop_upgrades,
    }

    # --- Strict Integrity Assertions ---
    item_slugs = {it["slug"] for it in items_list}
    item_names = {it["name"] for it in items_list}
    assert len(item_slugs) == len(items_list), "Duplicate item slugs detected!"
    assert len(item_names) == len(items_list), "Duplicate item names detected!"
    assert all(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", s) for s in item_slugs), "Invalid slug format!"

    for r in crafting_recipes:
        assert r["result_slug"] in item_slugs, f"Dangling recipe result_slug: {r['result_slug']}"
        assert r["result_qty"] >= 1, f"Invalid result_qty: {r}"
        assert len(r["ingredients"]) >= 1, f"Empty ingredients: {r}"
        for ing in r["ingredients"]:
            assert ing["item_slug"] in item_slugs, f"Dangling ingredient slug: {ing['item_slug']}"
            assert ing["qty"] >= 1, f"Invalid ingredient qty: {ing}"

    seen_salvage: set[tuple[str, str, str]] = set()
    for s in salvage_outputs:
        assert s["input_slug"] in item_slugs, f"Dangling salvage input_slug: {s['input_slug']}"
        assert s["output_slug"] in item_slugs, f"Dangling salvage output_slug: {s['output_slug']}"
        assert s["output_qty"] >= 1, f"Invalid salvage output_qty: {s}"
        assert s["method"] in ("recycling", "salvaging"), f"Invalid method: {s['method']}"
        k = (s["input_slug"], s["output_slug"], s["method"])
        assert k not in seen_salvage, f"Duplicate salvage row: {k}"
        seen_salvage.add(k)

    seen_upgrades: set[tuple[str, int]] = set()
    for u in workshop_upgrades:
        k = (u["station_slug"], u["level"])
        assert k not in seen_upgrades, f"Duplicate workshop upgrade: {k}"
        seen_upgrades.add(k)
        assert u["level"] >= 1
        assert u["station_image_url"].startswith("https://arcraiders.wiki/w/images/"), (
            f"Missing station image URL for {u['station']}: {u['station_image_url']}"
        )
        assert len(u["requirements"]) >= 1
        for req in u["requirements"]:
            assert req["item_slug"] in item_slugs, f"Dangling upgrade requirement slug: {req['item_slug']}"
            assert req["qty"] >= 1

    assert len(items_list) >= 600, f"Unexpectedly low item count: {len(items_list)}"
    assert len(crafting_recipes) >= 250, f"Unexpectedly low recipe count: {len(crafting_recipes)}"
    assert len(salvage_outputs) >= 900, f"Unexpectedly low salvage count: {len(salvage_outputs)}"
    assert len(workshop_upgrades) >= 20, f"Unexpectedly low upgrade count: {len(workshop_upgrades)}"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    weapons_total = sum(1 for i in items_list if i["is_weapon"])
    base_weapons_total = sum(1 for i in items_list if i["is_weapon"] and i["tier"] is None)
    weapon_tiers_total = sum(1 for i in items_list if i["is_weapon"] and i["tier"] is not None)
    missing_images = [i["name"] for i in items_list if not i["image_url"]]
    rec_count = sum(1 for s in salvage_outputs if s["method"] == "recycling")
    salv_count = sum(1 for s in salvage_outputs if s["method"] == "salvaging")

    print("\n=== CATALOG GENERATED & VERIFIED ===")
    print(f"Output: {out_path} ({out_path.stat().st_size // 1024} KB)")
    print(f"Items total: {len(items_list)} (weapons: {weapons_total} = {base_weapons_total} base + {weapon_tiers_total} tiers)")
    print(f"Items with image_url: {len(items_list) - len(missing_images)}/{len(items_list)}")
    if missing_images:
        print(f"Items missing image_url ({len(missing_images)}): {missing_images}")
    print(f"Crafting recipes: {len(crafting_recipes)}")
    print(f"Salvage outputs: {len(salvage_outputs)} (recycling={rec_count}, salvaging={salv_count})")
    print(f"Workshop upgrades: {len(workshop_upgrades)} across {len({u['station'] for u in workshop_upgrades})} stations")


if __name__ == "__main__":
    main()
