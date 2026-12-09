use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::http::handlers::mcp_setup::{PRODUCTION_MCP_URL, resolve_mcp_endpoint_url};
use crate::services::catalog::{ensure_squad_settings, load_catalog_graph, load_tracker_snapshot, zone_icons};
use crate::services::loot_planner::compute_loot_plan;

#[derive(Serialize)]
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
        let squad_settings = ensure_squad_settings().await?;
        let graph = load_catalog_graph().await?;
        let tracker = load_tracker_snapshot().await?;
        let plan = compute_loot_plan(&graph, &tracker, None);

        let stash_items = tracker.inventory.iter().filter(|row| row.quantity > 0).count();

        let nav_stats = NavStats {
            active_goals: plan.stats.active_goal_count,
            topside_targets: plan.stats.topside_target_count,
            stash_actions: plan.stats.stash_action_count,
            stash_items,
            excluded_items: plan.stats.excluded_count,
            catalog_items: graph.items.len(),
            maps_count: graph.maps.len(),
        };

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
