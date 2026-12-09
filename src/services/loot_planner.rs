use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::models::{Item, ItemFindingData, METHOD_RECYCLING, METHOD_SALVAGING, MapCallout, MapPoi};
use crate::services::catalog::{CatalogGraph, TrackerSnapshot, slugify};

const MAX_SALVAGE_DEPTH: usize = 3;
const MAX_CRAFT_SUFFIXES_PER_PAIR: usize = 3;
const MAX_SALVAGE_CHAINS_PER_PAIR: usize = 2;
const MAX_PATHS_PER_ITEM: usize = 8;
const MAX_EXPLORER_SALVAGE_SOURCES: usize = 80;
const MAX_PATHS_PER_EXPLORER_SOURCE: usize = 4;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ItemSummary {
    pub id: i64,
    pub slug: String,
    pub name: String,
    pub image_url: String,
    pub rarity: String,
    pub rarity_sort: i32,
    pub item_type: String,
    pub locations: Vec<String>,
    pub sell_price: Option<i32>,
    pub weight: Option<f64>,
    pub is_weapon: bool,
    pub base_weapon: Option<String>,
    pub tier: Option<i32>,
}

impl From<&Item> for ItemSummary {
    fn from(item: &Item) -> Self {
        Self {
            id: item.id,
            slug: item.slug.clone(),
            name: item.name.clone(),
            image_url: item.image_url.clone(),
            rarity: item.rarity.clone(),
            rarity_sort: item.rarity_sort,
            item_type: item.item_type.clone(),
            locations: item.locations.0.clone(),
            sell_price: item.sell_price,
            weight: item.weight,
            is_weapon: item.is_weapon,
            base_weapon: item.base_weapon.clone(),
            tier: item.tier,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StepKind {
    Recycle,
    Salvage,
    Craft,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct LootPathStep {
    pub kind: StepKind,
    pub from_slug: String,
    pub from_name: String,
    pub from_image_url: String,
    pub to_slug: String,
    pub to_name: String,
    pub to_image_url: String,
    pub input_qty: i32,
    pub output_qty: i32,
    pub method: Option<String>,
    pub station: Option<String>,
    pub require_blueprint: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct LootPath {
    pub target_slug: String,
    pub target_name: String,
    pub goal_labels: Vec<String>,
    pub steps: Vec<LootPathStep>,
    pub summary: String,
    pub hop_count: usize,
    pub uses_salvage_topside: bool,
    pub uses_speranza_recycle: bool,
    pub uses_craft: bool,
    pub net_yield_per_source: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TopsideAction {
    KeepDirect,
    KeepForRecycle,
    SalvageTopside,
    CraftIngredient,
    Excluded,
    SafeToSkip,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SalvageOutputSummary {
    pub item: ItemSummary,
    pub output_qty: i32,
    pub method: String,
    pub is_needed_material: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct GoalRequirementProgress {
    pub item: ItemSummary,
    pub required_qty: i32,
    pub have_qty: i32,
    pub remaining_qty: i32,
    pub excluded: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ActiveGoalProgress {
    pub goal_id: i64,
    pub goal_type: String,
    pub label: String,
    pub category: String,
    pub priority: String,
    pub owner: String,
    pub quantity: i32,
    pub completed: bool,
    pub notes: Option<String>,
    pub item: Option<ItemSummary>,
    pub workshop_upgrade_id: Option<i64>,
    pub station: Option<String>,
    pub station_slug: Option<String>,
    pub station_level: Option<i32>,
    pub station_image_url: Option<String>,
    pub requirements: Vec<GoalRequirementProgress>,
    pub total_required: i32,
    pub total_have: i32,
    pub ready_to_complete: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DirectNeedSummary {
    pub item: ItemSummary,
    pub required_qty: i32,
    pub have_qty: i32,
    pub remaining_qty: i32,
    pub excluded: bool,
    pub highest_priority: String,
    pub categories: Vec<String>,
    pub goal_labels: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TopsideTarget {
    pub item: ItemSummary,
    pub direct_required_qty: i32,
    pub direct_remaining_qty: i32,
    pub have_qty: i32,
    pub is_direct_need: bool,
    pub is_craft_ingredient: bool,
    pub is_salvage_source: bool,
    pub best_action: TopsideAction,
    pub highest_priority: String,
    pub goal_labels: Vec<String>,
    pub paths: Vec<LootPath>,
    pub recycle_outputs: Vec<SalvageOutputSummary>,
    pub salvage_outputs: Vec<SalvageOutputSummary>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StashActionYield {
    pub item: ItemSummary,
    pub qty_per_unit: i32,
    pub total_possible_qty: i32,
    pub needed_qty: i32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StashAction {
    pub action_kind: String,
    pub item: ItemSummary,
    pub available_surplus_qty: i32,
    pub description: String,
    pub station: Option<String>,
    pub yields: Vec<StashActionYield>,
    pub goal_labels: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct LootPlanStats {
    pub active_goal_count: usize,
    pub direct_need_count: usize,
    pub topside_target_count: usize,
    pub stash_action_count: usize,
    pub excluded_count: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct RecommendedPoi {
    pub slug: String,
    pub name: String,
    pub layer: String,
    pub loot_tier: String,
    pub loot_zones: Vec<String>,
    pub matched_zones: Vec<String>,
    pub x_pct: f64,
    pub y_pct: f64,
    pub key_or_puzzle: Option<String>,
    pub notes: Option<String>,
    pub is_explicit_callout: bool,
    pub callout_note: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ItemMapRecommendation {
    pub map_slug: String,
    pub map_name: String,
    pub difficulty: i32,
    pub is_dynamic_loot: bool,
    pub banner_url: String,
    pub tactical_map_url: String,
    pub secondary_map_url: Option<String>,
    pub primary_layer_label: String,
    pub secondary_layer_label: Option<String>,
    pub score: i32,
    pub matched_zones: Vec<String>,
    pub callouts: Vec<MapCallout>,
    pub recommended_pois: Vec<RecommendedPoi>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PoiMatchedItem {
    pub item: ItemSummary,
    pub best_action: TopsideAction,
    pub direct_remaining_qty: i32,
    pub matched_zones: Vec<String>,
    pub callout_note: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RaidPoiHit {
    pub slug: String,
    pub name: String,
    pub layer: String,
    pub loot_tier: String,
    pub loot_zones: Vec<String>,
    pub x_pct: f64,
    pub y_pct: f64,
    pub key_or_puzzle: Option<String>,
    pub notes: Option<String>,
    pub matched_item_count: usize,
    pub matched_items: Vec<PoiMatchedItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RaidMapRecommendation {
    pub map_slug: String,
    pub map_name: String,
    pub difficulty: i32,
    pub raid_minutes: i32,
    pub is_dynamic_loot: bool,
    pub banner_url: String,
    pub tactical_map_url: String,
    pub score: i32,
    pub matched_target_count: usize,
    pub direct_need_count: usize,
    pub explicit_callout_count: usize,
    pub top_zones: Vec<String>,
    pub top_pois: Vec<RaidPoiHit>,
    pub top_items: Vec<ItemSummary>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct InteractivePoiView {
    pub slug: String,
    pub name: String,
    pub layer: String,
    pub loot_tier: String,
    pub loot_zones: Vec<String>,
    pub x_pct: f64,
    pub y_pct: f64,
    pub key_or_puzzle: Option<String>,
    pub notes: Option<String>,
    pub matched_items: Vec<PoiMatchedItem>,
    pub highlight_match: bool,
    pub highlight_callout: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct InteractiveMapData {
    pub slug: String,
    pub name: String,
    pub wiki_page: String,
    pub difficulty: i32,
    pub unlock_rounds: i32,
    pub raid_minutes: i32,
    pub is_dynamic_loot: bool,
    pub banner_url: String,
    pub tactical_map_url: String,
    pub secondary_map_url: Option<String>,
    pub primary_layer_label: String,
    pub secondary_layer_label: Option<String>,
    pub description: String,
    pub conditions: Vec<String>,
    pub score: i32,
    pub matched_target_count: usize,
    pub direct_need_count: usize,
    pub top_zones: Vec<String>,
    pub pois: Vec<InteractivePoiView>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MapHighlightItem {
    pub item: ItemSummary,
    pub finding_data: ItemFindingData,
    pub matched_zones: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct LootPlan {
    pub owner_filter: Option<String>,
    pub active_goals: Vec<ActiveGoalProgress>,
    pub direct_needs: Vec<DirectNeedSummary>,
    pub topside_targets: Vec<TopsideTarget>,
    pub stash_actions: Vec<StashAction>,
    pub excluded_slugs: Vec<String>,
    pub map_recommendations: Vec<RaidMapRecommendation>,
    pub stats: LootPlanStats,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TopsideItemVerdict {
    pub query: String,
    pub matched: bool,
    pub item: Option<ItemSummary>,
    pub verdict: TopsideAction,
    pub reason: String,
    pub have_qty: i32,
    pub direct_needed_qty: i32,
    pub direct_remaining_qty: i32,
    pub excluded_reason: Option<String>,
    pub goal_labels: Vec<String>,
    pub paths: Vec<LootPath>,
    pub recycle_outputs: Vec<SalvageOutputSummary>,
    pub salvage_outputs: Vec<SalvageOutputSummary>,
    pub recycle_vs_salvage_note: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CraftTreeNode {
    pub item: ItemSummary,
    pub qty_needed: i32,
    pub have_qty: i32,
    pub excluded: bool,
    pub recipes: Vec<CraftRecipeNode>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CraftRecipeNode {
    pub recipe_id: i64,
    pub result_qty: i32,
    pub station: Option<String>,
    pub require_blueprint: bool,
    pub require_skill: Option<String>,
    pub ingredients: Vec<CraftTreeNode>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ReverseSalvageSource {
    pub source_item: ItemSummary,
    pub direct_output_qty: Option<i32>,
    pub methods: Vec<String>,
    pub paths: Vec<LootPath>,
    pub excluded: bool,
    pub have_qty: i32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UsedInRecipeSummary {
    pub recipe_id: i64,
    pub result_item: ItemSummary,
    pub result_qty: i32,
    pub ingredient_qty: i32,
    pub station: Option<String>,
    pub require_blueprint: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UsedInUpgradeSummary {
    pub upgrade_id: i64,
    pub station: String,
    pub station_slug: String,
    pub level: i32,
    pub station_image_url: String,
    pub required_qty: i32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ItemInventoryBreakdown {
    pub shared: i32,
    pub raider_1: i32,
    pub raider_2: i32,
    pub total: i32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ItemExplorerData {
    pub item: ItemSummary,
    pub description: String,
    pub wiki_page: String,
    pub stack_size: Option<i32>,
    pub inventory: ItemInventoryBreakdown,
    pub direct_needed_qty: i32,
    pub direct_remaining_qty: i32,
    pub excluded: bool,
    pub excluded_reason: Option<String>,
    pub verdict: TopsideAction,
    pub active_paths_to_goals: Vec<LootPath>,
    pub craft_tree: CraftTreeNode,
    pub salvage_sources: Vec<ReverseSalvageSource>,
    pub recycle_outputs: Vec<SalvageOutputSummary>,
    pub salvage_outputs: Vec<SalvageOutputSummary>,
    pub used_in_recipes: Vec<UsedInRecipeSummary>,
    pub used_in_upgrades: Vec<UsedInUpgradeSummary>,
    pub finding_data: ItemFindingData,
    pub map_recommendations: Vec<ItemMapRecommendation>,
}

#[derive(Clone)]
struct DirectNeedAcc {
    required_qty: i32,
    highest_priority: String,
    categories: Vec<String>,
    goal_labels: Vec<String>,
}

#[derive(Clone)]
struct CraftSuffix {
    root_target_id: i64,
    steps: Vec<LootPathStep>,
    node_ids: Vec<i64>,
    yield_multiplier: f64,
}

#[derive(Clone)]
struct SalvagePrefix {
    source_id: i64,
    steps: Vec<LootPathStep>,
    node_ids: Vec<i64>,
    yield_multiplier: f64,
}

struct CandidateAcc {
    is_direct_need: bool,
    is_craft_ingredient: bool,
    is_salvage_source: bool,
    highest_priority: String,
    goal_labels: Vec<String>,
    paths: Vec<LootPath>,
}

impl Default for CandidateAcc {
    fn default() -> Self {
        Self {
            is_direct_need: false,
            is_craft_ingredient: false,
            is_salvage_source: false,
            highest_priority: "low".to_owned(),
            goal_labels: Vec::new(),
            paths: Vec::new(),
        }
    }
}

pub fn compute_loot_plan(graph: &CatalogGraph, tracker: &TrackerSnapshot, owner_filter: Option<&str>) -> LootPlan {
    let normalized_owner = owner_filter
        .map(str::trim)
        .filter(|value| !value.is_empty() && !value.eq_ignore_ascii_case("all"));

    let max_craft_depth = tracker.settings.max_craft_depth.clamp(1, 10) as usize;
    let allow_recycling = tracker.settings.allow_speranza_recycling;
    let allow_salvaging = tracker.settings.allow_topside_salvaging;

    let excluded_ids: HashSet<i64> = tracker.excluded.iter().map(|row| row.item_id).collect();
    let mut excluded_slugs: Vec<String> = tracker
        .excluded
        .iter()
        .filter_map(|row| graph.item_by_id(row.item_id).map(|item| item.slug.clone()))
        .collect();
    excluded_slugs.sort();
    excluded_slugs.dedup();

    let have_by_item = aggregate_inventory(tracker, normalized_owner);

    let mut active_goals = Vec::new();
    let mut direct_acc: HashMap<i64, DirectNeedAcc> = HashMap::new();

    for goal in &tracker.goals {
        if goal.completed {
            continue;
        }
        if let Some(owner) = normalized_owner
            && goal.owner != owner
        {
            continue;
        }

        if let Some((progress, req_pairs)) = expand_goal(graph, goal, &have_by_item, &excluded_ids) {
            for (item_id, qty) in req_pairs {
                let entry = direct_acc.entry(item_id).or_insert_with(|| DirectNeedAcc {
                    required_qty: 0,
                    highest_priority: goal.priority.clone(),
                    categories: Vec::new(),
                    goal_labels: Vec::new(),
                });
                entry.required_qty += qty;
                entry.highest_priority = higher_priority(&entry.highest_priority, &goal.priority).to_owned();
                push_unique(&mut entry.categories, &goal.category);
                push_unique(&mut entry.goal_labels, &progress.label);
            }
            active_goals.push(progress);
        }
    }

    active_goals.sort_by(|a, b| {
        priority_rank(&a.priority)
            .cmp(&priority_rank(&b.priority))
            .then_with(|| a.label.cmp(&b.label))
            .then_with(|| a.goal_id.cmp(&b.goal_id))
    });

    let mut direct_needs = Vec::new();
    let mut unmet_direct_ids = Vec::new();
    for (&item_id, acc) in &direct_acc {
        let Some(item) = graph.item_by_id(item_id) else {
            continue;
        };
        let have_qty = *have_by_item.get(&item_id).unwrap_or(&0);
        let remaining_qty = (acc.required_qty - have_qty).max(0);
        let excluded = excluded_ids.contains(&item_id);

        if remaining_qty > 0 && !excluded {
            unmet_direct_ids.push(item_id);
        }

        direct_needs.push(DirectNeedSummary {
            item: ItemSummary::from(item),
            required_qty: acc.required_qty,
            have_qty,
            remaining_qty,
            excluded,
            highest_priority: acc.highest_priority.clone(),
            categories: acc.categories.clone(),
            goal_labels: acc.goal_labels.clone(),
        });
    }

    direct_needs.sort_by(|a, b| {
        a.excluded
            .cmp(&b.excluded)
            .then_with(|| (b.remaining_qty > 0).cmp(&(a.remaining_qty > 0)))
            .then_with(|| priority_rank(&a.highest_priority).cmp(&priority_rank(&b.highest_priority)))
            .then_with(|| b.remaining_qty.cmp(&a.remaining_qty))
            .then_with(|| a.item.name.cmp(&b.item.name))
    });

    // Build material sinks: every unmet direct need + every recursive crafting ingredient feeding it.
    let mut craft_suffixes_by_sink: HashMap<i64, Vec<CraftSuffix>> = HashMap::new();
    let mut craft_ingredient_ids: HashSet<i64> = HashSet::new();
    let mut material_goal_labels: HashMap<i64, Vec<String>> = HashMap::new();
    let mut material_priority: HashMap<i64, String> = HashMap::new();

    for &target_id in &unmet_direct_ids {
        let Some(acc) = direct_acc.get(&target_id) else {
            continue;
        };

        for label in &acc.goal_labels {
            push_unique(material_goal_labels.entry(target_id).or_default(), label);
        }
        material_priority
            .entry(target_id)
            .and_modify(|p| *p = higher_priority(p, &acc.highest_priority).to_owned())
            .or_insert_with(|| acc.highest_priority.clone());

        craft_suffixes_by_sink.entry(target_id).or_default().push(CraftSuffix {
            root_target_id: target_id,
            steps: Vec::new(),
            node_ids: vec![target_id],
            yield_multiplier: 1.0,
        });

        let expanded = expand_craft_suffixes(graph, target_id, max_craft_depth, &excluded_ids);
        for (ing_id, suffixes) in expanded {
            craft_ingredient_ids.insert(ing_id);
            for label in &acc.goal_labels {
                push_unique(material_goal_labels.entry(ing_id).or_default(), label);
            }
            material_priority
                .entry(ing_id)
                .and_modify(|p| *p = higher_priority(p, &acc.highest_priority).to_owned())
                .or_insert_with(|| acc.highest_priority.clone());
            craft_suffixes_by_sink.entry(ing_id).or_default().extend(suffixes);
        }
    }

    let mut needed_material_ids: HashSet<i64> = unmet_direct_ids.iter().copied().collect();
    needed_material_ids.extend(craft_ingredient_ids.iter().copied());

    let mut candidates: HashMap<i64, CandidateAcc> = HashMap::new();

    for &item_id in &unmet_direct_ids {
        let acc = &direct_acc[&item_id];
        let cand = candidates.entry(item_id).or_default();
        cand.is_direct_need = true;
        cand.highest_priority = higher_priority(&cand.highest_priority, &acc.highest_priority).to_owned();
        for label in &acc.goal_labels {
            push_unique(&mut cand.goal_labels, label);
        }
    }

    // Add crafting ingredient candidates and their craft-only paths.
    for (&sink_id, suffixes) in &craft_suffixes_by_sink {
        for suffix in suffixes {
            if suffix.steps.is_empty() {
                continue;
            }
            let Some(root_item) = graph.item_by_id(suffix.root_target_id) else {
                continue;
            };
            let Some(root_acc) = direct_acc.get(&suffix.root_target_id) else {
                continue;
            };

            let path = build_loot_path(
                root_item,
                root_acc.goal_labels.clone(),
                suffix.steps.clone(),
                suffix.yield_multiplier,
            );

            let cand = candidates.entry(sink_id).or_default();
            cand.is_craft_ingredient = true;
            cand.highest_priority = higher_priority(&cand.highest_priority, &root_acc.highest_priority).to_owned();
            for label in &root_acc.goal_labels {
                push_unique(&mut cand.goal_labels, label);
            }
            cand.paths.push(path);
        }
    }

    // Reverse salvage/recycle expansion from EVERY needed material sink (direct needs + craft ingredients).
    if allow_recycling || allow_salvaging {
        let mut sink_ids: Vec<i64> = craft_suffixes_by_sink.keys().copied().collect();
        sink_ids.sort_unstable();

        for sink_id in sink_ids {
            let Some(suffixes) = craft_suffixes_by_sink.get(&sink_id) else {
                continue;
            };

            let salvage_prefixes = expand_salvage_prefixes(
                graph,
                sink_id,
                MAX_SALVAGE_DEPTH,
                allow_recycling,
                allow_salvaging,
                &excluded_ids,
            );

            for prefix in salvage_prefixes {
                if excluded_ids.contains(&prefix.source_id) {
                    continue;
                }
                // Breaking down something the plan itself still needs just loops the BOM back onto its own inputs.
                if prefix
                    .node_ids
                    .iter()
                    .any(|nid| *nid != sink_id && needed_material_ids.contains(nid))
                {
                    continue;
                }

                for suffix in suffixes {
                    // Prevent cycles across the combined salvage -> craft boundary.
                    if prefix
                        .node_ids
                        .iter()
                        .any(|nid| *nid != sink_id && suffix.node_ids.contains(nid))
                    {
                        continue;
                    }
                    if prefix.source_id == suffix.root_target_id {
                        continue;
                    }

                    let Some(root_item) = graph.item_by_id(suffix.root_target_id) else {
                        continue;
                    };
                    let Some(root_acc) = direct_acc.get(&suffix.root_target_id) else {
                        continue;
                    };

                    let mut steps = prefix.steps.clone();
                    steps.extend(suffix.steps.iter().cloned());
                    let yield_mult = prefix.yield_multiplier * suffix.yield_multiplier;

                    let path = build_loot_path(root_item, root_acc.goal_labels.clone(), steps, yield_mult);

                    let cand = candidates.entry(prefix.source_id).or_default();
                    cand.is_salvage_source = true;
                    cand.highest_priority =
                        higher_priority(&cand.highest_priority, &root_acc.highest_priority).to_owned();
                    for label in &root_acc.goal_labels {
                        push_unique(&mut cand.goal_labels, label);
                    }
                    cand.paths.push(path);
                }
            }
        }
    }

    let mut topside_targets = Vec::new();
    for (item_id, mut cand) in candidates {
        if excluded_ids.contains(&item_id) {
            continue;
        }
        let Some(item) = graph.item_by_id(item_id) else {
            continue;
        };

        let direct_required_qty = direct_acc.get(&item_id).map(|a| a.required_qty).unwrap_or(0);
        let have_qty = *have_by_item.get(&item_id).unwrap_or(&0);
        let direct_remaining_qty = (direct_required_qty - have_qty).max(0);

        let paths = dedupe_and_rank_paths(cand.paths, &direct_acc, MAX_PATHS_PER_ITEM);
        let (recycle_outputs, salvage_outputs) = collect_item_salvage_summaries(graph, item_id, &needed_material_ids);

        let best_action = choose_best_action(
            cand.is_direct_need && direct_remaining_qty > 0,
            cand.is_craft_ingredient,
            cand.is_salvage_source,
            &paths,
            allow_recycling,
            allow_salvaging,
        );

        cand.goal_labels.sort();
        cand.goal_labels.dedup();

        topside_targets.push(TopsideTarget {
            item: ItemSummary::from(item),
            direct_required_qty,
            direct_remaining_qty,
            have_qty,
            is_direct_need: cand.is_direct_need && direct_remaining_qty > 0,
            is_craft_ingredient: cand.is_craft_ingredient,
            is_salvage_source: cand.is_salvage_source,
            best_action,
            highest_priority: cand.highest_priority,
            goal_labels: cand.goal_labels,
            paths,
            recycle_outputs,
            salvage_outputs,
        });
    }

    topside_targets.sort_by(|a, b| {
        action_sort_rank(a.best_action)
            .cmp(&action_sort_rank(b.best_action))
            .then_with(|| priority_rank(&a.highest_priority).cmp(&priority_rank(&b.highest_priority)))
            .then_with(|| b.goal_labels.len().cmp(&a.goal_labels.len()))
            .then_with(|| {
                let a_hops = a.paths.first().map(|p| p.hop_count).unwrap_or(0);
                let b_hops = b.paths.first().map(|p| p.hop_count).unwrap_or(0);
                a_hops.cmp(&b_hops)
            })
            .then_with(|| {
                let a_yield = a.paths.first().map(|p| p.net_yield_per_source).unwrap_or(0.0);
                let b_yield = b.paths.first().map(|p| p.net_yield_per_source).unwrap_or(0.0);
                b_yield.total_cmp(&a_yield)
            })
            .then_with(|| a.item.name.cmp(&b.item.name))
    });

    let stash_actions = compute_stash_actions(
        graph,
        &have_by_item,
        &direct_acc,
        &needed_material_ids,
        &material_goal_labels,
        &excluded_ids,
        allow_recycling,
    );

    let map_recommendations = compute_raid_map_recommendations(graph, &topside_targets);

    let stats = LootPlanStats {
        active_goal_count: active_goals.len(),
        direct_need_count: direct_needs
            .iter()
            .filter(|n| !n.excluded && n.remaining_qty > 0)
            .count(),
        topside_target_count: topside_targets.len(),
        stash_action_count: stash_actions.len(),
        excluded_count: excluded_slugs.len(),
    };

    LootPlan {
        owner_filter: normalized_owner.map(ToOwned::to_owned),
        active_goals,
        direct_needs,
        topside_targets,
        stash_actions,
        excluded_slugs,
        map_recommendations,
        stats,
    }
}

pub fn evaluate_topside_items(
    graph: &CatalogGraph,
    tracker: &TrackerSnapshot,
    queries: &[String],
) -> Vec<TopsideItemVerdict> {
    let plan = compute_loot_plan(graph, tracker, None);
    let have_by_item = aggregate_inventory(tracker, None);

    let targets_by_id: HashMap<i64, &TopsideTarget> = plan
        .topside_targets
        .iter()
        .map(|target| (target.item.id, target))
        .collect();
    let direct_by_id: HashMap<i64, &DirectNeedSummary> =
        plan.direct_needs.iter().map(|need| (need.item.id, need)).collect();
    let excluded_by_id: HashMap<i64, Option<String>> = tracker
        .excluded
        .iter()
        .map(|row| (row.item_id, row.reason.clone()))
        .collect();
    let needed_material_ids: HashSet<i64> = plan
        .topside_targets
        .iter()
        .filter(|t| t.is_direct_need || t.is_craft_ingredient)
        .map(|t| t.item.id)
        .collect();

    queries
        .iter()
        .map(|query| {
            let Some(item) = graph.find_item_by_query(query) else {
                return TopsideItemVerdict {
                    query: query.clone(),
                    matched: false,
                    item: None,
                    verdict: TopsideAction::SafeToSkip,
                    reason: format!("No ARC Raiders catalog item matched \"{query}\"."),
                    have_qty: 0,
                    direct_needed_qty: 0,
                    direct_remaining_qty: 0,
                    excluded_reason: None,
                    goal_labels: Vec::new(),
                    paths: Vec::new(),
                    recycle_outputs: Vec::new(),
                    salvage_outputs: Vec::new(),
                    recycle_vs_salvage_note: None,
                };
            };

            let summary = ItemSummary::from(item);
            let have_qty = *have_by_item.get(&item.id).unwrap_or(&0);
            let (direct_needed_qty, direct_remaining_qty) = direct_by_id
                .get(&item.id)
                .map(|d| (d.required_qty, d.remaining_qty))
                .unwrap_or((0, 0));
            let (recycle_outputs, salvage_outputs) =
                collect_item_salvage_summaries(graph, item.id, &needed_material_ids);
            let recycle_vs_salvage_note = build_recycle_vs_salvage_note(&recycle_outputs, &salvage_outputs);

            if let Some(reason_opt) = excluded_by_id.get(&item.id) {
                let reason = match reason_opt {
                    Some(note) if !note.trim().is_empty() => {
                        format!("Marked as not needed: {}", note.trim())
                    }
                    _ => "Marked as excluded / not needed in squad tracker.".to_owned(),
                };
                return TopsideItemVerdict {
                    query: query.clone(),
                    matched: true,
                    item: Some(summary),
                    verdict: TopsideAction::Excluded,
                    reason,
                    have_qty,
                    direct_needed_qty,
                    direct_remaining_qty,
                    excluded_reason: reason_opt.clone(),
                    goal_labels: Vec::new(),
                    paths: Vec::new(),
                    recycle_outputs,
                    salvage_outputs,
                    recycle_vs_salvage_note,
                };
            }

            if let Some(target) = targets_by_id.get(&item.id) {
                let reason = build_verdict_reason(target);
                return TopsideItemVerdict {
                    query: query.clone(),
                    matched: true,
                    item: Some(summary),
                    verdict: target.best_action,
                    reason,
                    have_qty,
                    direct_needed_qty,
                    direct_remaining_qty,
                    excluded_reason: None,
                    goal_labels: target.goal_labels.clone(),
                    paths: target.paths.clone(),
                    recycle_outputs,
                    salvage_outputs,
                    recycle_vs_salvage_note,
                };
            }

            let reason = match item.sell_price {
                Some(price) if price > 0 => {
                    format!("Not needed for any active goals or crafting/salvage chains (sells for {price} credits).")
                }
                _ => "Not needed for any active goals or crafting/salvage chains.".to_owned(),
            };

            TopsideItemVerdict {
                query: query.clone(),
                matched: true,
                item: Some(summary),
                verdict: TopsideAction::SafeToSkip,
                reason,
                have_qty,
                direct_needed_qty,
                direct_remaining_qty,
                excluded_reason: None,
                goal_labels: Vec::new(),
                paths: Vec::new(),
                recycle_outputs,
                salvage_outputs,
                recycle_vs_salvage_note,
            }
        })
        .collect()
}

pub fn build_item_explorer(
    graph: &CatalogGraph,
    tracker: &TrackerSnapshot,
    item_slug: &str,
) -> Option<ItemExplorerData> {
    let item = graph.item_by_slug(item_slug)?;
    let max_craft_depth = tracker.settings.max_craft_depth.clamp(1, 10) as usize;
    let allow_recycling = tracker.settings.allow_speranza_recycling;
    let allow_salvaging = tracker.settings.allow_topside_salvaging;

    let excluded_ids: HashSet<i64> = tracker.excluded.iter().map(|row| row.item_id).collect();
    let excluded_reason = tracker
        .excluded
        .iter()
        .find(|row| row.item_id == item.id)
        .and_then(|row| row.reason.clone());
    let excluded = excluded_ids.contains(&item.id);

    let have_by_item = aggregate_inventory(tracker, None);
    let inventory = item_inventory_breakdown(tracker, item.id);

    let plan = compute_loot_plan(graph, tracker, None);
    let needed_material_ids: HashSet<i64> = plan
        .topside_targets
        .iter()
        .filter(|t| t.is_direct_need || t.is_craft_ingredient)
        .map(|t| t.item.id)
        .collect();

    let (direct_needed_qty, direct_remaining_qty) = plan
        .direct_needs
        .iter()
        .find(|d| d.item.id == item.id)
        .map(|d| (d.required_qty, d.remaining_qty))
        .unwrap_or((0, 0));

    let (verdict, active_paths_to_goals) = if excluded {
        (TopsideAction::Excluded, Vec::new())
    } else if let Some(target) = plan.topside_targets.iter().find(|t| t.item.id == item.id) {
        (target.best_action, target.paths.clone())
    } else {
        (TopsideAction::SafeToSkip, Vec::new())
    };

    let mut visited = HashSet::new();
    let craft_tree = build_craft_tree(
        graph,
        item.id,
        1,
        0,
        max_craft_depth,
        &have_by_item,
        &excluded_ids,
        &mut visited,
    );

    let salvage_sources = build_reverse_salvage_sources(
        graph,
        item,
        max_craft_depth,
        allow_recycling,
        allow_salvaging,
        &have_by_item,
        &excluded_ids,
    );

    let (recycle_outputs, salvage_outputs) = collect_item_salvage_summaries(graph, item.id, &needed_material_ids);

    let mut used_in_recipes = Vec::new();
    if let Some(recipe_indices) = graph.recipes_using_slug.get(&item.slug) {
        for &idx in recipe_indices {
            let recipe = &graph.recipes[idx];
            let Some(result_item) = graph.item_by_id(recipe.result_item_id) else {
                continue;
            };
            let ingredient_qty = recipe
                .ingredients
                .iter()
                .filter(|ing| ing.item_slug == item.slug)
                .map(|ing| ing.qty)
                .sum();
            used_in_recipes.push(UsedInRecipeSummary {
                recipe_id: recipe.id,
                result_item: ItemSummary::from(result_item),
                result_qty: recipe.result_qty,
                ingredient_qty,
                station: recipe.station.clone(),
                require_blueprint: recipe.require_blueprint,
            });
        }
    }
    used_in_recipes.sort_by(|a, b| a.result_item.name.cmp(&b.result_item.name));

    let mut used_in_upgrades = Vec::new();
    if let Some(upgrade_ids) = graph.upgrades_using_slug.get(&item.slug) {
        for &upgrade_id in upgrade_ids {
            let Some(upgrade) = graph.upgrades_by_id.get(&upgrade_id) else {
                continue;
            };
            let required_qty = upgrade
                .requirements
                .iter()
                .filter(|req| req.item_slug == item.slug)
                .map(|req| req.qty)
                .sum();
            used_in_upgrades.push(UsedInUpgradeSummary {
                upgrade_id: upgrade.id,
                station: upgrade.station.clone(),
                station_slug: upgrade.station_slug.clone(),
                level: upgrade.level,
                station_image_url: upgrade.station_image_url.clone(),
                required_qty,
            });
        }
    }
    used_in_upgrades.sort_by(|a, b| a.station.cmp(&b.station).then_with(|| a.level.cmp(&b.level)));

    let finding_data = item.finding_data.0.clone();
    let map_recommendations = compute_item_map_recommendations(graph, item);

    Some(ItemExplorerData {
        item: ItemSummary::from(item),
        description: item.description.clone(),
        wiki_page: item.wiki_page.clone(),
        stack_size: item.stack_size,
        inventory,
        direct_needed_qty,
        direct_remaining_qty,
        excluded,
        excluded_reason,
        verdict,
        active_paths_to_goals,
        craft_tree,
        salvage_sources,
        recycle_outputs,
        salvage_outputs,
        used_in_recipes,
        used_in_upgrades,
        finding_data,
        map_recommendations,
    })
}

fn aggregate_inventory(tracker: &TrackerSnapshot, owner_filter: Option<&str>) -> HashMap<i64, i32> {
    let mut totals = HashMap::new();
    for row in &tracker.inventory {
        if let Some(owner) = owner_filter
            && row.owner != owner
        {
            continue;
        }
        if row.quantity > 0 {
            *totals.entry(row.item_id).or_insert(0) += row.quantity;
        }
    }
    totals
}

fn item_inventory_breakdown(tracker: &TrackerSnapshot, item_id: i64) -> ItemInventoryBreakdown {
    let mut shared = 0;
    let mut raider_1 = 0;
    let mut raider_2 = 0;

    for row in &tracker.inventory {
        if row.item_id != item_id || row.quantity <= 0 {
            continue;
        }
        match row.owner.as_str() {
            "shared" => shared += row.quantity,
            "raider_1" => raider_1 += row.quantity,
            "raider_2" => raider_2 += row.quantity,
            _ => shared += row.quantity,
        }
    }

    ItemInventoryBreakdown {
        shared,
        raider_1,
        raider_2,
        total: shared + raider_1 + raider_2,
    }
}

fn expand_goal(
    graph: &CatalogGraph,
    goal: &crate::models::NeedGoal,
    have_by_item: &HashMap<i64, i32>,
    excluded_ids: &HashSet<i64>,
) -> Option<(ActiveGoalProgress, Vec<(i64, i32)>)> {
    let qty_multiplier = goal.quantity.max(1);

    if goal.goal_type == "upgrade" {
        let upgrade_id = goal.workshop_upgrade_id?;
        let upgrade = graph.upgrades_by_id.get(&upgrade_id)?;
        let label = format!("{} Lv {}", upgrade.station, upgrade.level);

        let mut requirements = Vec::new();
        let mut req_pairs = Vec::new();
        let mut total_required = 0;
        let mut total_have = 0;

        for req in &*upgrade.requirements {
            let Some(item) = graph.item_by_slug(&req.item_slug) else {
                continue;
            };
            let required_qty = req.qty.max(1) * qty_multiplier;
            let have_qty = *have_by_item.get(&item.id).unwrap_or(&0);
            let remaining_qty = (required_qty - have_qty).max(0);
            let excluded = excluded_ids.contains(&item.id);

            total_required += required_qty;
            total_have += have_qty.min(required_qty);
            req_pairs.push((item.id, required_qty));

            requirements.push(GoalRequirementProgress {
                item: ItemSummary::from(item),
                required_qty,
                have_qty,
                remaining_qty,
                excluded,
            });
        }

        let ready_to_complete = !requirements.is_empty() && requirements.iter().all(|req| req.remaining_qty == 0);

        return Some((
            ActiveGoalProgress {
                goal_id: goal.id,
                goal_type: goal.goal_type.clone(),
                label,
                category: goal.category.clone(),
                priority: goal.priority.clone(),
                owner: goal.owner.clone(),
                quantity: qty_multiplier,
                completed: goal.completed,
                notes: goal.notes.clone(),
                item: None,
                workshop_upgrade_id: Some(upgrade.id),
                station: Some(upgrade.station.clone()),
                station_slug: Some(upgrade.station_slug.clone()),
                station_level: Some(upgrade.level),
                station_image_url: Some(upgrade.station_image_url.clone()),
                requirements,
                total_required,
                total_have,
                ready_to_complete,
            },
            req_pairs,
        ));
    }

    let item_id = goal.item_id?;
    let item = graph.item_by_id(item_id)?;
    let label = if qty_multiplier > 1 {
        format!("{} x{qty_multiplier}", item.name)
    } else {
        item.name.clone()
    };

    let have_qty = *have_by_item.get(&item.id).unwrap_or(&0);
    let remaining_qty = (qty_multiplier - have_qty).max(0);
    let excluded = excluded_ids.contains(&item.id);
    let item_summary = ItemSummary::from(item);

    let progress = ActiveGoalProgress {
        goal_id: goal.id,
        goal_type: goal.goal_type.clone(),
        label,
        category: goal.category.clone(),
        priority: goal.priority.clone(),
        owner: goal.owner.clone(),
        quantity: qty_multiplier,
        completed: goal.completed,
        notes: goal.notes.clone(),
        item: Some(item_summary.clone()),
        workshop_upgrade_id: None,
        station: None,
        station_slug: None,
        station_level: None,
        station_image_url: None,
        requirements: vec![GoalRequirementProgress {
            item: item_summary,
            required_qty: qty_multiplier,
            have_qty,
            remaining_qty,
            excluded,
        }],
        total_required: qty_multiplier,
        total_have: have_qty.min(qty_multiplier),
        ready_to_complete: remaining_qty == 0,
    };

    Some((progress, vec![(item.id, qty_multiplier)]))
}

fn expand_craft_suffixes(
    graph: &CatalogGraph,
    root_target_id: i64,
    max_depth: usize,
    excluded_ids: &HashSet<i64>,
) -> HashMap<i64, Vec<CraftSuffix>> {
    let mut results: HashMap<i64, Vec<CraftSuffix>> = HashMap::new();
    if max_depth == 0 {
        return results;
    }

    let mut frontier: Vec<(i64, CraftSuffix)> = vec![(
        root_target_id,
        CraftSuffix {
            root_target_id,
            steps: Vec::new(),
            node_ids: vec![root_target_id],
            yield_multiplier: 1.0,
        },
    )];

    for _depth in 0..max_depth {
        let mut next_frontier: Vec<(i64, CraftSuffix)> = Vec::new();

        for (current_id, current_suffix) in frontier {
            let Some(recipe_indices) = graph.recipes_by_result.get(&current_id) else {
                continue;
            };
            let Some(current_item) = graph.item_by_id(current_id) else {
                continue;
            };

            for &recipe_idx in recipe_indices {
                let recipe = &graph.recipes[recipe_idx];
                for ing in &*recipe.ingredients {
                    let Some(ing_item) = graph.item_by_slug(&ing.item_slug) else {
                        continue;
                    };
                    if ing.qty <= 0
                        || excluded_ids.contains(&ing_item.id)
                        || current_suffix.node_ids.contains(&ing_item.id)
                    {
                        continue;
                    }

                    let step = LootPathStep {
                        kind: StepKind::Craft,
                        from_slug: ing_item.slug.clone(),
                        from_name: ing_item.name.clone(),
                        from_image_url: ing_item.image_url.clone(),
                        to_slug: current_item.slug.clone(),
                        to_name: current_item.name.clone(),
                        to_image_url: current_item.image_url.clone(),
                        input_qty: ing.qty,
                        output_qty: recipe.result_qty.max(1),
                        method: None,
                        station: recipe.station.clone(),
                        require_blueprint: recipe.require_blueprint,
                    };

                    let mut steps = Vec::with_capacity(current_suffix.steps.len() + 1);
                    steps.push(step);
                    steps.extend(current_suffix.steps.iter().cloned());

                    let mut node_ids = Vec::with_capacity(current_suffix.node_ids.len() + 1);
                    node_ids.push(ing_item.id);
                    node_ids.extend(current_suffix.node_ids.iter().copied());

                    let step_mult = (recipe.result_qty.max(1) as f64) / (ing.qty.max(1) as f64);
                    let new_suffix = CraftSuffix {
                        root_target_id,
                        steps,
                        node_ids,
                        yield_multiplier: current_suffix.yield_multiplier * step_mult,
                    };

                    let bucket = results.entry(ing_item.id).or_default();
                    if insert_bounded_craft_suffix(bucket, new_suffix.clone()) {
                        next_frontier.push((ing_item.id, new_suffix));
                    }
                }
            }
        }

        if next_frontier.is_empty() {
            break;
        }
        frontier = next_frontier;
    }

    results
}

fn insert_bounded_craft_suffix(bucket: &mut Vec<CraftSuffix>, candidate: CraftSuffix) -> bool {
    let candidate_sig = step_signature(&candidate.steps);
    if bucket
        .iter()
        .any(|existing| step_signature(&existing.steps) == candidate_sig)
    {
        return false;
    }

    if bucket.len() < MAX_CRAFT_SUFFIXES_PER_PAIR {
        bucket.push(candidate);
        bucket.sort_by(|a, b| {
            a.steps
                .len()
                .cmp(&b.steps.len())
                .then_with(|| b.yield_multiplier.total_cmp(&a.yield_multiplier))
        });
        return true;
    }

    let worst = bucket.last().expect("bucket non-empty");
    let is_better = candidate.steps.len() < worst.steps.len()
        || (candidate.steps.len() == worst.steps.len() && candidate.yield_multiplier > worst.yield_multiplier);

    if is_better {
        bucket.pop();
        bucket.push(candidate);
        bucket.sort_by(|a, b| {
            a.steps
                .len()
                .cmp(&b.steps.len())
                .then_with(|| b.yield_multiplier.total_cmp(&a.yield_multiplier))
        });
        true
    } else {
        false
    }
}

fn expand_salvage_prefixes(
    graph: &CatalogGraph,
    sink_id: i64,
    max_depth: usize,
    allow_recycling: bool,
    allow_salvaging: bool,
    excluded_ids: &HashSet<i64>,
) -> Vec<SalvagePrefix> {
    if max_depth == 0 || (!allow_recycling && !allow_salvaging) {
        return Vec::new();
    }

    let mut by_source: HashMap<i64, Vec<SalvagePrefix>> = HashMap::new();
    let mut frontier: Vec<(i64, SalvagePrefix)> = vec![(
        sink_id,
        SalvagePrefix {
            source_id: sink_id,
            steps: Vec::new(),
            node_ids: vec![sink_id],
            yield_multiplier: 1.0,
        },
    )];

    for _depth in 0..max_depth {
        let mut next_frontier: Vec<(i64, SalvagePrefix)> = Vec::new();

        for (current_id, current_prefix) in frontier {
            let Some(edge_indices) = graph.salvage_by_output.get(&current_id) else {
                continue;
            };
            let Some(current_item) = graph.item_by_id(current_id) else {
                continue;
            };

            for &edge_idx in edge_indices {
                let edge = &graph.salvage_outputs[edge_idx];
                let step_kind = match edge.method.as_str() {
                    METHOD_RECYCLING if allow_recycling => StepKind::Recycle,
                    METHOD_SALVAGING if allow_salvaging => StepKind::Salvage,
                    _ => continue,
                };

                if edge.output_qty <= 0
                    || excluded_ids.contains(&edge.input_item_id)
                    || current_prefix.node_ids.contains(&edge.input_item_id)
                {
                    continue;
                }

                let Some(input_item) = graph.item_by_id(edge.input_item_id) else {
                    continue;
                };

                let step = LootPathStep {
                    kind: step_kind,
                    from_slug: input_item.slug.clone(),
                    from_name: input_item.name.clone(),
                    from_image_url: input_item.image_url.clone(),
                    to_slug: current_item.slug.clone(),
                    to_name: current_item.name.clone(),
                    to_image_url: current_item.image_url.clone(),
                    input_qty: 1,
                    output_qty: edge.output_qty,
                    method: Some(edge.method.clone()),
                    station: None,
                    require_blueprint: false,
                };

                let mut steps = Vec::with_capacity(current_prefix.steps.len() + 1);
                steps.push(step);
                steps.extend(current_prefix.steps.iter().cloned());

                let mut node_ids = Vec::with_capacity(current_prefix.node_ids.len() + 1);
                node_ids.push(input_item.id);
                node_ids.extend(current_prefix.node_ids.iter().copied());

                let new_prefix = SalvagePrefix {
                    source_id: input_item.id,
                    steps,
                    node_ids,
                    yield_multiplier: current_prefix.yield_multiplier * (edge.output_qty as f64),
                };

                let bucket = by_source.entry(input_item.id).or_default();
                if insert_bounded_salvage_prefix(bucket, new_prefix.clone()) {
                    next_frontier.push((input_item.id, new_prefix));
                }
            }
        }

        if next_frontier.is_empty() {
            break;
        }
        frontier = next_frontier;
    }

    by_source.into_values().flatten().collect()
}

fn insert_bounded_salvage_prefix(bucket: &mut Vec<SalvagePrefix>, candidate: SalvagePrefix) -> bool {
    let candidate_sig = step_signature(&candidate.steps);
    if bucket
        .iter()
        .any(|existing| step_signature(&existing.steps) == candidate_sig)
    {
        return false;
    }

    // Keep up to MAX_SALVAGE_CHAINS_PER_PAIR per method flavor (recycling vs salvaging) so both options remain visible.
    let cap = MAX_SALVAGE_CHAINS_PER_PAIR * 2;
    if bucket.len() < cap {
        bucket.push(candidate);
        bucket.sort_by(|a, b| {
            a.steps
                .len()
                .cmp(&b.steps.len())
                .then_with(|| b.yield_multiplier.total_cmp(&a.yield_multiplier))
        });
        return true;
    }

    let worst = bucket.last().expect("bucket non-empty");
    let is_better = candidate.steps.len() < worst.steps.len()
        || (candidate.steps.len() == worst.steps.len() && candidate.yield_multiplier > worst.yield_multiplier);

    if is_better {
        bucket.pop();
        bucket.push(candidate);
        bucket.sort_by(|a, b| {
            a.steps
                .len()
                .cmp(&b.steps.len())
                .then_with(|| b.yield_multiplier.total_cmp(&a.yield_multiplier))
        });
        true
    } else {
        false
    }
}

fn build_loot_path(
    target_item: &Item,
    mut goal_labels: Vec<String>,
    steps: Vec<LootPathStep>,
    net_yield_per_source: f64,
) -> LootPath {
    goal_labels.sort();
    goal_labels.dedup();

    let uses_salvage_topside = steps.iter().any(|s| s.kind == StepKind::Salvage);
    let uses_speranza_recycle = steps.iter().any(|s| s.kind == StepKind::Recycle);
    let uses_craft = steps.iter().any(|s| s.kind == StepKind::Craft);
    let summary = format_path_summary(&steps);
    let hop_count = steps.len();

    LootPath {
        target_slug: target_item.slug.clone(),
        target_name: target_item.name.clone(),
        goal_labels,
        steps,
        summary,
        hop_count,
        uses_salvage_topside,
        uses_speranza_recycle,
        uses_craft,
        net_yield_per_source: (net_yield_per_source * 1000.0).round() / 1000.0,
    }
}

fn format_path_summary(steps: &[LootPathStep]) -> String {
    steps
        .iter()
        .map(|step| match step.kind {
            StepKind::Recycle => format!("Recycle {} -> {}x {}", step.from_name, step.output_qty, step.to_name),
            StepKind::Salvage => format!(
                "Salvage topside {} -> {}x {}",
                step.from_name, step.output_qty, step.to_name
            ),
            StepKind::Craft => match &step.station {
                Some(station) if !station.is_empty() => format!(
                    "Craft {} ({}, {}x {})",
                    step.to_name, station, step.input_qty, step.from_name
                ),
                _ => format!("Craft {} ({}x {})", step.to_name, step.input_qty, step.from_name),
            },
        })
        .collect::<Vec<_>>()
        .join(" -> ")
}

fn dedupe_and_rank_paths(
    paths: Vec<LootPath>,
    direct_acc: &HashMap<i64, DirectNeedAcc>,
    max_paths: usize,
) -> Vec<LootPath> {
    let mut seen = HashSet::new();
    let mut unique = Vec::new();

    for path in paths {
        let sig = (path.target_slug.clone(), step_signature(&path.steps));
        if seen.insert(sig) {
            unique.push(path);
        }
    }

    let target_priority_map: HashMap<String, usize> = direct_acc
        .values()
        .flat_map(|acc| {
            let rank = priority_rank(&acc.highest_priority);
            acc.goal_labels.iter().map(move |label| (label.clone(), rank))
        })
        .collect();

    unique.sort_by(|a, b| {
        let a_prio = a
            .goal_labels
            .iter()
            .filter_map(|l| target_priority_map.get(l).copied())
            .min()
            .unwrap_or(1);
        let b_prio = b
            .goal_labels
            .iter()
            .filter_map(|l| target_priority_map.get(l).copied())
            .min()
            .unwrap_or(1);

        a.hop_count
            .cmp(&b.hop_count)
            .then_with(|| a_prio.cmp(&b_prio))
            .then_with(|| b.net_yield_per_source.total_cmp(&a.net_yield_per_source))
            .then_with(|| b.uses_speranza_recycle.cmp(&a.uses_speranza_recycle))
            .then_with(|| a.target_slug.cmp(&b.target_slug))
            .then_with(|| a.summary.cmp(&b.summary))
    });

    // Diversify across distinct target slugs first so versatile materials surface multiple goals.
    let mut selected = Vec::with_capacity(max_paths.min(unique.len()));
    let mut picked_indices = HashSet::new();
    let mut seen_targets = HashSet::new();

    for (idx, path) in unique.iter().enumerate() {
        if selected.len() >= max_paths {
            break;
        }
        if seen_targets.insert(path.target_slug.clone()) {
            selected.push(path.clone());
            picked_indices.insert(idx);
        }
    }

    for (idx, path) in unique.into_iter().enumerate() {
        if selected.len() >= max_paths {
            break;
        }
        if !picked_indices.contains(&idx) {
            selected.push(path);
        }
    }

    selected
}

fn collect_item_salvage_summaries(
    graph: &CatalogGraph,
    item_id: i64,
    needed_material_ids: &HashSet<i64>,
) -> (Vec<SalvageOutputSummary>, Vec<SalvageOutputSummary>) {
    let mut recycle = Vec::new();
    let mut salvage = Vec::new();

    if let Some(indices) = graph.salvage_by_input.get(&item_id) {
        for &idx in indices {
            let row = &graph.salvage_outputs[idx];
            let Some(output_item) = graph.item_by_id(row.output_item_id) else {
                continue;
            };
            let summary = SalvageOutputSummary {
                item: ItemSummary::from(output_item),
                output_qty: row.output_qty,
                method: row.method.clone(),
                is_needed_material: needed_material_ids.contains(&output_item.id),
            };
            if row.method == METHOD_RECYCLING {
                recycle.push(summary);
            } else {
                salvage.push(summary);
            }
        }
    }

    recycle.sort_by(|a, b| {
        b.is_needed_material
            .cmp(&a.is_needed_material)
            .then_with(|| b.output_qty.cmp(&a.output_qty))
            .then_with(|| a.item.name.cmp(&b.item.name))
    });
    salvage.sort_by(|a, b| {
        b.is_needed_material
            .cmp(&a.is_needed_material)
            .then_with(|| b.output_qty.cmp(&a.output_qty))
            .then_with(|| a.item.name.cmp(&b.item.name))
    });

    (recycle, salvage)
}

fn choose_best_action(
    is_direct_need: bool,
    is_craft_ingredient: bool,
    is_salvage_source: bool,
    paths: &[LootPath],
    allow_recycling: bool,
    allow_salvaging: bool,
) -> TopsideAction {
    if is_direct_need {
        return TopsideAction::KeepDirect;
    }
    if is_craft_ingredient {
        return TopsideAction::CraftIngredient;
    }
    if !is_salvage_source {
        return TopsideAction::SafeToSkip;
    }

    let best_recycle_yield = paths
        .iter()
        .filter(|p| p.steps.first().is_some_and(|s| s.kind == StepKind::Recycle))
        .map(|p| p.net_yield_per_source)
        .fold(0.0_f64, f64::max);

    let best_salvage_yield = paths
        .iter()
        .filter(|p| p.steps.first().is_some_and(|s| s.kind == StepKind::Salvage))
        .map(|p| p.net_yield_per_source)
        .fold(0.0_f64, f64::max);

    if allow_recycling && best_recycle_yield > 0.0 {
        if allow_salvaging && best_salvage_yield > best_recycle_yield {
            TopsideAction::SalvageTopside
        } else {
            TopsideAction::KeepForRecycle
        }
    } else if allow_salvaging && best_salvage_yield > 0.0 {
        TopsideAction::SalvageTopside
    } else {
        TopsideAction::KeepForRecycle
    }
}

fn compute_stash_actions(
    graph: &CatalogGraph,
    have_by_item: &HashMap<i64, i32>,
    direct_acc: &HashMap<i64, DirectNeedAcc>,
    needed_material_ids: &HashSet<i64>,
    material_goal_labels: &HashMap<i64, Vec<String>>,
    excluded_ids: &HashSet<i64>,
    allow_recycling: bool,
) -> Vec<StashAction> {
    let mut actions = Vec::new();

    // 1. Craftable right now from current stash.
    let mut sorted_needed: Vec<i64> = needed_material_ids.iter().copied().collect();
    sorted_needed.sort_unstable();

    for target_id in sorted_needed {
        if excluded_ids.contains(&target_id) {
            continue;
        }
        let Some(target_item) = graph.item_by_id(target_id) else {
            continue;
        };
        let Some(recipe_indices) = graph.recipes_by_result.get(&target_id) else {
            continue;
        };

        let target_needed_qty = direct_acc
            .get(&target_id)
            .map(|a| (a.required_qty - *have_by_item.get(&target_id).unwrap_or(&0)).max(0))
            .unwrap_or(1)
            .max(1);

        for &recipe_idx in recipe_indices {
            let recipe = &graph.recipes[recipe_idx];
            if recipe.ingredients.is_empty() {
                continue;
            }

            let mut max_crafts = i32::MAX;
            let mut all_valid = true;

            for ing in &*recipe.ingredients {
                let Some(ing_item) = graph.item_by_slug(&ing.item_slug) else {
                    all_valid = false;
                    break;
                };
                if ing.qty <= 0 || excluded_ids.contains(&ing_item.id) {
                    all_valid = false;
                    break;
                }
                let have_ing = *have_by_item.get(&ing_item.id).unwrap_or(&0);
                let possible = have_ing / ing.qty;
                max_crafts = max_crafts.min(possible);
            }

            if !all_valid || max_crafts <= 0 || max_crafts == i32::MAX {
                continue;
            }

            let total_output = max_crafts * recipe.result_qty.max(1);
            let goal_labels = material_goal_labels.get(&target_id).cloned().unwrap_or_default();
            let station_text = recipe
                .station
                .as_deref()
                .map(|s| format!(" at {s}"))
                .unwrap_or_default();

            actions.push(StashAction {
                action_kind: "craft_now".to_owned(),
                item: ItemSummary::from(target_item),
                available_surplus_qty: max_crafts,
                description: format!(
                    "Craft up to {total_output}x {}{station_text} using stash ingredients.",
                    target_item.name
                ),
                station: recipe.station.clone(),
                yields: vec![StashActionYield {
                    item: ItemSummary::from(target_item),
                    qty_per_unit: recipe.result_qty.max(1),
                    total_possible_qty: total_output,
                    needed_qty: target_needed_qty,
                }],
                goal_labels,
            });
            break;
        }
    }

    // 2. Surplus stash items that can be recycled in Speranza into needed materials.
    if allow_recycling {
        let mut stash_item_ids: Vec<i64> = have_by_item.keys().copied().collect();
        stash_item_ids.sort_unstable();

        for item_id in stash_item_ids {
            if excluded_ids.contains(&item_id) {
                continue;
            }
            let have_qty = *have_by_item.get(&item_id).unwrap_or(&0);
            let direct_req = direct_acc.get(&item_id).map(|a| a.required_qty).unwrap_or(0);
            let surplus = (have_qty - direct_req).max(0);
            if surplus <= 0 {
                continue;
            }
            let Some(item) = graph.item_by_id(item_id) else {
                continue;
            };
            let Some(edge_indices) = graph.salvage_by_input.get(&item_id) else {
                continue;
            };

            let mut yields = Vec::new();
            let mut goal_labels = Vec::new();

            for &edge_idx in edge_indices {
                let edge = &graph.salvage_outputs[edge_idx];
                if edge.method != METHOD_RECYCLING || edge.output_qty <= 0 {
                    continue;
                }
                if !needed_material_ids.contains(&edge.output_item_id) {
                    continue;
                }
                let Some(out_item) = graph.item_by_id(edge.output_item_id) else {
                    continue;
                };
                let needed_qty = direct_acc
                    .get(&out_item.id)
                    .map(|a| (a.required_qty - *have_by_item.get(&out_item.id).unwrap_or(&0)).max(0))
                    .unwrap_or(1)
                    .max(1);

                yields.push(StashActionYield {
                    item: ItemSummary::from(out_item),
                    qty_per_unit: edge.output_qty,
                    total_possible_qty: edge.output_qty * surplus,
                    needed_qty,
                });

                if let Some(labels) = material_goal_labels.get(&out_item.id) {
                    for label in labels {
                        push_unique(&mut goal_labels, label);
                    }
                }
            }

            if yields.is_empty() {
                continue;
            }

            yields.sort_by_key(|y| std::cmp::Reverse(y.total_possible_qty));
            goal_labels.sort();

            let yield_text = yields
                .iter()
                .map(|y| format!("{}x {}", y.total_possible_qty, y.item.name))
                .collect::<Vec<_>>()
                .join(", ");

            actions.push(StashAction {
                action_kind: "recycle_in_speranza".to_owned(),
                item: ItemSummary::from(item),
                available_surplus_qty: surplus,
                description: format!("Recycle {surplus}x {} in Speranza for {yield_text}.", item.name),
                station: Some("Speranza Recycler".to_owned()),
                yields,
                goal_labels,
            });
        }
    }

    actions.sort_by(|a, b| {
        a.action_kind
            .cmp(&b.action_kind)
            .then_with(|| b.goal_labels.len().cmp(&a.goal_labels.len()))
            .then_with(|| a.item.name.cmp(&b.item.name))
    });

    actions
}

#[allow(clippy::too_many_arguments)]
fn build_craft_tree(
    graph: &CatalogGraph,
    item_id: i64,
    qty_needed: i32,
    depth: usize,
    max_depth: usize,
    have_by_item: &HashMap<i64, i32>,
    excluded_ids: &HashSet<i64>,
    visited: &mut HashSet<i64>,
) -> CraftTreeNode {
    let item = graph
        .item_by_id(item_id)
        .expect("craft tree item_id must exist in catalog");
    let have_qty = *have_by_item.get(&item_id).unwrap_or(&0);
    let excluded = excluded_ids.contains(&item_id);

    let mut recipes = Vec::new();
    if depth < max_depth && visited.insert(item_id) {
        if let Some(recipe_indices) = graph.recipes_by_result.get(&item_id) {
            for &idx in recipe_indices {
                let recipe = &graph.recipes[idx];
                let mut ingredients = Vec::new();

                for ing in &*recipe.ingredients {
                    let Some(ing_item) = graph.item_by_slug(&ing.item_slug) else {
                        continue;
                    };
                    if visited.contains(&ing_item.id) {
                        continue;
                    }
                    let child = build_craft_tree(
                        graph,
                        ing_item.id,
                        ing.qty,
                        depth + 1,
                        max_depth,
                        have_by_item,
                        excluded_ids,
                        visited,
                    );
                    ingredients.push(child);
                }

                recipes.push(CraftRecipeNode {
                    recipe_id: recipe.id,
                    result_qty: recipe.result_qty,
                    station: recipe.station.clone(),
                    require_blueprint: recipe.require_blueprint,
                    require_skill: recipe.require_skill.clone(),
                    ingredients,
                });
            }
        }
        visited.remove(&item_id);
    }

    CraftTreeNode {
        item: ItemSummary::from(item),
        qty_needed,
        have_qty,
        excluded,
        recipes,
    }
}

fn build_reverse_salvage_sources(
    graph: &CatalogGraph,
    target_item: &Item,
    max_craft_depth: usize,
    allow_recycling: bool,
    allow_salvaging: bool,
    have_by_item: &HashMap<i64, i32>,
    excluded_ids: &HashSet<i64>,
) -> Vec<ReverseSalvageSource> {
    let empty_excluded = HashSet::new();
    let mut craft_suffixes_by_sink: HashMap<i64, Vec<CraftSuffix>> = HashMap::new();
    craft_suffixes_by_sink
        .entry(target_item.id)
        .or_default()
        .push(CraftSuffix {
            root_target_id: target_item.id,
            steps: Vec::new(),
            node_ids: vec![target_item.id],
            yield_multiplier: 1.0,
        });

    let expanded_craft = expand_craft_suffixes(graph, target_item.id, max_craft_depth, &empty_excluded);
    for (ing_id, suffixes) in expanded_craft {
        craft_suffixes_by_sink.entry(ing_id).or_default().extend(suffixes);
    }

    #[derive(Default)]
    struct ReverseSalvageGroup {
        direct_output_qty: Option<i32>,
        methods: Vec<String>,
        paths: Vec<LootPath>,
    }

    let mut grouped: HashMap<i64, ReverseSalvageGroup> = HashMap::new();

    for (&sink_id, suffixes) in &craft_suffixes_by_sink {
        let prefixes = expand_salvage_prefixes(
            graph,
            sink_id,
            MAX_SALVAGE_DEPTH,
            allow_recycling || !allow_salvaging,
            allow_salvaging || !allow_recycling,
            &empty_excluded,
        );

        for prefix in prefixes {
            if prefix.source_id == target_item.id {
                continue;
            }
            for suffix in suffixes {
                if prefix
                    .node_ids
                    .iter()
                    .any(|nid| *nid != sink_id && suffix.node_ids.contains(nid))
                {
                    continue;
                }

                let mut steps = prefix.steps.clone();
                steps.extend(suffix.steps.iter().cloned());
                let yield_mult = prefix.yield_multiplier * suffix.yield_multiplier;

                let path = build_loot_path(target_item, Vec::new(), steps, yield_mult);
                let entry = grouped.entry(prefix.source_id).or_default();

                if path.hop_count == 1
                    && let Some(first) = path.steps.first()
                {
                    entry.direct_output_qty = Some(entry.direct_output_qty.unwrap_or(0).max(first.output_qty));
                    if let Some(method) = &first.method {
                        push_unique(&mut entry.methods, method);
                    }
                }
                entry.paths.push(path);
            }
        }
    }

    let empty_direct = HashMap::new();
    let mut sources: Vec<ReverseSalvageSource> = grouped
        .into_iter()
        .filter_map(|(source_id, mut group)| {
            let source_item = graph.item_by_id(source_id)?;
            group.methods.sort();
            let ranked_paths = dedupe_and_rank_paths(group.paths, &empty_direct, MAX_PATHS_PER_EXPLORER_SOURCE);
            if ranked_paths.is_empty() {
                return None;
            }
            Some(ReverseSalvageSource {
                source_item: ItemSummary::from(source_item),
                direct_output_qty: group.direct_output_qty,
                methods: group.methods,
                paths: ranked_paths,
                excluded: excluded_ids.contains(&source_id),
                have_qty: *have_by_item.get(&source_id).unwrap_or(&0),
            })
        })
        .collect();

    sources.sort_by(|a, b| {
        b.direct_output_qty
            .is_some()
            .cmp(&a.direct_output_qty.is_some())
            .then_with(|| b.direct_output_qty.cmp(&a.direct_output_qty))
            .then_with(|| {
                let a_hops = a.paths.first().map(|p| p.hop_count).unwrap_or(usize::MAX);
                let b_hops = b.paths.first().map(|p| p.hop_count).unwrap_or(usize::MAX);
                a_hops.cmp(&b_hops)
            })
            .then_with(|| {
                let a_yield = a.paths.first().map(|p| p.net_yield_per_source).unwrap_or(0.0);
                let b_yield = b.paths.first().map(|p| p.net_yield_per_source).unwrap_or(0.0);
                b_yield.total_cmp(&a_yield)
            })
            .then_with(|| a.source_item.name.cmp(&b.source_item.name))
    });

    sources.truncate(MAX_EXPLORER_SALVAGE_SOURCES);
    sources
}

fn build_recycle_vs_salvage_note(recycle: &[SalvageOutputSummary], salvage: &[SalvageOutputSummary]) -> Option<String> {
    let recycle_needed: i32 = recycle
        .iter()
        .filter(|r| r.is_needed_material)
        .map(|r| r.output_qty)
        .sum();
    let salvage_needed: i32 = salvage
        .iter()
        .filter(|s| s.is_needed_material)
        .map(|s| s.output_qty)
        .sum();

    if !recycle.is_empty() && !salvage.is_empty() {
        if recycle_needed > salvage_needed {
            return Some(
                "Extract to Speranza for recycling — yields more needed materials than topside salvaging.".to_owned(),
            );
        }
        if salvage_needed > recycle_needed {
            return Some("Salvage topside — yields more needed materials than Speranza recycling.".to_owned());
        }
        if recycle_needed > 0 && salvage_needed > 0 {
            return Some(
                "Both Speranza recycling and topside salvaging yield the same needed quantity — topside salvage saves backpack space."
                    .to_owned(),
            );
        }
        return Some("Speranza recycling generally gives higher material returns than topside salvaging.".to_owned());
    }

    if !recycle.is_empty() {
        return Some("Only recyclable in Speranza (no topside field salvage output).".to_owned());
    }

    if !salvage.is_empty() {
        return Some("Only salvageable topside.".to_owned());
    }

    None
}

fn build_verdict_reason(target: &TopsideTarget) -> String {
    let goals = if target.goal_labels.is_empty() {
        "active goals".to_owned()
    } else {
        target.goal_labels.join(", ")
    };

    match target.best_action {
        TopsideAction::KeepDirect => format!(
            "Directly needed ({} more required, {} in stash) for {goals}.",
            target.direct_remaining_qty, target.have_qty
        ),
        TopsideAction::CraftIngredient => {
            if let Some(best) = target.paths.first() {
                format!("Crafting ingredient for {goals}: {}.", best.summary)
            } else {
                format!("Crafting ingredient for {goals}.")
            }
        }
        TopsideAction::KeepForRecycle => {
            if let Some(best) = target.paths.first() {
                format!("Extract & recycle in Speranza for {goals}: {}.", best.summary)
            } else {
                format!("Extract & recycle in Speranza for {goals}.")
            }
        }
        TopsideAction::SalvageTopside => {
            if let Some(best) = target.paths.first() {
                format!("Salvage topside for {goals}: {}.", best.summary)
            } else {
                format!("Salvage topside for {goals}.")
            }
        }
        TopsideAction::Excluded => "Marked as excluded.".to_owned(),
        TopsideAction::SafeToSkip => "Not needed for active goals.".to_owned(),
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
struct StepKey {
    kind: StepKind,
    from_slug: String,
    to_slug: String,
    method: Option<String>,
    station: Option<String>,
}

fn step_signature(steps: &[LootPathStep]) -> Vec<StepKey> {
    steps
        .iter()
        .map(|s| StepKey {
            kind: s.kind,
            from_slug: s.from_slug.clone(),
            to_slug: s.to_slug.clone(),
            method: s.method.clone(),
            station: s.station.clone(),
        })
        .collect()
}

fn priority_rank(priority: &str) -> usize {
    match priority {
        "high" => 0,
        "normal" => 1,
        "low" => 2,
        _ => 1,
    }
}

fn higher_priority<'a>(a: &'a str, b: &'a str) -> &'a str {
    if priority_rank(a) <= priority_rank(b) { a } else { b }
}

fn action_sort_rank(action: TopsideAction) -> usize {
    match action {
        TopsideAction::KeepDirect => 0,
        TopsideAction::CraftIngredient => 1,
        TopsideAction::KeepForRecycle => 2,
        TopsideAction::SalvageTopside => 3,
        TopsideAction::Excluded => 4,
        TopsideAction::SafeToSkip => 5,
    }
}

fn push_unique(vec: &mut Vec<String>, value: &str) {
    if !vec.iter().any(|existing| existing == value) {
        vec.push(value.to_owned());
    }
}

pub fn build_map_highlight_item(item: &Item) -> MapHighlightItem {
    MapHighlightItem {
        item: ItemSummary::from(item),
        finding_data: item.finding_data.0.clone(),
        matched_zones: item.locations.0.clone(),
    }
}

pub fn compute_item_map_recommendations(graph: &CatalogGraph, item: &Item) -> Vec<ItemMapRecommendation> {
    if graph.maps.is_empty() {
        return Vec::new();
    }

    let mut recommendations = Vec::new();

    for map in &graph.maps {
        let map_callouts: Vec<MapCallout> = item
            .finding_data
            .0
            .map_callouts
            .iter()
            .filter(|c| c.map_slug == map.slug)
            .cloned()
            .collect();

        let pois = graph.pois_for_map(map.id);
        let mut matched_zones = Vec::new();
        let mut scored_pois: Vec<(i32, RecommendedPoi)> = Vec::new();
        let mut matched_callout_indices = HashSet::new();

        for poi in pois {
            let poi_matched_zones = intersect_zones(&poi.loot_zones.0, &item.locations.0);

            let mut explicit_note: Option<String> = None;
            for (idx, callout) in map_callouts.iter().enumerate() {
                if let Some(ref poi_name) = callout.poi_name
                    && callout_matches_poi(poi_name, poi)
                {
                    matched_callout_indices.insert(idx);
                    if explicit_note.is_none() {
                        explicit_note = Some(callout_display_note(callout));
                    }
                }
            }

            let is_explicit_callout = explicit_note.is_some();
            if poi_matched_zones.is_empty() && !is_explicit_callout {
                continue;
            }

            for zone in &poi_matched_zones {
                push_unique(&mut matched_zones, zone);
            }

            let tier_pts = loot_tier_weight(&poi.loot_tier);
            let poi_score = (tier_pts * poi_matched_zones.len() as i32) + if is_explicit_callout { 30 } else { 0 };

            scored_pois.push((
                poi_score,
                RecommendedPoi {
                    slug: poi.slug.clone(),
                    name: poi.name.clone(),
                    layer: poi.layer.clone(),
                    loot_tier: poi.loot_tier.clone(),
                    loot_zones: poi.loot_zones.0.clone(),
                    matched_zones: poi_matched_zones,
                    x_pct: poi.x_pct,
                    y_pct: poi.y_pct,
                    key_or_puzzle: poi.key_or_puzzle.clone(),
                    notes: poi.notes.clone(),
                    is_explicit_callout,
                    callout_note: explicit_note,
                },
            ));
        }

        let unattached_callouts = map_callouts.len().saturating_sub(matched_callout_indices.len());
        let map_score: i32 = scored_pois.iter().map(|(s, _)| *s).sum::<i32>() + (unattached_callouts as i32 * 20);

        if map_score <= 0 {
            continue;
        }

        scored_pois.sort_by(|(sa, a), (sb, b)| {
            b.is_explicit_callout
                .cmp(&a.is_explicit_callout)
                .then_with(|| sb.cmp(sa))
                .then_with(|| loot_tier_rank(&b.loot_tier).cmp(&loot_tier_rank(&a.loot_tier)))
                .then_with(|| a.name.cmp(&b.name))
        });

        matched_zones.sort();

        recommendations.push(ItemMapRecommendation {
            map_slug: map.slug.clone(),
            map_name: map.name.clone(),
            difficulty: map.difficulty,
            is_dynamic_loot: map.is_dynamic_loot,
            banner_url: map.banner_url.clone(),
            tactical_map_url: map.tactical_map_url.clone(),
            secondary_map_url: map.secondary_map_url.clone(),
            primary_layer_label: map.primary_layer_label.clone(),
            secondary_layer_label: map.secondary_layer_label.clone(),
            score: map_score,
            matched_zones,
            callouts: map_callouts,
            recommended_pois: scored_pois.into_iter().map(|(_, poi)| poi).collect(),
        });
    }

    recommendations.sort_by(|a, b| {
        b.score
            .cmp(&a.score)
            .then_with(|| (!b.callouts.is_empty()).cmp(&(!a.callouts.is_empty())))
            .then_with(|| b.recommended_pois.len().cmp(&a.recommended_pois.len()))
            .then_with(|| a.difficulty.cmp(&b.difficulty))
            .then_with(|| a.map_name.cmp(&b.map_name))
    });

    recommendations
}

struct TargetMapRollup {
    best_tier_pts: i32,
    matching_poi_count: usize,
    has_explicit_callout: bool,
}

pub fn compute_raid_map_recommendations(
    graph: &CatalogGraph,
    topside_targets: &[TopsideTarget],
) -> Vec<RaidMapRecommendation> {
    if graph.maps.is_empty() || topside_targets.is_empty() {
        return Vec::new();
    }

    let mut recommendations = Vec::new();

    for map in &graph.maps {
        let pois = graph.pois_for_map(map.id);
        let mut target_rollups: HashMap<i64, TargetMapRollup> = HashMap::new();
        let mut zone_hits: HashMap<String, usize> = HashMap::new();
        let mut explicit_callout_targets: HashSet<i64> = HashSet::new();
        let mut scored_pois: Vec<(i32, RaidPoiHit)> = Vec::new();

        // Capture map-level explicit callouts even when no specific POI name is attached.
        for target in topside_targets {
            let Some(item) = graph.item_by_id(target.item.id) else {
                continue;
            };
            if item.finding_data.0.map_callouts.iter().any(|c| c.map_slug == map.slug) {
                explicit_callout_targets.insert(target.item.id);
                let rollup = target_rollups.entry(target.item.id).or_insert(TargetMapRollup {
                    best_tier_pts: 6,
                    matching_poi_count: 0,
                    has_explicit_callout: true,
                });
                rollup.has_explicit_callout = true;
            }
        }

        for poi in pois {
            let tier_pts = loot_tier_weight(&poi.loot_tier);
            let mut matched_items: Vec<PoiMatchedItem> = Vec::new();
            let mut poi_hit_score = 0_i32;

            for target in topside_targets {
                let poi_matched_zones = intersect_zones(&poi.loot_zones.0, &target.item.locations);
                let callout_note = graph.item_by_id(target.item.id).and_then(|item| {
                    item.finding_data
                        .0
                        .map_callouts
                        .iter()
                        .find(|c| {
                            c.map_slug == map.slug
                                && c.poi_name
                                    .as_deref()
                                    .is_some_and(|poi_name| callout_matches_poi(poi_name, poi))
                        })
                        .map(callout_display_note)
                });

                if poi_matched_zones.is_empty() && callout_note.is_none() {
                    continue;
                }

                for zone in &poi_matched_zones {
                    *zone_hits.entry(zone.clone()).or_insert(0) += 1;
                }

                let target_weight = if target.is_direct_need {
                    3
                } else if target.is_craft_ingredient {
                    2
                } else {
                    1
                };
                poi_hit_score += (target_weight * tier_pts) + if callout_note.is_some() { 25 } else { 0 };

                let rollup = target_rollups.entry(target.item.id).or_insert(TargetMapRollup {
                    best_tier_pts: tier_pts,
                    matching_poi_count: 0,
                    has_explicit_callout: false,
                });
                rollup.best_tier_pts = rollup.best_tier_pts.max(tier_pts);
                rollup.matching_poi_count += 1;
                if callout_note.is_some() {
                    rollup.has_explicit_callout = true;
                    explicit_callout_targets.insert(target.item.id);
                }

                matched_items.push(PoiMatchedItem {
                    item: target.item.clone(),
                    best_action: target.best_action,
                    direct_remaining_qty: target.direct_remaining_qty,
                    matched_zones: poi_matched_zones,
                    callout_note,
                });
            }

            if matched_items.is_empty() {
                continue;
            }

            sort_poi_matched_items(&mut matched_items);

            scored_pois.push((
                poi_hit_score,
                RaidPoiHit {
                    slug: poi.slug.clone(),
                    name: poi.name.clone(),
                    layer: poi.layer.clone(),
                    loot_tier: poi.loot_tier.clone(),
                    loot_zones: poi.loot_zones.0.clone(),
                    x_pct: poi.x_pct,
                    y_pct: poi.y_pct,
                    key_or_puzzle: poi.key_or_puzzle.clone(),
                    notes: poi.notes.clone(),
                    matched_item_count: matched_items.len(),
                    matched_items,
                },
            ));
        }

        if target_rollups.is_empty() {
            continue;
        }

        let mut map_score = 0_i32;
        let mut direct_need_count = 0_usize;
        let mut scored_targets: Vec<(i32, &TopsideTarget)> = Vec::new();

        for target in topside_targets {
            let Some(rollup) = target_rollups.get(&target.item.id) else {
                continue;
            };
            if target.is_direct_need {
                direct_need_count += 1;
            }
            let target_weight = if target.is_direct_need {
                3
            } else if target.is_craft_ingredient {
                2
            } else {
                1
            };
            let prio_bonus = if target.highest_priority == "high" { 2 } else { 1 };
            let callout_pts = if rollup.has_explicit_callout { 30 } else { 0 };
            let density_pts = (rollup.matching_poi_count.min(4) as i32 - 1).max(0) * 2;
            let item_pts = (target_weight * (rollup.best_tier_pts + density_pts)) + prio_bonus + callout_pts;

            map_score += item_pts;
            scored_targets.push((item_pts, target));
        }

        scored_pois.sort_by(|(sa, a), (sb, b)| {
            sb.cmp(sa)
                .then_with(|| loot_tier_rank(&b.loot_tier).cmp(&loot_tier_rank(&a.loot_tier)))
                .then_with(|| b.matched_items.len().cmp(&a.matched_items.len()))
                .then_with(|| a.name.cmp(&b.name))
        });

        scored_targets.sort_by(|(sa, a), (sb, b)| {
            sb.cmp(sa)
                .then_with(|| action_sort_rank(a.best_action).cmp(&action_sort_rank(b.best_action)))
                .then_with(|| a.item.name.cmp(&b.item.name))
        });

        let top_items: Vec<ItemSummary> = scored_targets
            .into_iter()
            .take(8)
            .map(|(_, target)| target.item.clone())
            .collect();

        let mut zone_vec: Vec<(String, usize)> = zone_hits.into_iter().collect();
        zone_vec.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
        let top_zones: Vec<String> = zone_vec.into_iter().take(5).map(|(z, _)| z).collect();

        recommendations.push(RaidMapRecommendation {
            map_slug: map.slug.clone(),
            map_name: map.name.clone(),
            difficulty: map.difficulty,
            raid_minutes: map.raid_minutes,
            is_dynamic_loot: map.is_dynamic_loot,
            banner_url: map.banner_url.clone(),
            tactical_map_url: map.tactical_map_url.clone(),
            score: map_score,
            matched_target_count: target_rollups.len(),
            direct_need_count,
            explicit_callout_count: explicit_callout_targets.len(),
            top_zones,
            top_pois: scored_pois.into_iter().map(|(_, p)| p).collect(),
            top_items,
        });
    }

    recommendations.sort_by(|a, b| {
        b.score
            .cmp(&a.score)
            .then_with(|| b.direct_need_count.cmp(&a.direct_need_count))
            .then_with(|| b.explicit_callout_count.cmp(&a.explicit_callout_count))
            .then_with(|| b.matched_target_count.cmp(&a.matched_target_count))
            .then_with(|| a.difficulty.cmp(&b.difficulty))
            .then_with(|| a.map_name.cmp(&b.map_name))
    });

    recommendations
}

pub fn build_maps_page_data(
    graph: &CatalogGraph,
    plan: &LootPlan,
    highlight_item: Option<&Item>,
) -> Vec<InteractiveMapData> {
    let raid_rec_by_slug: HashMap<&str, &RaidMapRecommendation> = plan
        .map_recommendations
        .iter()
        .map(|rec| (rec.map_slug.as_str(), rec))
        .collect();

    let highlight_scores: HashMap<String, i32> = highlight_item
        .map(|item| {
            compute_item_map_recommendations(graph, item)
                .into_iter()
                .map(|rec| (rec.map_slug, rec.score))
                .collect()
        })
        .unwrap_or_default();

    let mut maps_with_rank: Vec<(usize, i32, InteractiveMapData)> = Vec::with_capacity(graph.maps.len());

    for (orig_idx, map) in graph.maps.iter().enumerate() {
        let raid_rec = raid_rec_by_slug.get(map.slug.as_str()).copied();
        let pois_by_slug: HashMap<&str, &RaidPoiHit> = raid_rec
            .map(|rec| rec.top_pois.iter().map(|p| (p.slug.as_str(), p)).collect())
            .unwrap_or_default();

        let pois: Vec<InteractivePoiView> = graph
            .pois_for_map(map.id)
            .into_iter()
            .map(|poi| {
                let matched_items = pois_by_slug
                    .get(poi.slug.as_str())
                    .map(|hit| hit.matched_items.clone())
                    .unwrap_or_default();

                let (highlight_match, highlight_callout) = match highlight_item {
                    Some(item) => {
                        let zone_hit = !intersect_zones(&poi.loot_zones.0, &item.locations.0).is_empty();
                        let callout_note = item
                            .finding_data
                            .0
                            .map_callouts
                            .iter()
                            .find(|c| {
                                c.map_slug == map.slug
                                    && c.poi_name
                                        .as_deref()
                                        .is_some_and(|poi_name| callout_matches_poi(poi_name, poi))
                            })
                            .map(callout_display_note);
                        (zone_hit || callout_note.is_some(), callout_note)
                    }
                    None => (false, None),
                };

                InteractivePoiView {
                    slug: poi.slug.clone(),
                    name: poi.name.clone(),
                    layer: poi.layer.clone(),
                    loot_tier: poi.loot_tier.clone(),
                    loot_zones: poi.loot_zones.0.clone(),
                    x_pct: poi.x_pct,
                    y_pct: poi.y_pct,
                    key_or_puzzle: poi.key_or_puzzle.clone(),
                    notes: poi.notes.clone(),
                    matched_items,
                    highlight_match,
                    highlight_callout,
                }
            })
            .collect();

        let (score, matched_target_count, direct_need_count, top_zones) = match raid_rec {
            Some(rec) => (
                rec.score,
                rec.matched_target_count,
                rec.direct_need_count,
                rec.top_zones.clone(),
            ),
            None => (0, 0, 0, Vec::new()),
        };

        let sort_score = if highlight_item.is_some() {
            *highlight_scores.get(&map.slug).unwrap_or(&0)
        } else {
            score
        };

        maps_with_rank.push((
            orig_idx,
            sort_score,
            InteractiveMapData {
                slug: map.slug.clone(),
                name: map.name.clone(),
                wiki_page: map.wiki_page.clone(),
                difficulty: map.difficulty,
                unlock_rounds: map.unlock_rounds,
                raid_minutes: map.raid_minutes,
                is_dynamic_loot: map.is_dynamic_loot,
                banner_url: map.banner_url.clone(),
                tactical_map_url: map.tactical_map_url.clone(),
                secondary_map_url: map.secondary_map_url.clone(),
                primary_layer_label: map.primary_layer_label.clone(),
                secondary_layer_label: map.secondary_layer_label.clone(),
                description: map.description.clone(),
                conditions: map.conditions.0.clone(),
                score,
                matched_target_count,
                direct_need_count,
                top_zones,
                pois,
            },
        ));
    }

    maps_with_rank
        .sort_by(|(idx_a, score_a, _), (idx_b, score_b, _)| score_b.cmp(score_a).then_with(|| idx_a.cmp(idx_b)));

    maps_with_rank.into_iter().map(|(_, _, map)| map).collect()
}

fn intersect_zones(poi_zones: &[String], item_zones: &[String]) -> Vec<String> {
    let mut matched = Vec::new();
    for pz in poi_zones {
        if item_zones.iter().any(|iz| iz.eq_ignore_ascii_case(pz)) {
            push_unique(&mut matched, pz);
        }
    }
    matched
}

fn callout_matches_poi(callout_poi_name: &str, poi: &MapPoi) -> bool {
    let callout_slug = slugify(callout_poi_name);
    if callout_slug.is_empty() {
        return false;
    }
    let poi_slug = slugify(&poi.name);
    if callout_slug == poi_slug || callout_slug == poi.slug {
        return true;
    }
    if callout_slug.len() >= 4 && (poi_slug.contains(&callout_slug) || callout_slug.contains(&poi_slug)) {
        return true;
    }
    if callout_poi_name.trim().len() >= 5
        && let Some(ref notes) = poi.notes
        && notes
            .to_ascii_lowercase()
            .contains(&callout_poi_name.trim().to_ascii_lowercase())
    {
        return true;
    }
    false
}

fn callout_display_note(callout: &MapCallout) -> String {
    let trimmed = callout.note.trim();
    if !trimmed.is_empty() {
        trimmed.to_owned()
    } else if let Some(ref poi_name) = callout.poi_name {
        format!("Explicit wiki callout at {poi_name}.")
    } else {
        "Explicit wiki map callout.".to_owned()
    }
}

fn loot_tier_weight(tier: &str) -> i32 {
    match tier.trim().to_ascii_lowercase().as_str() {
        "high" => 12,
        "medium" => 7,
        "dynamic" => 6,
        _ => 3,
    }
}

fn loot_tier_rank(tier: &str) -> u8 {
    match tier.trim().to_ascii_lowercase().as_str() {
        "high" => 4,
        "medium" => 3,
        "dynamic" => 2,
        _ => 1,
    }
}

fn sort_poi_matched_items(items: &mut [PoiMatchedItem]) {
    items.sort_by(|a, b| {
        b.callout_note
            .is_some()
            .cmp(&a.callout_note.is_some())
            .then_with(|| action_sort_rank(a.best_action).cmp(&action_sort_rank(b.best_action)))
            .then_with(|| b.direct_remaining_qty.cmp(&a.direct_remaining_qty))
            .then_with(|| a.item.name.cmp(&b.item.name))
    });
}
