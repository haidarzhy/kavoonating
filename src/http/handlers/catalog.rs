use std::collections::{HashMap, HashSet};

use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{METHOD_RECYCLING, METHOD_SALVAGING};
use crate::services::catalog::{load_catalog_graph, load_tracker_snapshot};
use crate::services::loot_planner::compute_loot_plan;

use super::dashboard::{collect_item_types, collect_locations, collect_rarities};

#[laravel::query]
pub struct CatalogFiltersQuery {
    pub q: Option<String>,
    pub item_type: Option<String>,
    pub rarity: Option<String>,
    pub location: Option<String>,
    #[serde(default)]
    pub weapons_only: bool,
}

#[derive(Serialize)]
pub struct CatalogFiltersEcho {
    pub q: String,
    pub item_type: String,
    pub rarity: String,
    pub location: String,
    pub weapons_only: bool,
}

#[derive(Serialize)]
pub struct CatalogItemCard {
    pub slug: String,
    pub name: String,
    pub image_url: String,
    pub rarity: String,
    pub rarity_sort: i32,
    pub item_type: String,
    pub locations: Vec<String>,
    pub is_weapon: bool,
    pub base_weapon: Option<String>,
    pub tier: Option<i32>,
    pub sell_price: Option<i32>,
    pub stack_size: Option<i32>,
    pub have_qty: i32,
    pub is_needed: bool,
    pub is_excluded: bool,
    pub craft_recipe_count: usize,
    pub recycle_output_count: usize,
    pub salvage_output_count: usize,
}

pub async fn index(Query(query): Query<CatalogFiltersQuery>) -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;
    let plan = compute_loot_plan(&graph, &tracker, None);

    let mut have_by_item: HashMap<i64, i32> = HashMap::new();
    for row in &tracker.inventory {
        if row.quantity > 0 {
            *have_by_item.entry(row.item_id).or_insert(0) += row.quantity;
        }
    }
    let needed_ids: HashSet<i64> = plan.topside_targets.iter().map(|target| target.item.id).collect();
    let excluded_ids: HashSet<i64> = tracker.excluded.iter().map(|row| row.item_id).collect();

    let q_trimmed = query.q.as_deref().map(str::trim).unwrap_or("");
    let q_lower = q_trimmed.to_ascii_lowercase();
    let type_filter = query.item_type.as_deref().map(str::trim).unwrap_or("");
    let rarity_filter = query.rarity.as_deref().map(str::trim).unwrap_or("");
    let location_filter = query.location.as_deref().map(str::trim).unwrap_or("");

    let mut items: Vec<CatalogItemCard> = graph
        .items
        .iter()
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
            if !q_lower.is_empty()
                && !item.name.to_ascii_lowercase().contains(&q_lower)
                && !item.slug.contains(&q_lower)
                && !item.description.to_ascii_lowercase().contains(&q_lower)
            {
                return false;
            }
            true
        })
        .map(|item| {
            let craft_recipe_count = graph.recipes_by_result.get(&item.id).map(Vec::len).unwrap_or(0);
            let mut recycle_output_count = 0;
            let mut salvage_output_count = 0;
            if let Some(edges) = graph.salvage_by_input.get(&item.id) {
                for &idx in edges {
                    match graph.salvage_outputs[idx].method.as_str() {
                        METHOD_RECYCLING => recycle_output_count += 1,
                        METHOD_SALVAGING => salvage_output_count += 1,
                        _ => {}
                    }
                }
            }

            CatalogItemCard {
                slug: item.slug.clone(),
                name: item.name.clone(),
                image_url: item.image_url.clone(),
                rarity: item.rarity.clone(),
                rarity_sort: item.rarity_sort,
                item_type: item.item_type.clone(),
                locations: item.locations.0.clone(),
                is_weapon: item.is_weapon,
                base_weapon: item.base_weapon.clone(),
                tier: item.tier,
                sell_price: item.sell_price,
                stack_size: item.stack_size,
                have_qty: *have_by_item.get(&item.id).unwrap_or(&0),
                is_needed: needed_ids.contains(&item.id),
                is_excluded: excluded_ids.contains(&item.id),
                craft_recipe_count,
                recycle_output_count,
                salvage_output_count,
            }
        })
        .collect();

    items.sort_by(|a, b| b.is_needed.cmp(&a.is_needed).then_with(|| a.name.cmp(&b.name)));

    let filters = CatalogFiltersEcho {
        q: q_trimmed.to_owned(),
        item_type: type_filter.to_owned(),
        rarity: rarity_filter.to_owned(),
        location: location_filter.to_owned(),
        weapons_only: query.weapons_only,
    };

    let item_types = collect_item_types(&graph);
    let rarities = collect_rarities(&graph);
    let locations = collect_locations(&graph);

    Ok(inertia::render(
        "Catalog",
        props! {
            items,
            filters,
            itemTypes => item_types,
            rarities,
            locations,
        },
    ))
}
