# Kavoonating — ARC Raiders Duo Loot, Crafting & Salvaging Helper

A shared Speranza ops companion for two Raiders (Arkadiy and Vitalii) playing **ARC Raiders**, built with **Laravel for Rust**, **Inertia v3**, **React**, **TypeScript**, and **Tailwind CSS v4**.

**Live App (Laravel Cloud):** [https://kavoonating-production-he0h5o.laravel.cloud/](https://kavoonating-production-he0h5o.laravel.cloud/)  
**MCP Endpoint (Authless Read-Write):** `https://kavoonating-production-he0h5o.laravel.cloud/mcp`

---

## Why Kavoonating Exists

When two Raiders drop topside together, half the run is answering the same frantic questions over voice chat:

- *"Do we still need Rusted Tools for Gunsmith 2, or can I drop them?"*
- *"Should I extract with this Damaged ARC Motion Core to recycle in Speranza, or salvage it topside right now?"*
- *"Which random junk actually breaks down into the Mechanical Components we need to upgrade our Ferro?"*

Kavoonating turns the live [arcraiders.wiki](https://arcraiders.wiki) item, crafting, recycling, salvaging, and workshop upgrade catalog (with direct wiki artwork) into a shared duo loot planner:

- **Shared Duo Goals** — Track what both Raiders need across **Workshop Upgrades** (Scrappy, Gunsmith, Gear Bench, Medical Lab, Explosives Station, Utility Station, Refiner, Research Station), **Arms & Weapon Upgrades**, **Normal Play / Loadouts**, and **Quests**.
- **Shared Stash & Exclusions** — Keep a live count of what's already in your stash (shared or per-Raider) and explicitly mark items as **"Not Needed" (Excluded)** so the planner never tells you to haul back stuff you've decided to ignore.
- **Multi-Level Craft, Recycle & Salvage Graph Solver** — Automatically traces:
  - Direct needs minus current stash
  - **Multi-level crafting chains** (e.g. weapon tiers and refined → basic components)
  - **Speranza recycling** vs. **Topside salvaging** outputs
  - **Combined salvage → craft chains** (e.g. a topside recyclable → raw material → crafted component → goal target)
  - **Ready in Stash actions** (surplus items already in your stash you can recycle or craft right now)
- **Recipe Tree (Bill of Materials)** — Every goal expanded through all craft levels with quantities, the shared stash taken off once across goals, and a combined topside shopping list. Recycle/salvage alternatives never suggest breaking down something the same plan still needs, and recipe loops are cut.
- **Workshop** — Bench cards with the next level's parts, one-click tracking into the duo plan, and "mark built" progress.
- **Quick Topside Loot Check & Item Explorer** — Check any loot you spot mid-raid (`Keep Direct`, `Keep for Recycle`, `Salvage Topside`, `Craft Ingredient`, `Excluded`, or `Safe to Skip`) and inspect full recursive craft/salvage trees for every item.

---

## Connect Your AI via MCP (Screenshots → Instant Stash & Loot Updates)

Kavoonating exposes an **authless, read-write Streamable HTTP MCP server** at:

```text
https://kavoonating-production-he0h5o.laravel.cloud/mcp
```

Because it requires **no user accounts, no login, and no OAuth**, you can connect it directly to **Claude**, **Antigravity**, or **ChatGPT**, paste a screenshot of your Speranza stash, workshop screen, or topside loot container, and ask your assistant to:

- Update your duo's stash quantities directly from a screenshot
- Add or complete workshop upgrades and weapon goals
- Mark items as excluded ("not needed")
- Tell you on the spot what to keep, recycle in Speranza, salvage topside, or leave behind

### Claude (`claude.ai`, Claude Desktop, Mobile, Cowork)

1. Open **Customize → Connectors → + Add → Add custom connector**.
2. Enter URL: `https://kavoonating-production-he0h5o.laravel.cloud/mcp`
3. Select Sign-in method: **No sign-in** (auto-detected).

### Claude Code

```bash
claude mcp add --transport http kavoonating https://kavoonating-production-he0h5o.laravel.cloud/mcp
```

### Antigravity

Add to `~/.gemini/config/mcp_config.json`:

```json
{
  "mcpServers": {
    "kavoonating": {
      "url": "https://kavoonating-production-he0h5o.laravel.cloud/mcp"
    }
  }
}
```

### ChatGPT (Plugins / Custom MCP Server)

1. Go to [chatgpt.com/plugins](https://chatgpt.com/plugins) → click **+** → **Add custom MCP server**.
2. Enter URL: `https://kavoonating-production-he0h5o.laravel.cloud/mcp`
3. Select **No authentication**, create the plugin, install it, and `@mention` it in any chat.

### Codex CLI

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.kavoonating]
url = "https://kavoonating-production-he0h5o.laravel.cloud/mcp"
```

---

## Local Development

### 1. Start Local PostgreSQL 18

Matches `.env` (`DATABASE_URL=postgres://postgres@127.0.0.1/laravel`) and GitHub Actions CI:

```bash
docker run -d --name kavoonating-pg \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  -e POSTGRES_DB=laravel \
  -p 127.0.0.1:5432:5432 \
  postgres:18-alpine
```

### 2. Run Migrations (Auto-Seeds the Full ARC Raiders Catalog)

```bash
laravel migrate
# or: cargo run -- migrate --force
```

The committed wiki catalog (`database/data/arc_raiders_catalog.json`) is embedded at compile time and upserted idempotently during migrations, so both local dev and Laravel Cloud deploys have all items, weapons, recipes, recycle/salvage tables, and workshop upgrades ready automatically.

### 3. Run the Dev Server

```bash
laravel dev
# or: npm run dev
```

### 4. Tests & Quality Checks

```bash
cargo test
cargo clippy --all-targets -- -D warnings
cargo fmt --check
npm run types:check
npm run check
npm run build
```

---

## Refreshing the ARC Raiders Wiki Catalog

When ARC Raiders ships a new patch and [arcraiders.wiki](https://arcraiders.wiki) updates items, recipes, recycle/salvage yields, or workshop upgrades, regenerate the committed catalog snapshot:

```bash
python3 scripts/fetch_arc_wiki_catalog.py
```

Then run `laravel migrate` (or re-run the catalog seeder) and verify with `cargo test`.

---

## License

MIT — see [LICENSE.md](LICENSE.md). ARC Raiders game data and artwork belong to Embark Studios and are sourced via [arcraiders.wiki](https://arcraiders.wiki).
