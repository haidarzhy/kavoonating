use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::models::{METHOD_RECYCLING, METHOD_SALVAGING, NeedGoal};
use crate::services::catalog::{CatalogGraph, TrackerSnapshot};
use crate::services::loot_planner::ItemSummary;

const MAX_ALTERNATIVES: usize = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BomMode {
    Goal,
    Craft,
    Loot,
    Stash,
    Excluded,
    Cycle,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BomAlternative {
    pub item: ItemSummary,
    pub method: String,
    pub output_qty: i32,
    pub excluded: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BomNode {
    pub item: Option<ItemSummary>,
    pub label: String,
    pub image_url: String,
    pub depth: usize,
    pub required_qty: i32,
    pub from_stash: i32,
    pub to_collect: i32,
    pub mode: BomMode,
    pub station: Option<String>,
    pub require_blueprint: bool,
    pub alternatives: Vec<BomAlternative>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BomLeaf {
    pub item: ItemSummary,
    pub to_collect: i32,
    pub alternatives: Vec<BomAlternative>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RecipeTree {
    pub goal_id: Option<i64>,
    pub label: String,
    pub owner: String,
    pub category: String,
    pub image_url: String,
    pub nodes: Vec<BomNode>,
    pub leaves: Vec<BomLeaf>,
    pub total_to_collect: i32,
    pub craft_steps: usize,
    pub cycles_cut: usize,
}

struct Walker<'a> {
    graph: &'a CatalogGraph,
    excluded: HashSet<i64>,
    available: HashMap<i64, i32>,
    max_depth: usize,
    nodes: Vec<BomNode>,
    leaves: HashMap<i64, i32>,
}

impl Walker<'_> {
    fn walk(&mut self, item_id: i64, qty: i32, depth: usize, ancestors: &mut Vec<i64>) {
        let Some(item) = self.graph.item_by_id(item_id) else {
            return;
        };
        let mut node = BomNode {
            item: Some(ItemSummary::from(item)),
            label: item.name.clone(),
            image_url: item.image_url.clone(),
            depth,
            required_qty: qty,
            from_stash: 0,
            to_collect: 0,
            mode: BomMode::Loot,
            station: None,
            require_blueprint: false,
            alternatives: Vec::new(),
        };

        if ancestors.contains(&item_id) {
            node.mode = BomMode::Cycle;
            self.nodes.push(node);
            return;
        }
        if self.excluded.contains(&item_id) {
            node.mode = BomMode::Excluded;
            self.nodes.push(node);
            return;
        }

        let from_stash = self.available.get(&item_id).copied().unwrap_or(0).min(qty);
        if from_stash > 0 {
            *self.available.entry(item_id).or_default() -= from_stash;
        }
        let missing = qty - from_stash;
        node.from_stash = from_stash;
        if missing == 0 {
            node.mode = BomMode::Stash;
            self.nodes.push(node);
            return;
        }

        let recipe = (depth < self.max_depth)
            .then(|| self.recipe_without_loop(item_id, ancestors))
            .flatten();
        let Some(recipe_idx) = recipe else {
            node.to_collect = missing;
            *self.leaves.entry(item_id).or_default() += missing;
            self.nodes.push(node);
            return;
        };

        let recipe = &self.graph.recipes[recipe_idx];
        let batches = (missing + recipe.result_qty.max(1) - 1) / recipe.result_qty.max(1);
        node.mode = BomMode::Craft;
        node.station = recipe.station.clone();
        node.require_blueprint = recipe.require_blueprint;
        self.nodes.push(node);

        let ingredients: Vec<(i64, i32)> = recipe
            .ingredients
            .iter()
            .filter_map(|ing| {
                self.graph
                    .item_by_slug(&ing.item_slug)
                    .map(|i| (i.id, ing.qty * batches))
            })
            .collect();
        ancestors.push(item_id);
        for (ing_id, ing_qty) in ingredients {
            self.walk(ing_id, ing_qty, depth + 1, ancestors);
        }
        ancestors.pop();
    }

    fn recipe_without_loop(&self, item_id: i64, ancestors: &[i64]) -> Option<usize> {
        let candidates = self.graph.recipes_by_result.get(&item_id)?;
        candidates.iter().copied().find(|&idx| {
            self.graph.recipes[idx].ingredients.iter().all(|ing| {
                self.graph
                    .item_by_slug(&ing.item_slug)
                    .is_none_or(|i| i.id != item_id && !ancestors.contains(&i.id))
            })
        })
    }
}

pub fn build_recipe_tree(graph: &CatalogGraph, tracker: &TrackerSnapshot, goal: &NeedGoal) -> Option<RecipeTree> {
    let available = stash_totals(tracker);
    build_with_stash(graph, tracker, goal, available).map(|(tree, _)| tree)
}

/// Builds every active goal's tree in priority order, sharing one stash so two goals never count the same items.
pub fn build_recipe_trees(graph: &CatalogGraph, tracker: &TrackerSnapshot) -> Vec<RecipeTree> {
    let mut goals: Vec<&NeedGoal> = tracker.goals.iter().filter(|g| !g.completed).collect();
    goals.sort_by_key(|g| (priority_rank(&g.priority), g.id));

    let mut available = stash_totals(tracker);
    let mut trees = Vec::new();
    for goal in goals {
        if let Some((tree, remaining)) = build_with_stash(graph, tracker, goal, available.clone()) {
            available = remaining;
            trees.push(tree);
        }
    }
    trees
}

pub fn combined_shopping_list(trees: &[RecipeTree]) -> Vec<BomLeaf> {
    let mut totals: HashMap<i64, i32> = HashMap::new();
    for tree in trees {
        for leaf in &tree.leaves {
            *totals.entry(leaf.item.id).or_default() += leaf.to_collect;
        }
    }
    let mut leaves: Vec<BomLeaf> = trees
        .iter()
        .flat_map(|t| t.leaves.iter())
        .filter_map(|leaf| {
            totals.remove(&leaf.item.id).map(|qty| BomLeaf {
                to_collect: qty,
                ..leaf.clone()
            })
        })
        .collect();
    leaves.sort_by(|a, b| {
        b.to_collect
            .cmp(&a.to_collect)
            .then_with(|| a.item.name.cmp(&b.item.name))
    });
    leaves
}

fn build_with_stash(
    graph: &CatalogGraph,
    tracker: &TrackerSnapshot,
    goal: &NeedGoal,
    available: HashMap<i64, i32>,
) -> Option<(RecipeTree, HashMap<i64, i32>)> {
    let mut walker = Walker {
        graph,
        excluded: tracker.excluded.iter().map(|row| row.item_id).collect(),
        available,
        max_depth: tracker.settings.max_craft_depth.clamp(1, 10) as usize,
        nodes: Vec::new(),
        leaves: HashMap::new(),
    };
    let quantity = goal.quantity.max(1);

    let (label, image_url) = if goal.goal_type == "upgrade" {
        let upgrade = graph.upgrades_by_id.get(&goal.workshop_upgrade_id?)?;
        let label = format!("{} Lv {}", upgrade.station, upgrade.level);
        walker.nodes.push(BomNode {
            item: None,
            label: label.clone(),
            image_url: upgrade.station_image_url.clone(),
            depth: 0,
            required_qty: quantity,
            from_stash: 0,
            to_collect: 0,
            mode: BomMode::Goal,
            station: Some("Workshop".to_owned()),
            require_blueprint: false,
            alternatives: Vec::new(),
        });
        let requirements: Vec<(i64, i32)> = upgrade
            .requirements
            .iter()
            .filter_map(|req| graph.item_by_slug(&req.item_slug).map(|i| (i.id, req.qty * quantity)))
            .collect();
        for (item_id, qty) in requirements {
            walker.walk(item_id, qty, 1, &mut Vec::new());
        }
        (label, upgrade.station_image_url.clone())
    } else {
        let item = graph.item_by_id(goal.item_id?)?;
        walker.walk(item.id, quantity, 0, &mut Vec::new());
        if let Some(root) = walker.nodes.first_mut()
            && root.mode == BomMode::Craft
        {
            root.mode = BomMode::Goal;
        }
        (item.name.clone(), item.image_url.clone())
    };

    let tree_item_ids: HashSet<i64> = walker
        .nodes
        .iter()
        .filter_map(|n| n.item.as_ref().map(|i| i.id))
        .collect();
    let allow_recycling = tracker.settings.allow_speranza_recycling;
    let allow_salvaging = tracker.settings.allow_topside_salvaging;
    let alternatives_for = |item_id: i64| {
        alternatives(
            graph,
            item_id,
            &tree_item_ids,
            &walker.excluded,
            allow_recycling,
            allow_salvaging,
        )
    };

    let mut nodes = walker.nodes.clone();
    for node in &mut nodes {
        if matches!(node.mode, BomMode::Loot | BomMode::Craft)
            && let Some(item) = &node.item
        {
            node.alternatives = alternatives_for(item.id);
        }
    }

    let mut leaves: Vec<BomLeaf> = walker
        .leaves
        .iter()
        .filter_map(|(&item_id, &qty)| {
            graph.item_by_id(item_id).map(|item| BomLeaf {
                item: ItemSummary::from(item),
                to_collect: qty,
                alternatives: alternatives_for(item_id),
            })
        })
        .collect();
    leaves.sort_by(|a, b| {
        b.to_collect
            .cmp(&a.to_collect)
            .then_with(|| a.item.name.cmp(&b.item.name))
    });

    let tree = RecipeTree {
        goal_id: Some(goal.id),
        label,
        owner: goal.owner.clone(),
        category: goal.category.clone(),
        image_url,
        total_to_collect: leaves.iter().map(|l| l.to_collect).sum(),
        craft_steps: nodes.iter().filter(|n| n.mode == BomMode::Craft).count(),
        cycles_cut: nodes.iter().filter(|n| n.mode == BomMode::Cycle).count(),
        nodes,
        leaves,
    };
    Some((tree, walker.available))
}

/// Items that break down into `item_id`, skipping anything this same tree still needs:
/// recycling an Anvil II to build a Bettina is the loop we never want to suggest.
fn alternatives(
    graph: &CatalogGraph,
    item_id: i64,
    tree_item_ids: &HashSet<i64>,
    excluded: &HashSet<i64>,
    allow_recycling: bool,
    allow_salvaging: bool,
) -> Vec<BomAlternative> {
    let Some(edges) = graph.salvage_by_output.get(&item_id) else {
        return Vec::new();
    };
    let mut seen = HashSet::new();
    let mut options: Vec<BomAlternative> = edges
        .iter()
        .map(|&idx| &graph.salvage_outputs[idx])
        .filter(|edge| match edge.method.as_str() {
            METHOD_RECYCLING => allow_recycling,
            METHOD_SALVAGING => allow_salvaging,
            _ => false,
        })
        .filter(|edge| edge.output_qty > 0 && !tree_item_ids.contains(&edge.input_item_id))
        .filter(|edge| !crafted_from(graph, edge.input_item_id, item_id))
        .filter(|edge| seen.insert(edge.input_item_id))
        .filter_map(|edge| {
            graph.item_by_id(edge.input_item_id).map(|source| BomAlternative {
                item: ItemSummary::from(source),
                method: edge.method.clone(),
                output_qty: edge.output_qty,
                excluded: excluded.contains(&source.id),
            })
        })
        .collect();

    options.sort_by(|a, b| {
        b.excluded
            .cmp(&a.excluded)
            .then_with(|| is_junk(&b.item).cmp(&is_junk(&a.item)))
            .then_with(|| b.output_qty.cmp(&a.output_qty))
            .then_with(|| a.item.name.cmp(&b.item.name))
    });
    options.truncate(MAX_ALTERNATIVES);
    options
}

/// True when `source` is crafted (directly or deeper) from `material`, i.e. recycling it only gives back what went in.
fn crafted_from(graph: &CatalogGraph, source: i64, material: i64) -> bool {
    let mut stack = vec![(source, 0usize)];
    let mut seen = HashSet::new();
    while let Some((id, depth)) = stack.pop() {
        if depth > 4 || !seen.insert(id) {
            continue;
        }
        for &idx in graph.recipes_by_result.get(&id).into_iter().flatten() {
            for ing in graph.recipes[idx].ingredients.iter() {
                if let Some(ing_item) = graph.item_by_slug(&ing.item_slug) {
                    if ing_item.id == material {
                        return true;
                    }
                    stack.push((ing_item.id, depth + 1));
                }
            }
        }
    }
    false
}

fn is_junk(item: &ItemSummary) -> bool {
    matches!(
        item.item_type.as_str(),
        "Recyclable" | "Trinket" | "Nature" | "Topside Material"
    )
}

fn stash_totals(tracker: &TrackerSnapshot) -> HashMap<i64, i32> {
    let mut totals = HashMap::new();
    for row in tracker.inventory.iter().filter(|row| row.quantity > 0) {
        *totals.entry(row.item_id).or_insert(0) += row.quantity;
    }
    totals
}

fn priority_rank(priority: &str) -> u8 {
    match priority {
        "high" => 0,
        "normal" => 1,
        _ => 2,
    }
}
