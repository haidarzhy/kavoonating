use std::collections::HashMap;

use laravel::db::{self, Transaction};
use laravel::model::create;
use serde::{Deserialize, Serialize};

use crate::models::{
    CraftingRecipe, ExcludedItem, InventoryItem, Item, ItemQuantity, NeedGoal, SalvageOutput, SquadSettings,
    WorkshopUpgrade,
};

pub const EMBEDDED_CATALOG_JSON: &str = include_str!("../../database/data/arc_raiders_catalog.json");

#[derive(Clone, Debug, Deserialize)]
pub struct CatalogFile {
    pub generated_at: String,
    pub source: String,
    pub items: Vec<CatalogItemData>,
    pub crafting_recipes: Vec<CatalogRecipeData>,
    pub salvage_outputs: Vec<CatalogSalvageData>,
    pub workshop_upgrades: Vec<CatalogUpgradeData>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CatalogItemData {
    pub slug: String,
    pub name: String,
    #[serde(default)]
    pub wiki_page: String,
    #[serde(default)]
    pub image_url: String,
    #[serde(default = "default_rarity")]
    pub rarity: String,
    #[serde(default)]
    pub rarity_sort: i32,
    #[serde(default = "default_item_type")]
    pub item_type: String,
    #[serde(default)]
    pub locations: Vec<String>,
    #[serde(default)]
    pub description: String,
    pub weight: Option<f64>,
    pub stack_size: Option<i32>,
    pub sell_price: Option<i32>,
    #[serde(default)]
    pub is_weapon: bool,
    pub base_weapon: Option<String>,
    pub tier: Option<i32>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct CatalogRecipeData {
    pub result_slug: String,
    #[serde(default = "default_qty")]
    pub result_qty: i32,
    pub station: Option<String>,
    #[serde(default)]
    pub require_blueprint: bool,
    pub require_skill: Option<String>,
    #[serde(default)]
    pub ingredients: Vec<ItemQuantity>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct CatalogSalvageData {
    pub input_slug: String,
    pub output_slug: String,
    pub output_qty: i32,
    pub method: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CatalogUpgradeData {
    pub station: String,
    pub station_slug: String,
    pub level: i32,
    #[serde(default)]
    pub station_image_url: String,
    #[serde(default)]
    pub requirements: Vec<ItemQuantity>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CatalogSyncStats {
    pub items: usize,
    pub crafting_recipes: usize,
    pub salvage_outputs: usize,
    pub workshop_upgrades: usize,
}

#[derive(Clone, Debug)]
pub struct CatalogGraph {
    pub items: Vec<Item>,
    pub items_by_id: HashMap<i64, Item>,
    pub items_by_slug: HashMap<String, i64>,
    pub recipes: Vec<CraftingRecipe>,
    pub recipes_by_result: HashMap<i64, Vec<usize>>,
    pub recipes_using_slug: HashMap<String, Vec<usize>>,
    pub salvage_outputs: Vec<SalvageOutput>,
    pub salvage_by_input: HashMap<i64, Vec<usize>>,
    pub salvage_by_output: HashMap<i64, Vec<usize>>,
    pub upgrades: Vec<WorkshopUpgrade>,
    pub upgrades_by_id: HashMap<i64, WorkshopUpgrade>,
    pub upgrades_using_slug: HashMap<String, Vec<i64>>,
}

#[derive(Clone, Debug)]
pub struct TrackerSnapshot {
    pub settings: SquadSettings,
    pub inventory: Vec<InventoryItem>,
    pub goals: Vec<NeedGoal>,
    pub excluded: Vec<ExcludedItem>,
}

#[derive(Serialize)]
struct ResolvedRecipeRow {
    result_item_id: i64,
    result_qty: i32,
    station: Option<String>,
    require_blueprint: bool,
    require_skill: Option<String>,
    ingredients: Vec<ItemQuantity>,
}

#[derive(Serialize)]
struct ResolvedSalvageRow {
    input_item_id: i64,
    output_item_id: i64,
    output_qty: i32,
    method: String,
}

fn default_rarity() -> String {
    "Common".to_owned()
}

fn default_item_type() -> String {
    "Misc".to_owned()
}

fn default_qty() -> i32 {
    1
}

pub async fn sync_embedded_catalog() -> laravel::Result<CatalogSyncStats> {
    db::transaction(async |tx| sync_embedded_catalog_in_tx(tx).await).await
}

pub async fn sync_embedded_catalog_in_tx(tx: &mut Transaction<'_>) -> laravel::Result<CatalogSyncStats> {
    sync_catalog_json_in_tx(tx, EMBEDDED_CATALOG_JSON).await
}

pub async fn sync_catalog_json_in_tx(
    tx: &mut Transaction<'_>,
    catalog_json: &str,
) -> laravel::Result<CatalogSyncStats> {
    let catalog: CatalogFile = serde_json::from_str(catalog_json)
        .map_err(|err| laravel::Error::msg(format!("Invalid ARC Raiders catalog JSON: {err}")))?;

    let now = laravel::now().timestamp();
    let items_json = serde_json::to_value(&catalog.items)
        .map_err(|err| laravel::Error::msg(format!("Failed to encode items JSON: {err}")))?;

    db::query!(
        tx,
        "INSERT INTO items (
            slug, name, wiki_page, image_url, rarity, rarity_sort, item_type,
            locations, description, weight, stack_size, sell_price,
            is_weapon, base_weapon, tier, created_at, updated_at
        )
        SELECT
            t.slug,
            t.name,
            COALESCE(t.wiki_page, ''),
            COALESCE(t.image_url, ''),
            COALESCE(t.rarity, 'Common'),
            COALESCE(t.rarity_sort, 0),
            COALESCE(t.item_type, 'Misc'),
            COALESCE(t.locations, '[]'::jsonb),
            COALESCE(t.description, ''),
            t.weight,
            t.stack_size,
            t.sell_price,
            COALESCE(t.is_weapon, false),
            t.base_weapon,
            t.tier,
            {now},
            {now}
        FROM jsonb_to_recordset({items_json}) AS t(
            slug text,
            name text,
            wiki_page text,
            image_url text,
            rarity text,
            rarity_sort integer,
            item_type text,
            locations jsonb,
            description text,
            weight double precision,
            stack_size integer,
            sell_price integer,
            is_weapon boolean,
            base_weapon text,
            tier integer
        )
        ON CONFLICT (slug) DO UPDATE SET
            name = EXCLUDED.name,
            wiki_page = EXCLUDED.wiki_page,
            image_url = EXCLUDED.image_url,
            rarity = EXCLUDED.rarity,
            rarity_sort = EXCLUDED.rarity_sort,
            item_type = EXCLUDED.item_type,
            locations = EXCLUDED.locations,
            description = EXCLUDED.description,
            weight = EXCLUDED.weight,
            stack_size = EXCLUDED.stack_size,
            sell_price = EXCLUDED.sell_price,
            is_weapon = EXCLUDED.is_weapon,
            base_weapon = EXCLUDED.base_weapon,
            tier = EXCLUDED.tier,
            updated_at = EXCLUDED.updated_at"
    )
    .insert()
    .await?;

    let item_rows = db::query!(tx, "SELECT id, slug FROM items").select().await?;
    let mut slug_to_id = HashMap::with_capacity(item_rows.len());
    for row in item_rows {
        let id: i64 = row.try_get("id")?;
        let slug: String = row.try_get("slug")?;
        slug_to_id.insert(slug, id);
    }

    let resolved_recipes: Vec<ResolvedRecipeRow> = catalog
        .crafting_recipes
        .iter()
        .filter_map(|recipe| {
            let result_item_id = *slug_to_id.get(&recipe.result_slug)?;
            let ingredients: Vec<ItemQuantity> = recipe
                .ingredients
                .iter()
                .filter(|ing| ing.qty > 0 && slug_to_id.contains_key(&ing.item_slug))
                .cloned()
                .collect();

            Some(ResolvedRecipeRow {
                result_item_id,
                result_qty: recipe.result_qty.max(1),
                station: recipe.station.clone(),
                require_blueprint: recipe.require_blueprint,
                require_skill: recipe.require_skill.clone(),
                ingredients,
            })
        })
        .collect();

    db::query!(tx, "DELETE FROM crafting_recipes").delete().await?;
    if !resolved_recipes.is_empty() {
        let recipes_json = serde_json::to_value(&resolved_recipes)
            .map_err(|err| laravel::Error::msg(format!("Failed to encode recipes JSON: {err}")))?;

        db::query!(
            tx,
            "INSERT INTO crafting_recipes (
                result_item_id, result_qty, station, require_blueprint,
                require_skill, ingredients, created_at, updated_at
            )
            SELECT
                t.result_item_id,
                t.result_qty,
                t.station,
                t.require_blueprint,
                t.require_skill,
                COALESCE(t.ingredients, '[]'::jsonb),
                {now},
                {now}
            FROM jsonb_to_recordset({recipes_json}) AS t(
                result_item_id bigint,
                result_qty integer,
                station text,
                require_blueprint boolean,
                require_skill text,
                ingredients jsonb
            )"
        )
        .insert()
        .await?;
    }

    let resolved_salvage: Vec<ResolvedSalvageRow> = catalog
        .salvage_outputs
        .iter()
        .filter_map(|row| {
            let input_item_id = *slug_to_id.get(&row.input_slug)?;
            let output_item_id = *slug_to_id.get(&row.output_slug)?;
            if row.output_qty <= 0 {
                return None;
            }
            Some(ResolvedSalvageRow {
                input_item_id,
                output_item_id,
                output_qty: row.output_qty,
                method: row.method.clone(),
            })
        })
        .collect();

    db::query!(tx, "DELETE FROM salvage_outputs").delete().await?;
    if !resolved_salvage.is_empty() {
        let salvage_json = serde_json::to_value(&resolved_salvage)
            .map_err(|err| laravel::Error::msg(format!("Failed to encode salvage JSON: {err}")))?;

        db::query!(
            tx,
            "INSERT INTO salvage_outputs (
                input_item_id, output_item_id, output_qty, method, created_at, updated_at
            )
            SELECT
                t.input_item_id,
                t.output_item_id,
                t.output_qty,
                t.method,
                {now},
                {now}
            FROM jsonb_to_recordset({salvage_json}) AS t(
                input_item_id bigint,
                output_item_id bigint,
                output_qty integer,
                method text
            )
            ON CONFLICT (input_item_id, output_item_id, method) DO UPDATE SET
                output_qty = EXCLUDED.output_qty,
                updated_at = EXCLUDED.updated_at"
        )
        .insert()
        .await?;
    }

    if !catalog.workshop_upgrades.is_empty() {
        let upgrades_json = serde_json::to_value(&catalog.workshop_upgrades)
            .map_err(|err| laravel::Error::msg(format!("Failed to encode workshop upgrades JSON: {err}")))?;

        db::query!(
            tx,
            "INSERT INTO workshop_upgrades (
                station, station_slug, level, station_image_url,
                requirements, created_at, updated_at
            )
            SELECT
                t.station,
                t.station_slug,
                t.level,
                COALESCE(t.station_image_url, ''),
                COALESCE(t.requirements, '[]'::jsonb),
                {now},
                {now}
            FROM jsonb_to_recordset({upgrades_json}) AS t(
                station text,
                station_slug text,
                level integer,
                station_image_url text,
                requirements jsonb
            )
            ON CONFLICT (station_slug, level) DO UPDATE SET
                station = EXCLUDED.station,
                station_image_url = EXCLUDED.station_image_url,
                requirements = EXCLUDED.requirements,
                updated_at = EXCLUDED.updated_at"
        )
        .insert()
        .await?;
    }

    let default_raider_one = "Raider 1";
    let default_raider_two = "Raider 2";
    let default_depth = 5_i32;
    db::query!(
        tx,
        "INSERT INTO squad_settings (
            raider_one_name, raider_two_name, allow_speranza_recycling,
            allow_topside_salvaging, max_craft_depth, created_at, updated_at
        )
        SELECT {default_raider_one}, {default_raider_two}, true, true, {default_depth}, {now}, {now}
        WHERE NOT EXISTS (SELECT 1 FROM squad_settings)"
    )
    .insert()
    .await?;

    Ok(CatalogSyncStats {
        items: catalog.items.len(),
        crafting_recipes: resolved_recipes.len(),
        salvage_outputs: resolved_salvage.len(),
        workshop_upgrades: catalog.workshop_upgrades.len(),
    })
}

pub async fn ensure_squad_settings() -> laravel::Result<SquadSettings> {
    if let Some(existing) = SquadSettings::query().order_by(SquadSettings::id.asc()).first().await? {
        return Ok(existing);
    }

    create!(SquadSettings {
        raider_one_name: "Raider 1",
        raider_two_name: "Raider 2",
        allow_speranza_recycling: true,
        allow_topside_salvaging: true,
        max_craft_depth: 5,
    })
    .await
}

pub async fn load_catalog_graph() -> laravel::Result<CatalogGraph> {
    let items = Item::query()
        .order_by(Item::name.asc())
        .order_by(Item::id.asc())
        .get()
        .await?;
    let recipes = CraftingRecipe::query().order_by(CraftingRecipe::id.asc()).get().await?;
    let salvage_outputs = SalvageOutput::query().order_by(SalvageOutput::id.asc()).get().await?;
    let upgrades = WorkshopUpgrade::query()
        .order_by(WorkshopUpgrade::station.asc())
        .order_by(WorkshopUpgrade::level.asc())
        .get()
        .await?;

    Ok(CatalogGraph::from_parts(items, recipes, salvage_outputs, upgrades))
}

pub async fn load_tracker_snapshot() -> laravel::Result<TrackerSnapshot> {
    let settings = ensure_squad_settings().await?;
    let inventory = InventoryItem::query().order_by(InventoryItem::id.asc()).get().await?;
    let goals = NeedGoal::query().order_by(NeedGoal::id.asc()).get().await?;
    let excluded = ExcludedItem::query().order_by(ExcludedItem::id.asc()).get().await?;

    Ok(TrackerSnapshot {
        settings,
        inventory,
        goals,
        excluded,
    })
}

pub async fn find_item_by_query(query: &str) -> laravel::Result<Option<Item>> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    let slug_candidate = slugify(trimmed);
    if let Some(item) = Item::query().filter(Item::slug.eq(&slug_candidate)).first().await? {
        return Ok(Some(item));
    }

    let graph = load_catalog_graph().await?;
    Ok(graph.find_item_by_query(trimmed).cloned())
}

impl CatalogGraph {
    pub fn from_parts(
        items: Vec<Item>,
        recipes: Vec<CraftingRecipe>,
        salvage_outputs: Vec<SalvageOutput>,
        upgrades: Vec<WorkshopUpgrade>,
    ) -> Self {
        let mut items_by_id = HashMap::with_capacity(items.len());
        let mut items_by_slug = HashMap::with_capacity(items.len());
        for item in &items {
            items_by_id.insert(item.id, item.clone());
            items_by_slug.insert(item.slug.clone(), item.id);
        }

        let mut recipes_by_result: HashMap<i64, Vec<usize>> = HashMap::new();
        let mut recipes_using_slug: HashMap<String, Vec<usize>> = HashMap::new();
        for (idx, recipe) in recipes.iter().enumerate() {
            recipes_by_result.entry(recipe.result_item_id).or_default().push(idx);
            for ing in &*recipe.ingredients {
                recipes_using_slug.entry(ing.item_slug.clone()).or_default().push(idx);
            }
        }

        let mut salvage_by_input: HashMap<i64, Vec<usize>> = HashMap::new();
        let mut salvage_by_output: HashMap<i64, Vec<usize>> = HashMap::new();
        for (idx, row) in salvage_outputs.iter().enumerate() {
            salvage_by_input.entry(row.input_item_id).or_default().push(idx);
            salvage_by_output.entry(row.output_item_id).or_default().push(idx);
        }

        let mut upgrades_by_id = HashMap::with_capacity(upgrades.len());
        let mut upgrades_using_slug: HashMap<String, Vec<i64>> = HashMap::new();
        for upgrade in &upgrades {
            upgrades_by_id.insert(upgrade.id, upgrade.clone());
            for req in &*upgrade.requirements {
                upgrades_using_slug
                    .entry(req.item_slug.clone())
                    .or_default()
                    .push(upgrade.id);
            }
        }

        Self {
            items,
            items_by_id,
            items_by_slug,
            recipes,
            recipes_by_result,
            recipes_using_slug,
            salvage_outputs,
            salvage_by_input,
            salvage_by_output,
            upgrades,
            upgrades_by_id,
            upgrades_using_slug,
        }
    }

    pub fn item_by_id(&self, id: i64) -> Option<&Item> {
        self.items_by_id.get(&id)
    }

    pub fn item_by_slug(&self, slug: &str) -> Option<&Item> {
        self.items_by_slug.get(slug).and_then(|id| self.items_by_id.get(id))
    }

    pub fn find_item_by_query(&self, query: &str) -> Option<&Item> {
        self.search_items(query, 1).into_iter().next()
    }

    pub fn search_items(&self, query: &str, limit: usize) -> Vec<&Item> {
        let trimmed = query.trim();
        if trimmed.is_empty() || limit == 0 {
            return Vec::new();
        }

        let query_lower = trimmed.to_ascii_lowercase();
        let query_slug = slugify(trimmed);
        let query_norm = normalize_text(trimmed);
        let query_tokens: Vec<&str> = query_norm.split_whitespace().collect();

        let mut scored: Vec<(i32, usize, &Item)> = Vec::new();

        for item in &self.items {
            let name_lower = item.name.to_ascii_lowercase();
            let name_norm = normalize_text(&item.name);

            let score = if item.slug == query_lower || item.slug == query_slug {
                Some(1000)
            } else if name_lower == query_lower || name_norm == query_norm {
                Some(950)
            } else if name_lower.starts_with(&query_lower) || item.slug.starts_with(&query_slug) {
                Some(820)
            } else if name_norm.contains(&query_norm) && query_norm.len() >= 2 {
                Some(720)
            } else if !query_tokens.is_empty() && query_tokens.iter().all(|tok| name_norm.contains(tok)) {
                Some(640)
            } else {
                let dist = levenshtein(&query_norm, &name_norm);
                let max_len = query_norm.len().max(name_norm.len()).max(1);
                let max_allowed = if max_len <= 5 {
                    1
                } else if max_len <= 10 {
                    2
                } else {
                    (max_len / 4).min(4)
                };

                if dist <= max_allowed {
                    Some(500 - (dist as i32 * 60))
                } else {
                    let matched_tokens = query_tokens
                        .iter()
                        .filter(|tok| tok.len() >= 2 && name_norm.contains(**tok))
                        .count();
                    if matched_tokens > 0 && matched_tokens * 2 >= query_tokens.len() {
                        Some(300 + (matched_tokens as i32 * 40))
                    } else {
                        None
                    }
                }
            };

            if let Some(s) = score {
                scored.push((s, item.name.len(), item));
            }
        }

        scored.sort_by(|a, b| {
            b.0.cmp(&a.0)
                .then_with(|| a.1.cmp(&b.1))
                .then_with(|| a.2.name.cmp(&b.2.name))
        });

        scored.into_iter().take(limit).map(|(_, _, item)| item).collect()
    }

    pub fn find_upgrade_by_station_level(&self, station_query: &str, level: i32) -> Option<&WorkshopUpgrade> {
        let slug = slugify(station_query);
        let norm = normalize_text(station_query);

        self.upgrades
            .iter()
            .find(|u| u.level == level && (u.station_slug == slug || normalize_text(&u.station) == norm))
            .or_else(|| {
                self.upgrades.iter().find(|u| {
                    u.level == level && (u.station_slug.contains(&slug) || normalize_text(&u.station).contains(&norm))
                })
            })
    }
}

pub fn slugify(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut prev_dash = false;

    for ch in input.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }

    while out.ends_with('-') {
        out.pop();
    }

    out
}

fn normalize_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut prev_space = true;

    for ch in input.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_space = false;
        } else if !prev_space {
            out.push(' ');
            prev_space = true;
        }
    }

    out.trim().to_owned()
}

fn levenshtein(a: &str, b: &str) -> usize {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    if a_chars.is_empty() {
        return b_chars.len();
    }
    if b_chars.is_empty() {
        return a_chars.len();
    }

    let mut prev: Vec<usize> = (0..=b_chars.len()).collect();
    let mut curr = vec![0; b_chars.len() + 1];

    for (i, ca) in a_chars.iter().enumerate() {
        curr[0] = i + 1;
        for (j, cb) in b_chars.iter().enumerate() {
            let cost = usize::from(ca != cb);
            curr[j + 1] = (prev[j + 1] + 1).min(curr[j] + 1).min(prev[j] + cost);
        }
        std::mem::swap(&mut prev, &mut curr);
    }

    prev[b_chars.len()]
}
