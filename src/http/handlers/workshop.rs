use laravel::inertia::{self, Page, props};
use serde::Serialize;

use crate::services::catalog::{load_catalog_graph, load_tracker_snapshot};
use crate::services::loot_planner::ItemSummary;

#[derive(Serialize)]
pub struct BenchRequirement {
    pub item: ItemSummary,
    pub qty: i32,
    pub have: i32,
}

#[derive(Serialize)]
pub struct BenchLevel {
    pub upgrade_id: i64,
    pub level: i32,
    pub image_url: String,
    pub requirements: Vec<BenchRequirement>,
    pub goal_id: Option<i64>,
    pub built: bool,
}

#[derive(Serialize)]
pub struct Bench {
    pub station: String,
    pub station_slug: String,
    pub image_url: String,
    pub built_level: i32,
    pub levels: Vec<BenchLevel>,
}

pub async fn index() -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;

    let have = |item_id: i64| -> i32 {
        tracker
            .inventory
            .iter()
            .filter(|row| row.item_id == item_id)
            .map(|row| row.quantity.max(0))
            .sum()
    };

    let mut upgrades: Vec<_> = graph.upgrades.iter().collect();
    upgrades.sort_by(|a, b| a.station.cmp(&b.station).then(a.level.cmp(&b.level)));

    let mut benches: Vec<Bench> = Vec::new();
    for upgrade in upgrades {
        let goal = tracker
            .goals
            .iter()
            .find(|g| g.goal_type == "upgrade" && g.workshop_upgrade_id == Some(upgrade.id));
        let level = BenchLevel {
            upgrade_id: upgrade.id,
            level: upgrade.level,
            image_url: upgrade.station_image_url.clone(),
            requirements: upgrade
                .requirements
                .iter()
                .filter_map(|req| graph.item_by_slug(&req.item_slug).map(|item| (item, req)))
                .map(|(item, req)| BenchRequirement {
                    item: ItemSummary::from(item),
                    qty: req.qty,
                    have: have(item.id),
                })
                .collect(),
            goal_id: goal.map(|g| g.id),
            built: goal.is_some_and(|g| g.completed),
        };

        match benches.last_mut() {
            Some(bench) if bench.station == upgrade.station => bench.levels.push(level),
            _ => benches.push(Bench {
                station: upgrade.station.clone(),
                station_slug: upgrade.station_slug.clone(),
                image_url: upgrade.station_image_url.clone(),
                built_level: 0,
                levels: vec![level],
            }),
        }
    }
    for bench in &mut benches {
        bench.built_level = bench
            .levels
            .iter()
            .filter(|l| l.built)
            .map(|l| l.level)
            .max()
            .unwrap_or(0);
    }

    Ok(inertia::render("Workshop", props! { benches }))
}
