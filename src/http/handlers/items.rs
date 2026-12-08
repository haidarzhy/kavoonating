use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::services::catalog::{load_catalog_graph, load_tracker_snapshot};
use crate::services::loot_planner::build_item_explorer;

#[derive(Serialize)]
pub struct ItemInventoryRow {
    pub id: i64,
    pub owner: String,
    pub quantity: i32,
    pub notes: Option<String>,
}

#[derive(Serialize)]
pub struct ItemGoalRow {
    pub id: i64,
    pub quantity: i32,
    pub category: String,
    pub priority: String,
    pub owner: String,
    pub completed: bool,
    pub notes: Option<String>,
}

pub async fn show(Params(slug): Params<String>) -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;

    let explorer = build_item_explorer(&graph, &tracker, &slug).or_abort(404)?;
    let item_id = explorer.item.id;

    let inventory_rows: Vec<ItemInventoryRow> = tracker
        .inventory
        .iter()
        .filter(|row| row.item_id == item_id && row.quantity > 0)
        .map(|row| ItemInventoryRow {
            id: row.id,
            owner: row.owner.clone(),
            quantity: row.quantity,
            notes: row.notes.clone(),
        })
        .collect();

    let active_goals: Vec<ItemGoalRow> = tracker
        .goals
        .iter()
        .filter(|goal| goal.goal_type == "item" && goal.item_id == Some(item_id))
        .map(|goal| ItemGoalRow {
            id: goal.id,
            quantity: goal.quantity,
            category: goal.category.clone(),
            priority: goal.priority.clone(),
            owner: goal.owner.clone(),
            completed: goal.completed,
            notes: goal.notes.clone(),
        })
        .collect();

    let excluded_id = tracker
        .excluded
        .iter()
        .find(|row| row.item_id == item_id)
        .map(|row| row.id);

    Ok(inertia::render(
        "ItemDetail",
        props! {
            explorer,
            inventoryRows => inventory_rows,
            activeGoals => active_goals,
            excludedId => excluded_id,
        },
    ))
}
