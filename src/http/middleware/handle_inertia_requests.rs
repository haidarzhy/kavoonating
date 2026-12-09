use std::sync::{Arc, Mutex};

use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::http::handlers::mcp_setup::{PRODUCTION_MCP_URL, resolve_mcp_endpoint_url};
use crate::services::catalog::{CatalogGraph, TrackerSnapshot, load_catalog_graph, load_tracker_snapshot, zone_icons};
use crate::services::loot_planner::compute_loot_plan;

#[derive(Clone, Serialize)]
pub struct NavStats {
    pub active_goals: usize,
    pub topside_targets: usize,
    pub stash_actions: usize,
    pub stash_items: usize,
    pub excluded_items: usize,
    pub catalog_items: usize,
    pub maps_count: usize,
}

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let graph = load_catalog_graph().await?;
        let tracker = load_tracker_snapshot().await?;
        let nav_stats = cached_nav_stats(&graph, &tracker);
        let squad_settings = tracker.settings.clone();

        let status = request
            .session()
            .ok()
            .and_then(|session| session.get::<String>("status"));
        let mcp_endpoint_url = resolve_mcp_endpoint_url(request);
        let icons = zone_icons();

        Ok(props! {
            appName => "Kavoonating",
            status,
            squadSettings => squad_settings,
            navStats => nav_stats,
            zoneIcons => icons,
            productionMcpUrl => PRODUCTION_MCP_URL,
            mcpEndpointUrl => mcp_endpoint_url,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}

// Every page and prefetch shares these counts, and the full loot plan behind them only changes when the stash, goals, or catalog do...
fn cached_nav_stats(graph: &Arc<CatalogGraph>, tracker: &TrackerSnapshot) -> NavStats {
    static CACHED: Mutex<Option<(Arc<CatalogGraph>, String, NavStats)>> = Mutex::new(None);

    let tracker_key = format!("{tracker:?}");
    if let Some((cached_graph, cached_key, stats)) = CACHED.lock().unwrap().as_ref()
        && Arc::ptr_eq(cached_graph, graph)
        && *cached_key == tracker_key
    {
        return stats.clone();
    }

    let stats = compute_nav_stats(graph, tracker);
    *CACHED.lock().unwrap() = Some((Arc::clone(graph), tracker_key, stats.clone()));

    stats
}

fn compute_nav_stats(graph: &CatalogGraph, tracker: &TrackerSnapshot) -> NavStats {
    let plan = compute_loot_plan(graph, tracker, None);

    NavStats {
        active_goals: plan.stats.active_goal_count,
        topside_targets: plan.stats.topside_target_count,
        stash_actions: plan.stats.stash_action_count,
        stash_items: tracker.inventory.iter().filter(|row| row.quantity > 0).count(),
        excluded_items: plan.stats.excluded_count,
        catalog_items: graph.items.len(),
        maps_count: graph.maps.len(),
    }
}
