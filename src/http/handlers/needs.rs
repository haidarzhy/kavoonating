use std::collections::HashMap;

use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{Sometimes, invalid};
use serde::Serialize;

use crate::models::{Item, NeedGoal, WorkshopUpgrade};
use crate::services::catalog::{find_item_by_query, load_catalog_graph, load_tracker_snapshot};
use crate::services::loot_planner::ItemSummary;

use super::dashboard::collect_item_types;

#[derive(Serialize)]
pub struct WorkshopUpgradeSummary {
    pub id: i64,
    pub station: String,
    pub station_slug: String,
    pub level: i32,
    pub station_image_url: String,
}

#[derive(Serialize)]
pub struct RequirementProgress {
    pub item: ItemSummary,
    pub needed_qty: i32,
    pub have_qty: i32,
    pub remaining_qty: i32,
}

#[derive(Serialize)]
pub struct NeedGoalView {
    pub id: i64,
    pub goal_type: String,
    pub category: String,
    pub priority: String,
    pub owner: String,
    pub completed: bool,
    pub quantity: i32,
    pub notes: Option<String>,
    pub item: Option<ItemSummary>,
    pub workshop_upgrade: Option<WorkshopUpgradeSummary>,
    pub requirements_progress: Vec<RequirementProgress>,
}

#[derive(Serialize)]
pub struct WorkshopUpgradeView {
    pub id: i64,
    pub station: String,
    pub station_slug: String,
    pub level: i32,
    pub station_image_url: String,
    pub tracked_goal_id: Option<i64>,
    pub completed: bool,
    pub requirements: Vec<RequirementProgress>,
}

#[derive(Serialize)]
pub struct ExcludedItemView {
    pub id: i64,
    pub item: ItemSummary,
    pub reason: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct StoreNeedGoal {
    #[validate(required, one_of("item", "upgrade"))]
    pub goal_type: String,
    pub item_slug: Option<String>,
    pub workshop_upgrade_id: Option<i64>,
    #[validate(min_value(1), max_value(9999))]
    pub quantity: Option<i32>,
    #[validate(one_of("upgrade", "arms", "play", "quest"))]
    pub category: Option<String>,
    #[validate(one_of("high", "normal", "low"))]
    pub priority: Option<String>,
    #[validate(one_of("shared", "raider_1", "raider_2"))]
    pub owner: Option<String>,
    #[validate(max_length(500))]
    pub notes: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct UpdateNeedGoal {
    #[validate(min_value(1), max_value(9999))]
    pub quantity: Sometimes<i32>,
    #[validate(one_of("high", "normal", "low"))]
    pub priority: Sometimes<String>,
    #[validate(one_of("upgrade", "arms", "play", "quest"))]
    pub category: Sometimes<String>,
    #[validate(one_of("shared", "raider_1", "raider_2"))]
    pub owner: Sometimes<String>,
    pub completed: Sometimes<bool>,
    #[validate(max_length(500))]
    pub notes: Sometimes<Option<String>>,
}

pub async fn index() -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;

    let mut have_by_item: HashMap<i64, i32> = HashMap::new();
    for row in &tracker.inventory {
        if row.quantity > 0 {
            *have_by_item.entry(row.item_id).or_insert(0) += row.quantity;
        }
    }

    let mut upgrade_goal_map: HashMap<i64, &NeedGoal> = HashMap::new();
    for goal in &tracker.goals {
        if goal.goal_type == "upgrade"
            && let Some(upgrade_id) = goal.workshop_upgrade_id
        {
            upgrade_goal_map
                .entry(upgrade_id)
                .and_modify(|existing| {
                    if existing.completed && !goal.completed {
                        *existing = goal;
                    }
                })
                .or_insert(goal);
        }
    }

    let mut goals = Vec::with_capacity(tracker.goals.len());
    for goal in &tracker.goals {
        let qty = goal.quantity.max(1);
        let (item, workshop_upgrade, requirements_progress) = if goal.goal_type == "upgrade" {
            let upgrade = goal.workshop_upgrade_id.and_then(|id| graph.upgrades_by_id.get(&id));
            let summary = upgrade.map(|u| WorkshopUpgradeSummary {
                id: u.id,
                station: u.station.clone(),
                station_slug: u.station_slug.clone(),
                level: u.level,
                station_image_url: u.station_image_url.clone(),
            });
            let reqs = upgrade
                .map(|u| {
                    u.requirements
                        .iter()
                        .filter_map(|req| {
                            let req_item = graph.item_by_slug(&req.item_slug)?;
                            let needed_qty = req.qty.max(1) * qty;
                            let have_qty = *have_by_item.get(&req_item.id).unwrap_or(&0);
                            Some(RequirementProgress {
                                item: ItemSummary::from(req_item),
                                needed_qty,
                                have_qty,
                                remaining_qty: (needed_qty - have_qty).max(0),
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            (None, summary, reqs)
        } else {
            let found_item = goal.item_id.and_then(|id| graph.item_by_id(id));
            let summary = found_item.map(ItemSummary::from);
            let reqs = found_item
                .map(|it| {
                    let have_qty = *have_by_item.get(&it.id).unwrap_or(&0);
                    vec![RequirementProgress {
                        item: ItemSummary::from(it),
                        needed_qty: qty,
                        have_qty,
                        remaining_qty: (qty - have_qty).max(0),
                    }]
                })
                .unwrap_or_default();
            (summary, None, reqs)
        };

        goals.push(NeedGoalView {
            id: goal.id,
            goal_type: goal.goal_type.clone(),
            category: goal.category.clone(),
            priority: goal.priority.clone(),
            owner: goal.owner.clone(),
            completed: goal.completed,
            quantity: qty,
            notes: goal.notes.clone(),
            item,
            workshop_upgrade,
            requirements_progress,
        });
    }

    goals.sort_by(|a, b| {
        a.completed
            .cmp(&b.completed)
            .then_with(|| priority_order(&a.priority).cmp(&priority_order(&b.priority)))
            .then_with(|| b.id.cmp(&a.id))
    });

    let upgrades: Vec<WorkshopUpgradeView> = graph
        .upgrades
        .iter()
        .map(|u| {
            let tracked = upgrade_goal_map.get(&u.id).copied();
            let requirements = u
                .requirements
                .iter()
                .filter_map(|req| {
                    let req_item = graph.item_by_slug(&req.item_slug)?;
                    let needed_qty = req.qty.max(1);
                    let have_qty = *have_by_item.get(&req_item.id).unwrap_or(&0);
                    Some(RequirementProgress {
                        item: ItemSummary::from(req_item),
                        needed_qty,
                        have_qty,
                        remaining_qty: (needed_qty - have_qty).max(0),
                    })
                })
                .collect();

            WorkshopUpgradeView {
                id: u.id,
                station: u.station.clone(),
                station_slug: u.station_slug.clone(),
                level: u.level,
                station_image_url: u.station_image_url.clone(),
                tracked_goal_id: tracked.map(|g| g.id),
                completed: tracked.is_some_and(|g| g.completed),
                requirements,
            }
        })
        .collect();

    let mut excluded: Vec<ExcludedItemView> = tracker
        .excluded
        .iter()
        .filter_map(|row| {
            let item = graph.item_by_id(row.item_id)?;
            Some(ExcludedItemView {
                id: row.id,
                item: ItemSummary::from(item),
                reason: row.reason.clone(),
            })
        })
        .collect();
    excluded.sort_by(|a, b| a.item.name.cmp(&b.item.name));

    let item_types = collect_item_types(&graph);

    Ok(inertia::render(
        "Needs",
        props! {
            goals,
            upgrades,
            excluded,
            itemTypes => item_types,
        },
    ))
}

pub async fn store(Valid(input): Valid<StoreNeedGoal>) -> laravel::Result<Redirect> {
    let owner = input.owner.unwrap_or_else(|| "shared".to_owned());
    let priority = input.priority.unwrap_or_else(|| "normal".to_owned());
    let qty = input.quantity.unwrap_or(1).max(1);

    if input.goal_type == "upgrade" {
        let Some(upgrade_id) = input.workshop_upgrade_id else {
            invalid!(workshop_upgrade_id => "Select a workshop upgrade to track.");
        };
        let Some(upgrade) = WorkshopUpgrade::find(upgrade_id).await? else {
            invalid!(workshop_upgrade_id => "Workshop upgrade not found.");
        };

        let category = input.category.unwrap_or_else(|| "upgrade".to_owned());
        if let Some(mut existing) = NeedGoal::query()
            .filter(NeedGoal::goal_type.eq("upgrade") & NeedGoal::workshop_upgrade_id.eq(upgrade.id))
            .first()
            .await?
        {
            update!(existing {
                quantity: qty,
                category: category,
                priority: priority,
                owner: owner,
                completed: false,
                notes: input.notes.or(existing.notes.clone()),
            })
            .await?;

            inertia::flash(
                "toast",
                format!("Updated {} Lv {} goal.", upgrade.station, upgrade.level),
            )?;
            return Ok(Redirect::back());
        }

        create!(NeedGoal {
            goal_type: "upgrade",
            workshop_upgrade_id: Some(upgrade.id),
            quantity: qty,
            category: category,
            priority: priority,
            owner: owner,
            completed: false,
            notes: input.notes,
        })
        .await?;

        inertia::flash("toast", format!("Tracking {} Lv {}.", upgrade.station, upgrade.level))?;
        return Ok(Redirect::back());
    }

    let Some(slug_or_query) = input.item_slug.as_deref() else {
        invalid!(item_slug => "Choose an item to track.");
    };

    let item = match Item::query().filter(Item::slug.eq(slug_or_query)).first().await? {
        Some(item) => item,
        None => match find_item_by_query(slug_or_query).await? {
            Some(item) => item,
            None => invalid!(item_slug => "Unknown ARC Raiders item."),
        },
    };

    let category = input
        .category
        .unwrap_or_else(|| if item.is_weapon { "arms" } else { "play" }.to_owned());

    if let Some(mut existing) = NeedGoal::query()
        .filter(
            NeedGoal::goal_type.eq("item")
                & NeedGoal::item_id.eq(item.id)
                & NeedGoal::owner.eq(&owner)
                & NeedGoal::completed.eq(false),
        )
        .first()
        .await?
    {
        let next_qty = (existing.quantity + qty).min(9999);
        update!(existing {
            quantity: next_qty,
            category: category,
            priority: priority,
            notes: input.notes.or(existing.notes.clone()),
        })
        .await?;

        inertia::flash("toast", format!("Updated {} need to x{next_qty}.", item.name))?;
        return Ok(Redirect::back());
    }

    create!(NeedGoal {
        goal_type: "item",
        item_id: Some(item.id),
        quantity: qty,
        category: category,
        priority: priority,
        owner: owner,
        completed: false,
        notes: input.notes,
    })
    .await?;

    inertia::flash("toast", format!("Added {} x{qty} to needs.", item.name))?;
    Ok(Redirect::back())
}

pub async fn update(Params(id): Params<i64>, Valid(input): Valid<UpdateNeedGoal>) -> laravel::Result<Redirect> {
    let mut goal = NeedGoal::find_or_fail(id).await?;

    let quantity = input.quantity.present().copied().unwrap_or(goal.quantity);
    let priority = input
        .priority
        .present()
        .cloned()
        .unwrap_or_else(|| goal.priority.clone());
    let category = input
        .category
        .present()
        .cloned()
        .unwrap_or_else(|| goal.category.clone());
    let owner = input.owner.present().cloned().unwrap_or_else(|| goal.owner.clone());
    let completed = input.completed.present().copied().unwrap_or(goal.completed);
    let notes = match input.notes {
        Sometimes::Present(value) => value,
        Sometimes::Missing => goal.notes.clone(),
    };

    update!(goal {
        quantity: quantity,
        priority: priority,
        category: category,
        owner: owner,
        completed: completed,
        notes: notes,
    })
    .await?;

    let msg = if completed {
        "Marked goal completed."
    } else {
        "Updated goal."
    };
    inertia::flash("toast", msg)?;
    Ok(Redirect::back())
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Redirect> {
    let goal = NeedGoal::find_or_fail(id).await?;
    goal.delete().await?;

    inertia::flash("toast", "Removed goal.")?;
    Ok(Redirect::back())
}

fn priority_order(priority: &str) -> usize {
    match priority {
        "high" => 0,
        "normal" => 1,
        "low" => 2,
        _ => 1,
    }
}
