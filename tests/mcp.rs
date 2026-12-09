use app::services::mcp::tool_summaries;
use laravel::testing::prelude::*;
use serde_json::Value;

async fn mcp_post(app: &Application, body: Value) -> Value {
    let response = app
        .post("/mcp")
        .header("accept", "application/json, text/event-stream")
        .json(body)
        .await;

    response.assert_ok();
    response.json()
}

#[laravel::test]
async fn mcp_protocol_handshake_discovery_notifications_and_methods(app: Application) {
    // 2025-era initialize negotiation
    let init = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2025-11-25",
                "capabilities": {},
                "clientInfo": { "name": "test-client", "version": "1.0.0" }
            }
        }),
    )
    .await;

    assert_eq!(init["jsonrpc"], "2.0");
    assert_eq!(init["id"], 1);
    assert_eq!(init["result"]["protocolVersion"], "2025-11-25");
    assert_eq!(init["result"]["serverInfo"]["name"], "kavoonating-arc-raiders");
    assert!(
        init["result"]["instructions"]
            .as_str()
            .unwrap_or("")
            .contains("Kavoonating")
    );

    // Fallback version negotiation for unknown future version
    let init_fallback = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 2,
            "method": "initialize",
            "params": { "protocolVersion": "2099-01-01" }
        }),
    )
    .await;
    assert_eq!(init_fallback["result"]["protocolVersion"], "2025-11-25");

    // 2026-07-28 stateless discovery
    let discover_resp = app
        .post("/mcp")
        .header("accept", "application/json, text/event-stream")
        .header("mcp-protocol-version", "2026-07-28")
        .json(json!({
            "jsonrpc": "2.0",
            "id": "disc-1",
            "method": "server/discover",
            "params": {
                "_meta": {
                    "io.modelcontextprotocol/protocolVersion": "2026-07-28"
                }
            }
        }))
        .await;
    discover_resp
        .assert_ok()
        .assert_header("mcp-protocol-version", "2026-07-28");
    let discover = discover_resp.json();
    let versions = discover["result"]["supportedVersions"].as_array().unwrap();
    assert!(versions.iter().any(|v| v == "2026-07-28"));
    assert!(versions.iter().any(|v| v == "2025-11-25"));
    assert_eq!(
        discover["result"]["_meta"]["io.modelcontextprotocol/serverInfo"]["name"],
        "kavoonating-arc-raiders"
    );

    // Ping
    let ping = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 3,
            "method": "ping"
        }),
    )
    .await;
    assert_eq!(ping["result"], json!({}));

    // Notification returns 202 Accepted with empty body
    let notif = app
        .post("/mcp")
        .header("accept", "application/json, text/event-stream")
        .json(json!({
            "jsonrpc": "2.0",
            "method": "notifications/initialized"
        }))
        .await;
    notif.assert_accepted();
    assert!(notif.text().is_empty());

    // GET and DELETE return 405 with Allow: POST, OPTIONS
    app.get("/mcp")
        .await
        .assert_status(405)
        .assert_header("allow", "POST, OPTIONS");

    app.delete("/mcp")
        .await
        .assert_status(405)
        .assert_header("allow", "POST, OPTIONS");

    // Malformed JSON returns 400 Bad Request with JSON-RPC -32700
    let bad = app
        .post("/mcp")
        .header("content-type", "application/json")
        .body("{not valid json")
        .await;
    bad.assert_bad_request();
    assert_eq!(bad.json()["error"]["code"], -32700);

    // Unknown method returns 200 OK with JSON-RPC -32601
    let unknown = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 4,
            "method": "nonexistent/method"
        }),
    )
    .await;
    assert_eq!(unknown["error"]["code"], -32601);
}

#[laravel::test]
async fn mcp_tools_list_exposes_all_eleven_tools_with_annotations(app: Application) {
    let response = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 10,
            "method": "tools/list",
            "params": {}
        }),
    )
    .await;

    let tools = response["result"]["tools"].as_array().unwrap();
    assert_eq!(tools.len(), 11);

    let expected_read_only = [
        ("search_items", true),
        ("get_item_details", true),
        ("list_workshop_upgrades", true),
        ("get_tracker_state", true),
        ("get_topside_loot_plan", true),
        ("check_topside_items", true),
        ("get_map_guide", true),
        ("sync_inventory", false),
        ("upsert_needs", false),
        ("remove_needs", false),
        ("set_not_needed", false),
    ];

    for (name, read_only) in expected_read_only {
        let tool = tools
            .iter()
            .find(|t| t["name"] == name)
            .unwrap_or_else(|| panic!("Missing tool {name} in tools/list"));
        assert_eq!(tool["annotations"]["readOnlyHint"], read_only);
        assert!(tool["inputSchema"].is_object());
        assert!(!tool["description"].as_str().unwrap_or("").is_empty());
    }

    let remove_tool = tools.iter().find(|t| t["name"] == "remove_needs").unwrap();
    assert_eq!(remove_tool["annotations"]["destructiveHint"], true);

    let summaries = tool_summaries();
    assert_eq!(summaries.len(), 11);
    assert_eq!(summaries.iter().filter(|t| t.read_only).count(), 7);
    assert_eq!(summaries.iter().filter(|t| !t.read_only).count(), 4);
}

#[laravel::test]
async fn mcp_end_to_end_screenshot_workflow(app: Application) {
    // 1. Search catalog & inspect workshop upgrades
    let search = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 20,
            "method": "tools/call",
            "params": {
                "name": "search_items",
                "arguments": { "query": "Ferro", "weapons_only": true, "limit": 10 }
            }
        }),
    )
    .await;
    assert_eq!(search["result"]["isError"], false);
    assert!(
        search["result"]["structuredContent"]["items"]
            .as_array()
            .unwrap()
            .iter()
            .any(|i| i["slug"] == "ferro-iv")
    );

    let upgrades = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 21,
            "method": "tools/call",
            "params": {
                "name": "list_workshop_upgrades",
                "arguments": { "station": "Gunsmith" }
            }
        }),
    )
    .await;
    assert_eq!(upgrades["result"]["isError"], false);
    assert!(
        upgrades["result"]["structuredContent"]["upgrade_count"]
            .as_u64()
            .unwrap()
            >= 3
    );

    // 2. Upsert needs from screenshot (workshop upgrade + weapon + unknown item)
    let upsert = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 22,
            "method": "tools/call",
            "params": {
                "name": "upsert_needs",
                "arguments": {
                    "upgrades": [
                        { "station": "Gunsmith", "level": 2, "priority": "high", "owner": "shared" }
                    ],
                    "items": [
                        { "item": "Ferro IV", "quantity": 1, "priority": "high", "owner": "raider_1" },
                        { "item": "Nonexistent Alien Artifact XYZ", "quantity": 1 }
                    ]
                }
            }
        }),
    )
    .await;
    assert_eq!(upsert["result"]["isError"], false);
    let upserted = upsert["result"]["structuredContent"]["upserted_goals"]
        .as_array()
        .unwrap();
    assert_eq!(upserted.len(), 2);
    assert_eq!(
        upsert["result"]["structuredContent"]["unresolved"]
            .as_array()
            .unwrap()
            .len(),
        1
    );

    // Idempotent re-upsert updates instead of duplicating
    let upsert_again = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 23,
            "method": "tools/call",
            "params": {
                "name": "upsert_needs",
                "arguments": {
                    "items": [
                        { "item": "Ferro IV", "quantity": 2, "priority": "high", "owner": "raider_1" }
                    ]
                }
            }
        }),
    )
    .await;
    assert_eq!(
        upsert_again["result"]["structuredContent"]["upserted_goals"][0]["action"],
        "updated"
    );
    assert_eq!(
        upsert_again["result"]["structuredContent"]["upserted_goals"][0]["goal"]["quantity"],
        2
    );

    // 3. Sync inventory from stash screenshot (set + delta + unresolved)
    let sync = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 24,
            "method": "tools/call",
            "params": {
                "name": "sync_inventory",
                "arguments": {
                    "mode": "set",
                    "items": [
                        { "item": "Metal Parts", "quantity": 10, "owner": "shared" },
                        { "item": "Mechanical Components", "quantity": 2, "owner": "shared" },
                        { "item": "Fake Stash Junk 999", "quantity": 5 }
                    ]
                }
            }
        }),
    )
    .await;
    assert_eq!(sync["result"]["isError"], false);
    assert_eq!(
        sync["result"]["structuredContent"]["updated"].as_array().unwrap().len(),
        2
    );
    assert_eq!(
        sync["result"]["structuredContent"]["unresolved"]
            .as_array()
            .unwrap()
            .len(),
        1
    );

    let sync_delta = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 25,
            "method": "tools/call",
            "params": {
                "name": "sync_inventory",
                "arguments": {
                    "mode": "delta",
                    "items": [
                        { "item": "Metal Parts", "quantity": 5, "owner": "shared" }
                    ]
                }
            }
        }),
    )
    .await;
    assert_eq!(sync_delta["result"]["structuredContent"]["updated"][0]["quantity"], 15);

    // 4. Mark an item as Not Needed / Excluded
    let exclude = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 26,
            "method": "tools/call",
            "params": {
                "name": "set_not_needed",
                "arguments": {
                    "items": ["Rusty Tools"],
                    "excluded": true,
                    "reason": "Too heavy for current run"
                }
            }
        }),
    )
    .await;
    assert_eq!(exclude["result"]["isError"], false);
    assert_eq!(
        exclude["result"]["structuredContent"]["updated"][0]["action"],
        "excluded"
    );

    // 5. Inspect tracker state + get_item_details
    let state = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 27,
            "method": "tools/call",
            "params": { "name": "get_tracker_state", "arguments": {} }
        }),
    )
    .await;
    assert_eq!(
        state["result"]["structuredContent"]["active_goals"]
            .as_array()
            .unwrap()
            .len(),
        2
    );
    assert_eq!(
        state["result"]["structuredContent"]["excluded_items"]
            .as_array()
            .unwrap()
            .len(),
        1
    );

    let details = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 28,
            "method": "tools/call",
            "params": {
                "name": "get_item_details",
                "arguments": { "item": "Ferro IV" }
            }
        }),
    )
    .await;
    assert_eq!(details["result"]["isError"], false);
    assert_eq!(details["result"]["structuredContent"]["item"]["slug"], "ferro-iv");
    assert!(details["result"]["structuredContent"]["finding_data"].is_object());
    assert!(details["result"]["structuredContent"]["map_recommendations"].is_array());
    assert!(
        !details["result"]["structuredContent"]["craft_tree"]["recipes"]
            .as_array()
            .unwrap()
            .is_empty()
    );

    // 6. Compute full multi-level topside loot plan
    let plan = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 29,
            "method": "tools/call",
            "params": {
                "name": "get_topside_loot_plan",
                "arguments": { "limit": 50 }
            }
        }),
    )
    .await;
    assert_eq!(plan["result"]["isError"], false);
    assert_eq!(plan["result"]["structuredContent"]["stats"]["active_goal_count"], 2);
    assert!(
        !plan["result"]["structuredContent"]["topside_targets"]
            .as_array()
            .unwrap()
            .is_empty()
    );
    assert!(
        !plan["result"]["structuredContent"]["map_recommendations"]
            .as_array()
            .unwrap()
            .is_empty()
    );

    // 6b. Query Tool #11 get_map_guide (all maps + filtered by map & item + invalid map error)
    let map_guide = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 291,
            "method": "tools/call",
            "params": {
                "name": "get_map_guide",
                "arguments": {}
            }
        }),
    )
    .await;
    assert_eq!(map_guide["result"]["isError"], false);
    assert_eq!(
        map_guide["result"]["structuredContent"]["maps"]
            .as_array()
            .unwrap()
            .len(),
        7
    );
    assert_eq!(
        map_guide["result"]["structuredContent"]["zone_icons"]
            .as_object()
            .unwrap()
            .len(),
        13
    );

    let map_guide_filtered = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 292,
            "method": "tools/call",
            "params": {
                "name": "get_map_guide",
                "arguments": {
                    "map": "Dam Battlegrounds",
                    "item": "Rusted Gear"
                }
            }
        }),
    )
    .await;
    assert_eq!(map_guide_filtered["result"]["isError"], false);
    assert_eq!(
        map_guide_filtered["result"]["structuredContent"]["maps"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
    assert_eq!(
        map_guide_filtered["result"]["structuredContent"]["maps"][0]["slug"],
        "dam-battlegrounds"
    );
    assert_eq!(
        map_guide_filtered["result"]["structuredContent"]["highlight_item"]["item"]["slug"],
        "rusted-gear"
    );

    let map_guide_invalid = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 293,
            "method": "tools/call",
            "params": {
                "name": "get_map_guide",
                "arguments": { "map": "Nonexistent Planet 99" }
            }
        }),
    )
    .await;
    assert_eq!(map_guide_invalid["result"]["isError"], true);
    assert!(
        !map_guide_invalid["result"]["structuredContent"]["available_maps"]
            .as_array()
            .unwrap()
            .is_empty()
    );

    // 7. Check topside items (direct need + excluded + unknown)
    let check = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 30,
            "method": "tools/call",
            "params": {
                "name": "check_topside_items",
                "arguments": {
                    "items": ["Ferro IV", "Rusty Tools", "Mechanical Components", "Made Up Item"]
                }
            }
        }),
    )
    .await;
    assert_eq!(check["result"]["isError"], false);
    let verdicts = check["result"]["structuredContent"]["verdicts"].as_array().unwrap();
    assert_eq!(verdicts.len(), 4);
    assert_eq!(verdicts[0]["verdict"], "keep_direct");
    assert_eq!(verdicts[1]["verdict"], "excluded");
    assert_eq!(verdicts[3]["matched"], false);

    // 8. Complete one goal and delete the other via remove_needs
    let complete = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 31,
            "method": "tools/call",
            "params": {
                "name": "remove_needs",
                "arguments": {
                    "upgrades": [{ "station": "Gunsmith", "level": 2 }],
                    "mark_completed": true
                }
            }
        }),
    )
    .await;
    assert_eq!(complete["result"]["structuredContent"]["action"], "completed");
    assert_eq!(complete["result"]["structuredContent"]["affected_count"], 1);

    let delete = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 32,
            "method": "tools/call",
            "params": {
                "name": "remove_needs",
                "arguments": {
                    "items": ["Ferro IV"]
                }
            }
        }),
    )
    .await;
    assert_eq!(delete["result"]["structuredContent"]["action"], "deleted");
    assert_eq!(delete["result"]["structuredContent"]["affected_count"], 1);

    // 9. Verify 0 active goals remain and 1 completed goal exists
    let final_state = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 33,
            "method": "tools/call",
            "params": { "name": "get_tracker_state", "arguments": {} }
        }),
    )
    .await;
    assert_eq!(
        final_state["result"]["structuredContent"]["active_goals"]
            .as_array()
            .unwrap()
            .len(),
        0
    );
    assert_eq!(
        final_state["result"]["structuredContent"]["completed_goals"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
}

#[laravel::test]
async fn mcp_supports_cors_stateless_2026_calls_replace_all_and_unexclude(app: Application) {
    // CORS header present for cross-origin browser / MCP client requests on /mcp
    let cors_resp = app
        .post("/mcp")
        .header("origin", "https://claude.ai")
        .header("mcp-protocol-version", "2026-07-28")
        .json(json!({
            "jsonrpc": "2.0",
            "id": "stateless-1",
            "method": "tools/call",
            "params": {
                "_meta": {
                    "io.modelcontextprotocol/protocolVersion": "2026-07-28"
                },
                "name": "search_items",
                "arguments": { "query": "Metal Parts", "limit": 3 }
            }
        }))
        .await;
    cors_resp
        .assert_ok()
        .assert_header("access-control-allow-origin", "*")
        .assert_header("mcp-protocol-version", "2026-07-28");
    let cors_json = cors_resp.json();
    assert_eq!(
        cors_json["result"]["_meta"]["io.modelcontextprotocol/serverInfo"]["name"],
        "kavoonating-arc-raiders"
    );

    // sync_inventory replace_all clears omitted items for that owner
    mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 40,
            "method": "tools/call",
            "params": {
                "name": "sync_inventory",
                "arguments": {
                    "owner": "raider_2",
                    "items": [
                        { "item": "Metal Parts", "quantity": 4 },
                        { "item": "Dog Collar", "quantity": 1 }
                    ]
                }
            }
        }),
    )
    .await;

    let replaced = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 41,
            "method": "tools/call",
            "params": {
                "name": "sync_inventory",
                "arguments": {
                    "owner": "raider_2",
                    "replace_all": true,
                    "items": [
                        { "item": "Metal Parts", "quantity": 8 }
                    ]
                }
            }
        }),
    )
    .await;
    assert_eq!(replaced["result"]["structuredContent"]["cleared_count"], 1);

    // Exclude then unexclude item
    mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 42,
            "method": "tools/call",
            "params": {
                "name": "set_not_needed",
                "arguments": { "items": ["Dog Collar"], "excluded": true, "reason": "Already maxed" }
            }
        }),
    )
    .await;

    let unexclude = mcp_post(
        &app,
        json!({
            "jsonrpc": "2.0",
            "id": 43,
            "method": "tools/call",
            "params": {
                "name": "set_not_needed",
                "arguments": { "items": ["Dog Collar"], "excluded": false }
            }
        }),
    )
    .await;
    assert_eq!(
        unexclude["result"]["structuredContent"]["updated"][0]["action"],
        "unexcluded"
    );
}
