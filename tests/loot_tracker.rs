use app::models::{ExcludedItem, InventoryItem, NeedGoal, SquadSettings, WorkshopUpgrade};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn all_inertia_pages_render_with_expected_components(app: Application) -> laravel::Result<()> {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .has("plan")
        .has("locations")
        .has("rarities")
        .has("squadSettings")
        .has("navStats")
        .has("zoneIcons")
        .has("productionMcpUrl")
        .has("mcpEndpointUrl");

    app.get("/maps")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Maps")
        .has("maps")
        .has("selectedMapSlug")
        .has("zoneIcons")
        .has("allZones");

    app.get("/maps?map=buried-city&item=rusted-tools&zone=Industrial")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Maps")
        .has("maps")
        .has("selectedMapSlug")
        .has("highlightItem");

    app.get("/needs")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Needs")
        .has("goals")
        .has("upgrades")
        .has("excluded")
        .has("itemTypes");

    app.get("/stash")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Stash")
        .has("inventory")
        .has("stashActions");

    app.get("/catalog?q=ferro&weapons_only=true")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Catalog")
        .has("items")
        .has("filters")
        .has("itemTypes")
        .has("rarities")
        .has("locations");

    app.get("/items/ferro-iv")
        .await
        .assert_ok()
        .assert_inertia()
        .component("ItemDetail")
        .has("explorer")
        .has("inventoryRows")
        .has("activeGoals");

    app.get("/items/does-not-exist-xyz").await.assert_not_found();

    app.get("/mcp-setup")
        .await
        .assert_ok()
        .assert_inertia()
        .component("McpSetup")
        .has("productionUrl")
        .has("productionMcpUrl")
        .has("currentMcpUrl")
        .has("tools");

    Ok(())
}

#[laravel::test]
async fn needs_stash_excluded_and_settings_mutations_work_end_to_end(app: Application) -> laravel::Result<()> {
    let gunsmith_2 = WorkshopUpgrade::query()
        .filter(WorkshopUpgrade::station_slug.eq("gunsmith") & WorkshopUpgrade::level.eq(2))
        .first()
        .await?
        .expect("Gunsmith Lv 2 must exist");

    // Track Gunsmith Lv 2 upgrade
    app.post("/needs")
        .form([
            ("goal_type", "upgrade"),
            ("workshop_upgrade_id", &gunsmith_2.id.to_string()),
            ("priority", "high"),
            ("owner", "shared"),
        ])
        .await
        .assert_redirect();

    // Add Ferro IV weapon goal
    app.post("/needs")
        .form([
            ("goal_type", "item"),
            ("item_slug", "ferro-iv"),
            ("quantity", "1"),
            ("category", "arms"),
            ("priority", "high"),
            ("owner", "raider_1"),
        ])
        .await
        .assert_redirect();

    let goals = NeedGoal::query().order_by(NeedGoal::id.asc()).get().await?;
    assert_eq!(goals.len(), 2);

    // Partial update a goal via PATCH
    let ferro_goal_id = goals[1].id;
    app.patch(format!("/needs/{ferro_goal_id}"))
        .json(json!({
            "quantity": 2,
            "priority": "normal",
            "completed": true,
        }))
        .await
        .assert_redirect();

    let updated_goal = NeedGoal::find_or_fail(ferro_goal_id).await?;
    assert_eq!(updated_goal.quantity, 2);
    assert_eq!(updated_goal.priority, "normal");
    assert!(updated_goal.completed);

    // Delete the goal
    app.delete(format!("/needs/{ferro_goal_id}")).await.assert_redirect();
    assert!(NeedGoal::find(ferro_goal_id).await?.is_none());

    // Add to stash (set + delta + zero-delete)
    app.post("/stash")
        .json(json!({
            "item_slug": "metal-parts",
            "owner": "shared",
            "quantity": 10,
            "mode": "set",
        }))
        .await
        .assert_redirect();

    app.post("/stash")
        .json(json!({
            "item_slug": "metal-parts",
            "owner": "shared",
            "quantity": 5,
            "mode": "delta",
        }))
        .await
        .assert_redirect();

    let stash_row = InventoryItem::query()
        .first()
        .await?
        .expect("metal-parts stash row should exist");
    assert_eq!(stash_row.quantity, 15);

    app.delete(format!("/stash/{}", stash_row.id)).await.assert_redirect();
    assert!(InventoryItem::find(stash_row.id).await?.is_none());

    // Exclude an item and then remove exclusion
    app.post("/excluded")
        .json(json!({
            "item_slug": "arc-performance-steel",
            "reason": "Too heavy",
        }))
        .await
        .assert_redirect();

    let excluded = ExcludedItem::query()
        .first()
        .await?
        .expect("excluded item should exist");
    assert_eq!(excluded.reason.as_deref(), Some("Too heavy"));

    app.delete(format!("/excluded/{}", excluded.id)).await.assert_redirect();
    assert!(ExcludedItem::find(excluded.id).await?.is_none());

    // Update squad settings
    app.patch("/squad-settings")
        .json(json!({
            "raider_one_name": "Haidar",
            "raider_two_name": "Kavoon",
            "allow_topside_salvaging": false,
            "max_craft_depth": 4,
        }))
        .await
        .assert_redirect();

    let settings = SquadSettings::query().first().await?.unwrap();
    assert_eq!(settings.raider_one_name, "Haidar");
    assert_eq!(settings.raider_two_name, "Kavoon");
    assert!(settings.allow_speranza_recycling);
    assert!(!settings.allow_topside_salvaging);
    assert_eq!(settings.max_craft_depth, 4);

    Ok(())
}

#[laravel::test]
async fn json_api_endpoints_return_items_topside_verdicts_and_loot_plan(app: Application) -> laravel::Result<()> {
    let gunsmith_2 = WorkshopUpgrade::query()
        .filter(WorkshopUpgrade::station_slug.eq("gunsmith") & WorkshopUpgrade::level.eq(2))
        .first()
        .await?
        .expect("Gunsmith Lv 2 must exist");

    app.post("/needs")
        .json(json!({
            "goal_type": "upgrade",
            "workshop_upgrade_id": gunsmith_2.id,
            "priority": "high",
        }))
        .await
        .assert_redirect();

    let items_res = app
        .get("/api/items?q=ferro&weapons_only=true&limit=10")
        .await
        .assert_ok()
        .json();
    let items_arr = items_res["items"].as_array().expect("items array");
    assert!(!items_arr.is_empty());
    assert!(items_arr.iter().all(|item| item["is_weapon"].as_bool() == Some(true)));

    let check_res = app
        .post("/api/topside-check")
        .json(json!({
            "queries": ["Rusted Tools", "ARC Performance Steel", "Metal Parts"]
        }))
        .await
        .assert_ok()
        .json();
    let verdicts = check_res["verdicts"].as_array().expect("verdicts array");
    assert_eq!(verdicts.len(), 3);
    assert_eq!(verdicts[0]["verdict"], "keep_direct");
    assert_eq!(verdicts[1]["verdict"], "keep_for_recycle");
    assert_eq!(verdicts[2]["verdict"], "craft_ingredient");

    let plan_res = app.get("/api/loot-plan").await.assert_ok().json();
    assert_eq!(plan_res["stats"]["active_goal_count"], 1);
    assert!(
        plan_res["topside_targets"]
            .as_array()
            .is_some_and(|arr| !arr.is_empty())
    );
    assert!(
        plan_res["map_recommendations"]
            .as_array()
            .is_some_and(|arr| !arr.is_empty())
    );

    let maps_res = app.get("/api/maps?item=rusted-tools").await.assert_ok().json();
    let maps_arr = maps_res["maps"].as_array().expect("maps array");
    assert_eq!(maps_arr.len(), 7);
    assert_eq!(maps_res["highlight_item"]["item"]["slug"], "rusted-tools");
    assert_eq!(maps_res["zone_icons"].as_object().expect("zone_icons object").len(), 13);

    let filtered_maps = app
        .get("/api/maps?map=dam-battlegrounds&zone=Industrial")
        .await
        .assert_ok()
        .json();
    let filtered_arr = filtered_maps["maps"].as_array().expect("filtered maps array");
    assert_eq!(filtered_arr.len(), 1);
    assert_eq!(filtered_arr[0]["slug"], "dam-battlegrounds");
    assert!(
        !filtered_arr[0]["pois"].as_array().unwrap().is_empty(),
        "Dam Battlegrounds should have Industrial POIs"
    );

    Ok(())
}
