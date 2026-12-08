use laravel::prelude::*;
use serde_json::json;

use crate::services::catalog::{load_catalog_graph, load_tracker_snapshot};
use crate::services::loot_planner::{ItemSummary, compute_loot_plan, evaluate_topside_items};

#[laravel::query]
pub struct ApiItemsQuery {
    pub q: Option<String>,
    pub item_type: Option<String>,
    pub rarity: Option<String>,
    pub location: Option<String>,
    #[serde(default)]
    pub weapons_only: bool,
    #[default = 25]
    #[validate(min_value(1), max_value(100))]
    pub limit: usize,
}

#[laravel::query]
pub struct ApiLootPlanQuery {
    pub owner: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct TopsideCheckInput {
    #[validate(required, min_items(1), max_items(100))]
    pub queries: Vec<String>,
}

pub async fn items(Query(query): Query<ApiItemsQuery>) -> laravel::Result<Response> {
    let graph = load_catalog_graph().await?;
    let limit = query.limit.clamp(1, 100);
    let q_trimmed = query.q.as_deref().map(str::trim).unwrap_or("");
    let type_filter = query.item_type.as_deref().map(str::trim).unwrap_or("");
    let rarity_filter = query.rarity.as_deref().map(str::trim).unwrap_or("");
    let location_filter = query.location.as_deref().map(str::trim).unwrap_or("");

    let candidates: Vec<&crate::models::Item> = if !q_trimmed.is_empty() {
        graph.search_items(q_trimmed, graph.items.len())
    } else {
        graph.items.iter().collect()
    };

    let items: Vec<ItemSummary> = candidates
        .into_iter()
        .filter(|item| {
            if query.weapons_only && !item.is_weapon {
                return false;
            }
            if !type_filter.is_empty() && !item.item_type.eq_ignore_ascii_case(type_filter) {
                return false;
            }
            if !rarity_filter.is_empty() && !item.rarity.eq_ignore_ascii_case(rarity_filter) {
                return false;
            }
            if !location_filter.is_empty()
                && !item
                    .locations
                    .iter()
                    .any(|loc| loc.eq_ignore_ascii_case(location_filter))
            {
                return false;
            }
            true
        })
        .take(limit)
        .map(ItemSummary::from)
        .collect();

    Ok(Json(json!({ "items": items })).into_response())
}

pub async fn topside_check(Valid(input): Valid<TopsideCheckInput>) -> laravel::Result<Response> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;
    let verdicts = evaluate_topside_items(&graph, &tracker, &input.queries);

    Ok(Json(json!({ "verdicts": verdicts })).into_response())
}

pub async fn loot_plan(Query(query): Query<ApiLootPlanQuery>) -> laravel::Result<Response> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;
    let owner_filter = query
        .owner
        .as_deref()
        .map(str::trim)
        .filter(|value| matches!(*value, "shared" | "raider_1" | "raider_2"));
    let plan = compute_loot_plan(&graph, &tracker, owner_filter);

    Ok(Json(plan).into_response())
}
