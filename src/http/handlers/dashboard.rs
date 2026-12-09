use std::collections::{BTreeSet, HashMap};

use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::catalog::{load_catalog_graph, load_tracker_snapshot};
use crate::services::loot_planner::compute_loot_plan;
use crate::services::recipe_tree::{build_recipe_trees, combined_shopping_list};

#[laravel::query]
pub struct DashboardQuery {
    pub owner: Option<String>,
}

pub async fn index(Query(query): Query<DashboardQuery>) -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;

    let owner_filter = query
        .owner
        .as_deref()
        .map(str::trim)
        .filter(|value| matches!(*value, "shared" | "raider_1" | "raider_2"));

    let plan = compute_loot_plan(&graph, &tracker, owner_filter);
    let trees: Vec<_> = build_recipe_trees(&graph, &tracker)
        .into_iter()
        .filter(|tree| owner_filter.is_none_or(|owner| tree.owner == owner))
        .collect();
    let shopping_list = combined_shopping_list(&trees);
    let locations = collect_locations(&graph);
    let rarities = collect_rarities(&graph);

    Ok(inertia::render(
        "Dashboard",
        props! {
            plan,
            shoppingList => shopping_list,
            ownerFilter => owner_filter.map(ToOwned::to_owned),
            locations,
            rarities,
        },
    ))
}

pub fn collect_locations(graph: &crate::services::catalog::CatalogGraph) -> Vec<String> {
    let mut set = BTreeSet::new();
    for item in &graph.items {
        for loc in &*item.locations {
            let trimmed = loc.trim();
            if !trimmed.is_empty() {
                set.insert(trimmed.to_owned());
            }
        }
    }
    set.into_iter().collect()
}

pub fn collect_rarities(graph: &crate::services::catalog::CatalogGraph) -> Vec<String> {
    let mut by_name: HashMap<String, i32> = HashMap::new();
    for item in &graph.items {
        let trimmed = item.rarity.trim();
        if !trimmed.is_empty() {
            by_name
                .entry(trimmed.to_owned())
                .and_modify(|sort| *sort = (*sort).min(item.rarity_sort))
                .or_insert(item.rarity_sort);
        }
    }
    let mut pairs: Vec<(String, i32)> = by_name.into_iter().collect();
    pairs.sort_by(|a, b| a.1.cmp(&b.1).then_with(|| a.0.cmp(&b.0)));
    pairs.into_iter().map(|(name, _)| name).collect()
}

pub fn collect_item_types(graph: &crate::services::catalog::CatalogGraph) -> Vec<String> {
    let mut set = BTreeSet::new();
    for item in &graph.items {
        let trimmed = item.item_type.trim();
        if !trimmed.is_empty() {
            set.insert(trimmed.to_owned());
        }
    }
    set.into_iter().collect()
}
