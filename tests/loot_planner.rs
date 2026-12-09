use app::models::{
    CraftingRecipe, ExcludedItem, InventoryItem, Item, ItemQuantity, METHOD_RECYCLING, METHOD_SALVAGING, NeedGoal,
    SalvageOutput, SquadSettings, WorkshopUpgrade,
};
use app::services::catalog::{
    CatalogGraph, TrackerSnapshot, load_catalog_graph, load_tracker_snapshot, sync_embedded_catalog, zone_icons,
};
use app::services::loot_planner::{
    StepKind, TopsideAction, build_item_explorer, build_maps_page_data, compute_loot_plan, evaluate_topside_items,
};
use laravel::db::Json;
use laravel::model::{create, update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn migration_seeds_full_catalog_and_sync_is_idempotent(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    assert_eq!(graph.items.len(), 693);
    assert_eq!(graph.recipes.len(), 294);
    assert_eq!(graph.salvage_outputs.len(), 1049);
    assert_eq!(graph.upgrades.len(), 27);
    assert_eq!(graph.maps.len(), 7);
    assert!(
        graph.map_pois.len() >= 70,
        "expected >= 70 map POIs across 7 maps, got {}",
        graph.map_pois.len()
    );
    assert_eq!(zone_icons().len(), 13);

    let settings = SquadSettings::query().first().await?;
    assert!(settings.is_some());

    let ferro_iv = graph
        .item_by_slug("ferro-iv")
        .expect("ferro-iv must exist in seeded catalog");
    assert!(ferro_iv.is_weapon);
    assert_eq!(ferro_iv.base_weapon.as_deref(), Some("Ferro"));
    assert_eq!(ferro_iv.tier, Some(4));
    assert!(!ferro_iv.image_url.is_empty());

    let dam = graph
        .map_by_slug("dam-battlegrounds")
        .expect("dam-battlegrounds map must exist");
    assert!(!dam.tactical_map_url.is_empty());
    assert!(!dam.banner_url.is_empty());
    let dam_pois = graph.pois_for_map(dam.id);
    assert!(
        dam_pois.iter().any(|p| p.name == "Hydroponic Dome Complex"),
        "Dam Battlegrounds should include Hydroponic Dome Complex POI"
    );

    let pendola = graph.map_by_slug("pendola-pass").expect("pendola-pass map must exist");
    assert!(pendola.is_dynamic_loot);

    for multi_layer_slug in ["spaceport", "the-blue-gate", "stella-montis"] {
        let map = graph
            .map_by_slug(multi_layer_slug)
            .unwrap_or_else(|| panic!("{multi_layer_slug} must exist"));
        assert!(
            map.secondary_map_url.is_some(),
            "{multi_layer_slug} should have a secondary layer map URL"
        );
    }

    let gunsmith_2 = graph
        .find_upgrade_by_station_level("Gunsmith", 2)
        .expect("Gunsmith Lv 2 must exist");
    let before_ferro_id = ferro_iv.id;
    let before_upgrade_id = gunsmith_2.id;
    let before_dam_id = dam.id;
    let before_poi_count = graph.map_pois.len();

    // Re-running sync must be idempotent and preserve existing item/upgrade/map IDs.
    let stats = sync_embedded_catalog().await?;
    assert_eq!(stats.items, 693);
    assert_eq!(stats.crafting_recipes, 294);
    assert_eq!(stats.salvage_outputs, 1049);
    assert_eq!(stats.workshop_upgrades, 27);
    assert_eq!(stats.maps, 7);
    assert_eq!(stats.map_pois, before_poi_count);

    let reloaded = load_catalog_graph().await?;
    assert_eq!(reloaded.items.len(), 693);
    assert_eq!(reloaded.recipes.len(), 294);
    assert_eq!(reloaded.salvage_outputs.len(), 1049);
    assert_eq!(reloaded.upgrades.len(), 27);
    assert_eq!(reloaded.maps.len(), 7);
    assert_eq!(reloaded.map_pois.len(), before_poi_count);
    assert_eq!(reloaded.item_by_slug("ferro-iv").unwrap().id, before_ferro_id);
    assert_eq!(
        reloaded.find_upgrade_by_station_level("Gunsmith", 2).unwrap().id,
        before_upgrade_id
    );
    assert_eq!(reloaded.map_by_slug("dam-battlegrounds").unwrap().id, before_dam_id);

    Ok(())
}

#[laravel::test]
async fn direct_needs_subtract_inventory_and_respect_owner_filter(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    let rusted_tools = graph.item_by_slug("rusted-tools").unwrap();
    let metal_parts = graph.item_by_slug("metal-parts").unwrap();

    create!(NeedGoal {
        goal_type: "item",
        item_id: Some(rusted_tools.id),
        quantity: 5,
        category: "upgrade",
        priority: "high",
        owner: "raider_1",
    })
    .await?;

    create!(NeedGoal {
        goal_type: "item",
        item_id: Some(metal_parts.id),
        quantity: 20,
        category: "play",
        priority: "normal",
        owner: "raider_2",
    })
    .await?;

    create!(InventoryItem {
        item_id: rusted_tools.id,
        owner: "raider_1",
        quantity: 2,
    })
    .await?;

    create!(InventoryItem {
        item_id: rusted_tools.id,
        owner: "shared",
        quantity: 1,
    })
    .await?;

    let tracker = load_tracker_snapshot().await?;

    // Unfiltered plan combines all owners: 5 needed - (2 + 1) have = 2 remaining.
    let full_plan = compute_loot_plan(&graph, &tracker, None);
    let rusted_need = full_plan
        .direct_needs
        .iter()
        .find(|n| n.item.slug == "rusted-tools")
        .expect("rusted-tools should be in direct_needs");
    assert_eq!(rusted_need.required_qty, 5);
    assert_eq!(rusted_need.have_qty, 3);
    assert_eq!(rusted_need.remaining_qty, 2);

    // Owner-filtered plan for raider_1 sees only raider_1's goal & inventory: 5 - 2 = 3 remaining.
    let r1_plan = compute_loot_plan(&graph, &tracker, Some("raider_1"));
    assert_eq!(r1_plan.active_goals.len(), 1);
    let r1_need = r1_plan
        .direct_needs
        .iter()
        .find(|n| n.item.slug == "rusted-tools")
        .unwrap();
    assert_eq!(r1_need.have_qty, 2);
    assert_eq!(r1_need.remaining_qty, 3);
    assert!(!r1_plan.direct_needs.iter().any(|n| n.item.slug == "metal-parts"));

    Ok(())
}

#[laravel::test]
async fn multi_level_crafting_expands_weapon_tier_and_component_chains(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    let ferro_iv = graph.item_by_slug("ferro-iv").unwrap();

    create!(NeedGoal {
        goal_type: "item",
        item_id: Some(ferro_iv.id),
        quantity: 1,
        category: "arms",
        priority: "high",
        owner: "shared",
    })
    .await?;

    let tracker = load_tracker_snapshot().await?;
    let plan = compute_loot_plan(&graph, &tracker, None);

    let find_target = |slug: &str| {
        plan.topside_targets
            .iter()
            .find(|t| t.item.slug == slug)
            .unwrap_or_else(|| panic!("expected {slug} in topside_targets"))
    };

    // Direct target
    let ferro_iv_target = find_target("ferro-iv");
    assert_eq!(ferro_iv_target.best_action, TopsideAction::KeepDirect);

    // Level 1 -> Level 4 recursive craft ingredients: Ferro III, Ferro II, Ferro I, Mechanical Components, Metal Parts, Rubber Parts
    for slug in [
        "ferro-iii",
        "ferro-ii",
        "ferro-i",
        "mechanical-components",
        "simple-gun-parts",
        "metal-parts",
        "rubber-parts",
    ] {
        let target = find_target(slug);
        assert!(target.is_craft_ingredient, "{slug} should be craft ingredient");
        assert_eq!(target.best_action, TopsideAction::CraftIngredient);
        assert!(
            target.paths.iter().any(|p| p.target_slug == "ferro-iv" && p.uses_craft),
            "{slug} should have a craft path to ferro-iv"
        );
    }

    // Verify Ferro I -> Ferro II -> Ferro III -> Ferro IV is a 3-hop craft chain.
    let ferro_i_target = find_target("ferro-i");
    assert!(
        ferro_i_target
            .paths
            .iter()
            .any(|p| p.hop_count == 3 && p.steps.iter().all(|s| s.kind == StepKind::Craft)),
        "expected 3-hop craft chain from ferro-i to ferro-iv, got: {:?}",
        ferro_i_target.paths
    );

    Ok(())
}

#[laravel::test]
async fn salvage_and_combined_salvage_to_craft_chains_work_for_workshop_upgrades(
    _app: Application,
) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    let gunsmith_2 = graph
        .find_upgrade_by_station_level("Gunsmith", 2)
        .expect("Gunsmith Lv 2 must exist");

    create!(NeedGoal {
        goal_type: "upgrade",
        workshop_upgrade_id: Some(gunsmith_2.id),
        quantity: 1,
        category: "upgrade",
        priority: "high",
        owner: "shared",
    })
    .await?;

    let tracker = load_tracker_snapshot().await?;
    let plan = compute_loot_plan(&graph, &tracker, None);

    assert_eq!(plan.active_goals.len(), 1);
    assert_eq!(plan.active_goals[0].label, "Gunsmith Lv 2");

    // Direct requirements of Gunsmith Lv 2: mechanical-components, rusted-tools, wasp-driver
    for slug in ["mechanical-components", "rusted-tools", "wasp-driver"] {
        let target = plan
            .topside_targets
            .iter()
            .find(|t| t.item.slug == slug)
            .unwrap_or_else(|| panic!("expected direct requirement {slug}"));
        assert_eq!(target.best_action, TopsideAction::KeepDirect);
    }

    // Combined salvage/recycle -> craft chain:
    // ARC Performance Steel -> [Recycle/Salvage] -> Metal Parts -> [Craft Refiner 1] -> Mechanical Components (Gunsmith Lv 2)
    let steel = plan
        .topside_targets
        .iter()
        .find(|t| t.item.slug == "arc-performance-steel")
        .expect("arc-performance-steel should be discovered via salvage -> craft chain");
    assert!(steel.is_salvage_source);
    assert_eq!(steel.best_action, TopsideAction::KeepForRecycle);
    assert!(
        steel
            .paths
            .iter()
            .any(|p| p.target_slug == "mechanical-components" && p.uses_speranza_recycle && p.uses_craft),
        "expected combined recycle -> craft path for arc-performance-steel, got: {:?}",
        steel.paths
    );

    // Disable Speranza recycling and verify action switches to SalvageTopside.
    let mut settings = tracker.settings.clone();
    update!(settings {
        allow_speranza_recycling: false
    })
    .await?;
    let salvage_only_tracker = load_tracker_snapshot().await?;
    let salvage_only_plan = compute_loot_plan(&graph, &salvage_only_tracker, None);
    let steel_salvage = salvage_only_plan
        .topside_targets
        .iter()
        .find(|t| t.item.slug == "arc-performance-steel")
        .expect("arc-performance-steel should still be found via topside salvage");
    assert_eq!(steel_salvage.best_action, TopsideAction::SalvageTopside);
    assert!(
        steel_salvage
            .paths
            .iter()
            .all(|p| !p.uses_speranza_recycle && p.uses_salvage_topside)
    );

    Ok(())
}

#[laravel::test]
async fn stash_actions_detect_ready_crafts_and_surplus_recycles(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    let mech = graph.item_by_slug("mechanical-components").unwrap();
    let metal = graph.item_by_slug("metal-parts").unwrap();
    let rubber = graph.item_by_slug("rubber-parts").unwrap();
    let steel = graph.item_by_slug("arc-performance-steel").unwrap();

    create!(NeedGoal {
        goal_type: "item",
        item_id: Some(mech.id),
        quantity: 3,
        category: "upgrade",
        priority: "high",
        owner: "shared",
    })
    .await?;

    // Enough ingredients in stash to craft 2x Mechanical Components (7 Metal + 3 Rubber each).
    create!(InventoryItem {
        item_id: metal.id,
        owner: "shared",
        quantity: 14,
    })
    .await?;
    create!(InventoryItem {
        item_id: rubber.id,
        owner: "shared",
        quantity: 6,
    })
    .await?;
    // Surplus recyclable item in stash that yields Metal Parts.
    create!(InventoryItem {
        item_id: steel.id,
        owner: "shared",
        quantity: 2,
    })
    .await?;

    let tracker = load_tracker_snapshot().await?;
    let plan = compute_loot_plan(&graph, &tracker, None);

    let craft_action = plan
        .stash_actions
        .iter()
        .find(|a| a.action_kind == "craft_now" && a.item.slug == "mechanical-components")
        .expect("expected craft_now stash action for mechanical-components");
    assert_eq!(craft_action.available_surplus_qty, 2);

    let recycle_action = plan
        .stash_actions
        .iter()
        .find(|a| a.action_kind == "recycle_in_speranza" && a.item.slug == "arc-performance-steel")
        .expect("expected recycle_in_speranza stash action for arc-performance-steel");
    assert_eq!(recycle_action.available_surplus_qty, 2);

    Ok(())
}

#[laravel::test]
async fn excluded_items_and_topside_evaluator_behave_accurately(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    let gunsmith_2 = graph.find_upgrade_by_station_level("Gunsmith", 2).unwrap();
    let steel = graph.item_by_slug("arc-performance-steel").unwrap();
    let rusted_tools = graph.item_by_slug("rusted-tools").unwrap();

    create!(NeedGoal {
        goal_type: "upgrade",
        workshop_upgrade_id: Some(gunsmith_2.id),
        quantity: 1,
        category: "upgrade",
        priority: "high",
        owner: "shared",
    })
    .await?;

    // Exclude ARC Performance Steel so it must never be recommended.
    create!(ExcludedItem {
        item_id: steel.id,
        reason: Some("Too heavy to carry".to_owned()),
    })
    .await?;

    let tracker = load_tracker_snapshot().await?;
    let plan = compute_loot_plan(&graph, &tracker, None);

    assert!(
        !plan
            .topside_targets
            .iter()
            .any(|t| t.item.slug == "arc-performance-steel"),
        "excluded item must not appear in topside_targets"
    );

    // Find an item that is completely unrelated to Gunsmith Lv 2 (e.g. a Key or Quest Item with no salvage outputs).
    let unrelated = graph
        .items
        .iter()
        .find(|item| {
            item.item_type == "Key" && !plan.topside_targets.iter().any(|t| t.item.id == item.id) && item.id != steel.id
        })
        .expect("catalog must have an unrelated Key item");

    let verdicts = evaluate_topside_items(
        &graph,
        &tracker,
        &[
            "rusted tools".to_owned(),
            "metal parts".to_owned(),
            "ARC Performance Steel".to_owned(),
            "arc alloy".to_owned(),
            unrelated.name.clone(),
            "nonexistent-widget-xyz".to_owned(),
        ],
    );

    assert_eq!(verdicts.len(), 6);
    assert_eq!(verdicts[0].verdict, TopsideAction::KeepDirect);
    assert_eq!(verdicts[0].item.as_ref().unwrap().id, rusted_tools.id);

    assert_eq!(verdicts[1].verdict, TopsideAction::CraftIngredient);

    assert_eq!(verdicts[2].verdict, TopsideAction::Excluded);
    assert_eq!(verdicts[2].excluded_reason.as_deref(), Some("Too heavy to carry"));

    assert_eq!(verdicts[3].verdict, TopsideAction::KeepForRecycle);
    assert!(verdicts[3].recycle_vs_salvage_note.is_some());

    assert_eq!(verdicts[4].verdict, TopsideAction::SafeToSkip);
    assert!(verdicts[4].matched);

    assert_eq!(verdicts[5].verdict, TopsideAction::SafeToSkip);
    assert!(!verdicts[5].matched);

    // Item Explorer check for Mechanical Components
    let explorer = build_item_explorer(&graph, &tracker, "mechanical-components")
        .expect("explorer data for mechanical-components");
    assert!(!explorer.craft_tree.recipes.is_empty());
    assert!(!explorer.salvage_sources.is_empty());
    assert!(!explorer.used_in_upgrades.is_empty());
    assert_eq!(explorer.verdict, TopsideAction::KeepDirect);

    Ok(())
}

#[laravel::test]
async fn solver_is_cycle_safe_on_cyclic_craft_and_salvage_graphs(_app: Application) -> laravel::Result<()> {
    let alpha = create!(Item {
        slug: "cycle-test-alpha",
        name: "Cycle Test Alpha",
    })
    .await?;
    let beta = create!(Item {
        slug: "cycle-test-beta",
        name: "Cycle Test Beta",
    })
    .await?;
    let gamma = create!(Item {
        slug: "cycle-test-gamma",
        name: "Cycle Test Gamma",
    })
    .await?;

    // Cyclic craft: Alpha <-> Beta
    let beta_ing = Json(vec![ItemQuantity {
        item_slug: alpha.slug.clone(),
        qty: 1,
    }]);
    let alpha_ing = Json(vec![ItemQuantity {
        item_slug: beta.slug.clone(),
        qty: 1,
    }]);

    let recipe_a = create!(CraftingRecipe {
        result_item_id: alpha.id,
        result_qty: 1,
        station: Some("Refiner 1".to_owned()),
        ingredients: alpha_ing,
    })
    .await?;
    let recipe_b = create!(CraftingRecipe {
        result_item_id: beta.id,
        result_qty: 1,
        station: Some("Refiner 1".to_owned()),
        ingredients: beta_ing,
    })
    .await?;

    // Cyclic salvage: Alpha -> Beta -> Gamma -> Alpha
    let s1 = create!(SalvageOutput {
        input_item_id: alpha.id,
        output_item_id: beta.id,
        output_qty: 1,
        method: METHOD_RECYCLING,
    })
    .await?;
    let s2 = create!(SalvageOutput {
        input_item_id: beta.id,
        output_item_id: gamma.id,
        output_qty: 1,
        method: METHOD_RECYCLING,
    })
    .await?;
    let s3 = create!(SalvageOutput {
        input_item_id: gamma.id,
        output_item_id: alpha.id,
        output_qty: 1,
        method: METHOD_SALVAGING,
    })
    .await?;

    let goal = create!(NeedGoal {
        goal_type: "item",
        item_id: Some(alpha.id),
        quantity: 1,
        category: "play",
        priority: "high",
        owner: "shared",
    })
    .await?;

    let mut settings = SquadSettings::query().first().await?.unwrap();
    update!(settings { max_craft_depth: 8 }).await?;

    let graph = CatalogGraph::from_parts(
        vec![alpha.clone(), beta.clone(), gamma.clone()],
        vec![recipe_a, recipe_b],
        vec![s1, s2, s3],
        Vec::<WorkshopUpgrade>::new(),
    );
    let tracker = TrackerSnapshot {
        settings,
        inventory: vec![],
        goals: vec![goal],
        excluded: vec![],
    };

    let plan = compute_loot_plan(&graph, &tracker, None);
    assert_eq!(plan.active_goals.len(), 1);
    assert!(plan.topside_targets.iter().any(|t| t.item.slug == alpha.slug));
    assert!(plan.topside_targets.iter().any(|t| t.item.slug == beta.slug));
    assert!(plan.topside_targets.iter().any(|t| t.item.slug == gamma.slug));

    // No path should ever start at alpha and target alpha (self-loop).
    let alpha_target = plan.topside_targets.iter().find(|t| t.item.slug == alpha.slug).unwrap();
    assert!(alpha_target.paths.iter().all(|p| p.target_slug != alpha.slug));

    let explorer = build_item_explorer(&graph, &tracker, &alpha.slug).unwrap();
    assert!(!explorer.craft_tree.recipes.is_empty());

    Ok(())
}

#[laravel::test]
async fn maps_finding_data_and_map_recommendations_work_for_items_and_goals(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;

    // Verify rich finding_data synced from wiki catalog
    let with_sources = graph
        .items
        .iter()
        .filter(|i| !i.finding_data.0.source_methods.is_empty())
        .count();
    assert!(
        with_sources >= 400,
        "expected >= 400 items with finding_data.source_methods, got {with_sources}"
    );

    let with_arc = graph
        .items
        .iter()
        .filter(|i| !i.finding_data.0.arc_sources.is_empty())
        .count();
    assert!(
        with_arc >= 50,
        "expected >= 50 items with ARC enemy sources, got {with_arc}"
    );

    let with_traders = graph
        .items
        .iter()
        .filter(|i| !i.finding_data.0.trader_offers.is_empty())
        .count();
    assert!(
        with_traders >= 50,
        "expected >= 50 items with trader offers, got {with_traders}"
    );

    // Track Gunsmith Lv 2 upgrade and check squad + item map recommendations
    let gunsmith_2 = graph
        .find_upgrade_by_station_level("Gunsmith", 2)
        .expect("Gunsmith Lv 2 must exist");
    create!(NeedGoal {
        goal_type: "upgrade",
        workshop_upgrade_id: Some(gunsmith_2.id),
        quantity: 1,
        category: "upgrade",
        priority: "high",
        owner: "shared",
    })
    .await?;

    let tracker = load_tracker_snapshot().await?;
    let plan = compute_loot_plan(&graph, &tracker, None);
    assert!(
        !plan.map_recommendations.is_empty(),
        "active Gunsmith Lv 2 goal should produce ranked raid map recommendations"
    );
    let top_map = &plan.map_recommendations[0];
    assert!(top_map.score > 0);
    assert!(top_map.matched_target_count > 0);
    assert!(top_map.direct_need_count > 0);
    assert!(!top_map.top_pois.is_empty());
    assert!(!top_map.top_items.is_empty());

    // Verify single-item explorer includes finding_data and ranked map_recommendations
    let rusted_tools_explorer =
        build_item_explorer(&graph, &tracker, "rusted-tools").expect("explorer for rusted-tools");
    assert!(!rusted_tools_explorer.map_recommendations.is_empty());
    for rec in &rusted_tools_explorer.map_recommendations {
        assert!(rec.score > 0);
        for poi in &rec.recommended_pois {
            assert!((0.0..=100.0).contains(&poi.x_pct));
            assert!((0.0..=100.0).contains(&poi.y_pct));
        }
    }

    // Verify interactive maps page data always returns all 7 maps with highlight overlay
    let rusted_tools = graph.item_by_slug("rusted-tools").unwrap();
    let maps_page = build_maps_page_data(&graph, &plan, Some(rusted_tools));
    assert_eq!(maps_page.len(), 7);
    assert!(
        maps_page
            .iter()
            .any(|m| m.pois.iter().any(|p| p.highlight_match && !p.matched_items.is_empty())),
        "expected at least one POI to match highlighted rusted-tools and active plan targets"
    );

    Ok(())
}
