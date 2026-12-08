use std::collections::HashMap;

use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Serialize;

use crate::models::{InventoryItem, Item};
use crate::services::catalog::{find_item_by_query, load_catalog_graph, load_tracker_snapshot};
use crate::services::loot_planner::{ItemSummary, TopsideAction, compute_loot_plan, evaluate_topside_items};

#[derive(Serialize)]
pub struct InventoryRowView {
    pub id: i64,
    pub item: ItemSummary,
    pub owner: String,
    pub quantity: i32,
    pub notes: Option<String>,
    pub verdict: TopsideAction,
    pub verdict_reason: String,
    pub direct_needed_qty: i32,
}

#[laravel::input]
#[validate(anyone)]
pub struct StoreStashItem {
    #[validate(required)]
    pub item_slug: String,
    #[validate(one_of("shared", "raider_1", "raider_2"))]
    pub owner: Option<String>,
    #[validate(min_value(-99999), max_value(99999))]
    pub quantity: i32,
    #[validate(one_of("set", "delta"))]
    pub mode: Option<String>,
    #[validate(max_length(500))]
    pub notes: Option<String>,
}

pub async fn index() -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;
    let plan = compute_loot_plan(&graph, &tracker, None);

    let slugs: Vec<String> = tracker
        .inventory
        .iter()
        .filter_map(|row| graph.item_by_id(row.item_id).map(|item| item.slug.clone()))
        .collect();
    let verdicts = evaluate_topside_items(&graph, &tracker, &slugs);
    let verdict_by_slug: HashMap<String, (TopsideAction, String, i32)> = verdicts
        .into_iter()
        .filter_map(|v| {
            let item = v.item?;
            Some((item.slug, (v.verdict, v.reason, v.direct_needed_qty)))
        })
        .collect();

    let mut inventory: Vec<InventoryRowView> = tracker
        .inventory
        .iter()
        .filter(|row| row.quantity > 0)
        .filter_map(|row| {
            let item = graph.item_by_id(row.item_id)?;
            let (verdict, verdict_reason, direct_needed_qty) =
                verdict_by_slug
                    .get(&item.slug)
                    .cloned()
                    .unwrap_or((TopsideAction::SafeToSkip, String::new(), 0));

            Some(InventoryRowView {
                id: row.id,
                item: ItemSummary::from(item),
                owner: row.owner.clone(),
                quantity: row.quantity,
                notes: row.notes.clone(),
                verdict,
                verdict_reason,
                direct_needed_qty,
            })
        })
        .collect();

    inventory.sort_by(|a, b| a.item.name.cmp(&b.item.name).then_with(|| a.owner.cmp(&b.owner)));

    Ok(inertia::render(
        "Stash",
        props! {
            inventory,
            stashActions => plan.stash_actions,
        },
    ))
}

pub async fn store(Valid(input): Valid<StoreStashItem>) -> laravel::Result<Redirect> {
    let item = match Item::query().filter(Item::slug.eq(&input.item_slug)).first().await? {
        Some(item) => item,
        None => match find_item_by_query(&input.item_slug).await? {
            Some(item) => item,
            None => invalid!(item_slug => "Unknown ARC Raiders item."),
        },
    };

    let owner = input.owner.unwrap_or_else(|| "shared".to_owned());
    let mode = input.mode.unwrap_or_else(|| "set".to_owned());

    let existing = InventoryItem::query()
        .filter(InventoryItem::item_id.eq(item.id) & InventoryItem::owner.eq(&owner))
        .first()
        .await?;

    let current_qty = existing.as_ref().map(|row| row.quantity).unwrap_or(0);
    let next_qty = if mode == "delta" {
        current_qty + input.quantity
    } else {
        input.quantity
    };

    if next_qty <= 0 {
        if let Some(row) = existing {
            row.delete().await?;
        }
        inertia::flash("toast", format!("Removed {} from stash.", item.name))?;
        return Ok(Redirect::back());
    }

    if let Some(mut row) = existing {
        let next_notes = input.notes.or(row.notes.clone());
        update!(row {
            quantity: next_qty,
            notes: next_notes,
        })
        .await?;
    } else {
        create!(InventoryItem {
            item_id: item.id,
            owner: owner,
            quantity: next_qty,
            notes: input.notes,
        })
        .await?;
    }

    inertia::flash("toast", format!("Stash updated: {} x{next_qty}.", item.name))?;
    Ok(Redirect::back())
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Redirect> {
    let row = InventoryItem::find_or_fail(id).await?;
    row.delete().await?;

    inertia::flash("toast", "Removed item from stash.")?;
    Ok(Redirect::back())
}
