use std::collections::HashSet;

use app::models::{InventoryItem, NeedGoal, SquadSettings};
use app::services::catalog::{CatalogGraph, load_catalog_graph, load_tracker_snapshot};
use app::services::loot_planner::{StepKind, compute_loot_plan};
use app::services::recipe_tree::{BomMode, build_recipe_trees, combined_shopping_list};
use laravel::model::create;
use laravel::testing::prelude::*;

async fn track_item(graph: &CatalogGraph, slug: &str, priority: &str) -> laravel::Result<()> {
    let item = graph.item_by_slug(slug).expect("catalog item");
    create!(NeedGoal {
        goal_type: "item",
        item_id: Some(item.id),
        quantity: 1,
        category: "arms",
        priority: priority,
        owner: "shared",
    })
    .await?;
    Ok(())
}

#[laravel::test]
async fn loot_paths_never_break_down_items_the_plan_still_needs(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    track_item(&graph, "anvil-ii", "high").await?;
    track_item(&graph, "bettina-i", "normal").await?;
    track_item(&graph, "heavy-shield", "normal").await?;

    let plan = compute_loot_plan(&graph, &load_tracker_snapshot().await?, None);
    let needed: HashSet<&str> = plan
        .topside_targets
        .iter()
        .filter(|t| t.is_direct_need || t.is_craft_ingredient)
        .map(|t| t.item.slug.as_str())
        .collect();
    assert!(needed.contains("anvil-ii") && needed.contains("mechanical-components"));

    for target in &plan.topside_targets {
        for path in &target.paths {
            for step in path.steps.iter().filter(|s| s.kind != StepKind::Craft) {
                assert!(
                    !needed.contains(step.from_slug.as_str()),
                    "{} path breaks down needed item {}: {}",
                    target.item.slug,
                    step.from_slug,
                    path.summary
                );
            }
        }
    }
    Ok(())
}

#[laravel::test]
async fn recipe_tree_nets_stash_and_resolves_to_topside_loot(_app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    track_item(&graph, "anvil-ii", "high").await?;
    track_item(&graph, "bettina-i", "normal").await?;
    let metal_parts = graph.item_by_slug("metal-parts").unwrap();
    create!(InventoryItem {
        item_id: metal_parts.id,
        owner: "raider_1",
        quantity: 30
    })
    .await?;

    let trees = build_recipe_trees(&graph, &load_tracker_snapshot().await?);
    assert_eq!(trees.len(), 2);
    let anvil = &trees[0];
    assert_eq!(anvil.label, "Anvil II");
    assert_eq!(anvil.nodes[0].mode, BomMode::Goal);
    assert_eq!(anvil.cycles_cut, 0);

    let stash_used: i32 = trees
        .iter()
        .flat_map(|t| t.nodes.iter())
        .filter(|n| n.item.as_ref().is_some_and(|i| i.slug == "metal-parts"))
        .map(|n| n.from_stash)
        .sum();
    assert_eq!(stash_used, 30, "the shared stash is spent once across both goals");

    for tree in &trees {
        let in_tree: HashSet<&str> = tree
            .nodes
            .iter()
            .filter_map(|n| n.item.as_ref().map(|i| i.slug.as_str()))
            .collect();
        for node in &tree.nodes {
            for alt in &node.alternatives {
                assert!(
                    !in_tree.contains(alt.item.slug.as_str()),
                    "{} suggests recycling {}",
                    node.label,
                    alt.item.slug
                );
            }
        }
        for leaf in &tree.leaves {
            assert!(leaf.to_collect > 0);
        }
    }

    let shopping = combined_shopping_list(&trees);
    let metal = shopping
        .iter()
        .find(|l| l.item.slug == "metal-parts")
        .expect("metal parts still short");
    let per_tree: i32 = trees
        .iter()
        .flat_map(|t| t.leaves.iter())
        .filter(|l| l.item.slug == "metal-parts")
        .map(|l| l.to_collect)
        .sum();
    assert_eq!(metal.to_collect, per_tree);
    Ok(())
}

#[laravel::test]
async fn raid_board_recipe_tree_and_workshop_pages_render(app: Application) -> laravel::Result<()> {
    let graph = load_catalog_graph().await?;
    track_item(&graph, "anvil-ii", "high").await?;

    let raid_board = app.get("/").await.assert_ok().assert_inertia();
    raid_board
        .component("Dashboard")
        .has("shoppingList")
        .missing("targetPaths")
        .deferred("default", &["targetPaths"]);
    raid_board.load_deferred_props().await.has("targetPaths");

    app.get("/recipe-tree")
        .await
        .assert_ok()
        .assert_inertia()
        .component("RecipeTree")
        .has("trees")
        .has("shoppingList")
        .has("selectedGoalId");

    app.get("/workshop")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Workshop")
        .has("benches");
    Ok(())
}

#[laravel::test]
async fn the_duo_is_arkadiy_and_vitalii(_app: Application) -> laravel::Result<()> {
    let settings = SquadSettings::query().first().await?.expect("seeded settings");
    assert_eq!(settings.raider_one_name, "Arkadiy");
    assert_eq!(settings.raider_two_name, "Vitalii");
    Ok(())
}
