use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::catalog::{all_loot_zones, load_catalog_graph, load_tracker_snapshot, zone_icons};
use crate::services::loot_planner::{build_map_highlight_item, build_maps_page_data, compute_loot_plan};

#[laravel::query]
pub struct MapsQuery {
    pub map: Option<String>,
    pub item: Option<String>,
    pub zone: Option<String>,
    pub owner: Option<String>,
}

pub async fn index(Query(query): Query<MapsQuery>) -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;

    let owner_filter = query
        .owner
        .as_deref()
        .map(str::trim)
        .filter(|value| matches!(*value, "shared" | "raider_1" | "raider_2"))
        .map(ToOwned::to_owned);

    let plan = compute_loot_plan(&graph, &tracker, owner_filter.as_deref());

    let highlight_item_record = query
        .item
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|q| graph.item_by_slug(q).or_else(|| graph.find_item_by_query(q)));

    let highlight_item = highlight_item_record.map(build_map_highlight_item);
    let maps = build_maps_page_data(&graph, &plan, highlight_item_record);

    let selected_map_slug = query
        .map
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|q| graph.map_by_slug(q).or_else(|| graph.find_map_by_query(q)))
        .map(|m| m.slug.clone())
        .or_else(|| maps.first().map(|m| m.slug.clone()))
        .unwrap_or_default();

    let all_zones = all_loot_zones();
    let selected_zone = query
        .zone
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|q| all_zones.iter().find(|z| z.eq_ignore_ascii_case(q)).cloned());

    let icons = zone_icons();

    Ok(inertia::render(
        "Maps",
        props! {
            maps,
            selectedMapSlug => selected_map_slug,
            highlightItem => highlight_item,
            selectedZone => selected_zone,
            selectedOwner => owner_filter,
            zoneIcons => icons,
            allZones => all_zones,
        },
    ))
}
