use std::collections::{HashMap, HashSet};

use laravel::http::StatusCode;
use laravel::model::{create, update};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::models::{ExcludedItem, InventoryItem, NeedGoal};
use crate::services::catalog::{self, CatalogGraph};
use crate::services::loot_planner::{self, ItemSummary, TopsideAction};

const SERVER_NAME: &str = "kavoonating-arc-raiders";
const SERVER_VERSION: &str = "0.1.0";
const DEFAULT_PROTOCOL_VERSION: &str = "2025-11-25";
const MODERN_PROTOCOL_VERSION: &str = "2026-07-28";
const SUPPORTED_VERSIONS: &[&str] = &["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26"];
const LEGACY_VERSIONS: &[&str] = &["2025-11-25", "2025-06-18", "2025-03-26"];

const MCP_INSTRUCTIONS: &str = "Kavoonating is an ARC Raiders duo loot, crafting, salvaging, and tactical map tracker for two Raiders in Speranza. \
Use sync_inventory to update stash counts from screenshots, upsert_needs/remove_needs for item or workshop upgrade goals, \
and set_not_needed to exclude ignored items. During a topside raid or from a loot screenshot, call check_topside_items for instant \
keep/recycle/salvage/skip verdicts, get_topside_loot_plan for full multi-level craft + salvage shopping lists, or get_map_guide \
to see the best maps, High/Medium loot POIs, key rooms, and wiki finding callouts for any item or the duo's active goals.";

const VALID_OWNERS: &[&str] = &["shared", "raider_1", "raider_2"];
const VALID_CATEGORIES: &[&str] = &["upgrade", "arms", "play", "quest"];
const VALID_PRIORITIES: &[&str] = &["high", "normal", "low"];

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct McpToolSummary {
    pub name: String,
    pub description: String,
    pub read_only: bool,
}

pub enum McpHttpOutcome {
    Accepted,
    Json {
        status: StatusCode,
        body: Value,
        protocol_version: Option<String>,
    },
}

struct ToolSpec {
    name: &'static str,
    title: &'static str,
    description: &'static str,
    read_only: bool,
    destructive: bool,
    idempotent: bool,
    input_schema: Value,
}

pub fn tool_summaries() -> Vec<McpToolSummary> {
    tool_specs()
        .into_iter()
        .map(|spec| McpToolSummary {
            name: spec.name.to_owned(),
            description: spec.description.to_owned(),
            read_only: spec.read_only,
        })
        .collect()
}

pub async fn handle_jsonrpc(raw_body: &str, protocol_header: Option<&str>) -> McpHttpOutcome {
    let payload: Value = match serde_json::from_str(raw_body) {
        Ok(value) => value,
        Err(err) => {
            return McpHttpOutcome::Json {
                status: StatusCode::BAD_REQUEST,
                body: jsonrpc_error(Value::Null, -32700, format!("Parse error: {err}"), None),
                protocol_version: None,
            };
        }
    };

    let Some(obj) = payload.as_object() else {
        return McpHttpOutcome::Json {
            status: StatusCode::BAD_REQUEST,
            body: jsonrpc_error(
                Value::Null,
                -32600,
                "Invalid Request: JSON-RPC payload must be an object",
                None,
            ),
            protocol_version: None,
        };
    };

    if let Some(version) = obj.get("jsonrpc").and_then(Value::as_str)
        && version != "2.0"
    {
        return McpHttpOutcome::Json {
            status: StatusCode::BAD_REQUEST,
            body: jsonrpc_error(
                obj.get("id").cloned().unwrap_or(Value::Null),
                -32600,
                "Invalid Request: jsonrpc version must be \"2.0\"",
                None,
            ),
            protocol_version: None,
        };
    }

    let Some(method) = obj.get("method").and_then(Value::as_str) else {
        return McpHttpOutcome::Json {
            status: StatusCode::BAD_REQUEST,
            body: jsonrpc_error(
                obj.get("id").cloned().unwrap_or(Value::Null),
                -32600,
                "Invalid Request: missing string \"method\"",
                None,
            ),
            protocol_version: None,
        };
    };

    let id = obj.get("id").cloned();
    if id.is_none() || method.starts_with("notifications/") {
        return McpHttpOutcome::Accepted;
    }
    let id = id.unwrap_or(Value::Null);
    let params = obj.get("params").cloned().unwrap_or_else(|| json!({}));

    let meta_version = params
        .get("_meta")
        .and_then(|meta| meta.get("io.modelcontextprotocol/protocolVersion"))
        .and_then(Value::as_str);
    let is_modern = protocol_header == Some(MODERN_PROTOCOL_VERSION) || meta_version == Some(MODERN_PROTOCOL_VERSION);

    match method {
        "initialize" => {
            let requested = params.get("protocolVersion").and_then(Value::as_str);
            let negotiated = requested
                .filter(|v| LEGACY_VERSIONS.contains(v))
                .unwrap_or(DEFAULT_PROTOCOL_VERSION);

            let result = json!({
                "protocolVersion": negotiated,
                "capabilities": {
                    "tools": {
                        "listChanged": false
                    }
                },
                "serverInfo": server_info_value(),
                "instructions": MCP_INSTRUCTIONS,
            });

            McpHttpOutcome::Json {
                status: StatusCode::OK,
                body: jsonrpc_result(id, result),
                protocol_version: Some(negotiated.to_owned()),
            }
        }
        "server/discover" => {
            let result = json!({
                "supportedVersions": SUPPORTED_VERSIONS,
                "capabilities": {
                    "tools": {}
                },
                "instructions": MCP_INSTRUCTIONS,
                "_meta": {
                    "io.modelcontextprotocol/serverInfo": server_info_value()
                }
            });

            McpHttpOutcome::Json {
                status: StatusCode::OK,
                body: jsonrpc_result(id, result),
                protocol_version: Some(MODERN_PROTOCOL_VERSION.to_owned()),
            }
        }
        "ping" => McpHttpOutcome::Json {
            status: StatusCode::OK,
            body: jsonrpc_result(id, json!({})),
            protocol_version: response_version(protocol_header, is_modern),
        },
        "tools/list" => {
            let tools: Vec<Value> = tool_specs()
                .into_iter()
                .map(|spec| {
                    json!({
                        "name": spec.name,
                        "title": spec.title,
                        "description": spec.description,
                        "inputSchema": spec.input_schema,
                        "annotations": {
                            "title": spec.title,
                            "readOnlyHint": spec.read_only,
                            "destructiveHint": spec.destructive,
                            "idempotentHint": spec.idempotent,
                            "openWorldHint": false
                        }
                    })
                })
                .collect();

            let mut result = json!({ "tools": tools });
            if is_modern && let Some(map) = result.as_object_mut() {
                map.insert(
                    "_meta".to_owned(),
                    json!({ "io.modelcontextprotocol/serverInfo": server_info_value() }),
                );
            }

            McpHttpOutcome::Json {
                status: StatusCode::OK,
                body: jsonrpc_result(id, result),
                protocol_version: response_version(protocol_header, is_modern),
            }
        }
        "tools/call" => {
            let Some(name) = params.get("name").and_then(Value::as_str) else {
                return McpHttpOutcome::Json {
                    status: StatusCode::OK,
                    body: jsonrpc_error(id, -32602, "Invalid params: missing tool \"name\"", None),
                    protocol_version: response_version(protocol_header, is_modern),
                };
            };

            let arguments = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
            if !arguments.is_object() {
                return McpHttpOutcome::Json {
                    status: StatusCode::OK,
                    body: jsonrpc_error(id, -32602, "Invalid params: \"arguments\" must be an object", None),
                    protocol_version: response_version(protocol_header, is_modern),
                };
            }

            match dispatch_tool(name, arguments).await {
                ToolDispatch::UnknownTool => McpHttpOutcome::Json {
                    status: StatusCode::OK,
                    body: jsonrpc_error(id, -32602, format!("Unknown tool \"{name}\""), None),
                    protocol_version: response_version(protocol_header, is_modern),
                },
                ToolDispatch::Result(mut result) => {
                    if is_modern && let Some(map) = result.as_object_mut() {
                        map.insert(
                            "_meta".to_owned(),
                            json!({ "io.modelcontextprotocol/serverInfo": server_info_value() }),
                        );
                    }

                    McpHttpOutcome::Json {
                        status: StatusCode::OK,
                        body: jsonrpc_result(id, result),
                        protocol_version: response_version(protocol_header, is_modern),
                    }
                }
                ToolDispatch::InternalError(message) => McpHttpOutcome::Json {
                    status: StatusCode::OK,
                    body: jsonrpc_error(id, -32603, message, None),
                    protocol_version: response_version(protocol_header, is_modern),
                },
            }
        }
        _ => McpHttpOutcome::Json {
            status: StatusCode::OK,
            body: jsonrpc_error(id, -32601, format!("Method not found: {method}"), None),
            protocol_version: response_version(protocol_header, is_modern),
        },
    }
}

enum ToolDispatch {
    UnknownTool,
    Result(Value),
    InternalError(String),
}

async fn dispatch_tool(name: &str, arguments: Value) -> ToolDispatch {
    let outcome = match name {
        "search_items" => tool_search_items(arguments).await,
        "get_item_details" => tool_get_item_details(arguments).await,
        "list_workshop_upgrades" => tool_list_workshop_upgrades(arguments).await,
        "get_tracker_state" => tool_get_tracker_state(arguments).await,
        "get_topside_loot_plan" => tool_get_topside_loot_plan(arguments).await,
        "check_topside_items" => tool_check_topside_items(arguments).await,
        "get_map_guide" => tool_get_map_guide(arguments).await,
        "sync_inventory" => tool_sync_inventory(arguments).await,
        "upsert_needs" => tool_upsert_needs(arguments).await,
        "remove_needs" => tool_remove_needs(arguments).await,
        "set_not_needed" => tool_set_not_needed(arguments).await,
        _ => return ToolDispatch::UnknownTool,
    };

    match outcome {
        Ok(value) => ToolDispatch::Result(value),
        Err(err) => ToolDispatch::InternalError(format!("Tool execution failed: {err}")),
    }
}

#[derive(Deserialize)]
struct SearchItemsArgs {
    #[serde(default)]
    query: Option<String>,
    #[serde(default)]
    item_type: Option<String>,
    #[serde(default)]
    rarity: Option<String>,
    #[serde(default)]
    location: Option<String>,
    #[serde(default)]
    weapons_only: Option<bool>,
    #[serde(default)]
    limit: Option<usize>,
}

async fn tool_search_items(arguments: Value) -> laravel::Result<Value> {
    let args: SearchItemsArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid search_items arguments: {err}"), None)),
    };

    let graph = catalog::load_catalog_graph().await?;
    let limit = args.limit.unwrap_or(20).clamp(1, 100);
    let query = args.query.as_deref().map(str::trim).unwrap_or("");

    let candidates: Vec<&crate::models::Item> = if query.is_empty() {
        graph.items.iter().collect()
    } else {
        graph.search_items(query, 250)
    };

    let filtered: Vec<ItemSummary> = candidates
        .into_iter()
        .filter(|item| {
            if let Some(ref wanted_type) = args.item_type {
                let wanted = wanted_type.trim().to_ascii_lowercase();
                if !wanted.is_empty() && !item.item_type.to_ascii_lowercase().contains(&wanted) {
                    return false;
                }
            }
            if let Some(ref wanted_rarity) = args.rarity {
                let wanted = wanted_rarity.trim();
                if !wanted.is_empty() && !item.rarity.eq_ignore_ascii_case(wanted) {
                    return false;
                }
            }
            if let Some(ref wanted_location) = args.location {
                let wanted = wanted_location.trim();
                if !wanted.is_empty() && !item.locations.0.iter().any(|loc| loc.eq_ignore_ascii_case(wanted)) {
                    return false;
                }
            }
            args.weapons_only != Some(true) || item.is_weapon
        })
        .map(ItemSummary::from)
        .collect();

    let total_matched = filtered.len();
    let returned: Vec<ItemSummary> = filtered.into_iter().take(limit).collect();

    let mut lines = vec![format!(
        "Found {total_matched} matching ARC Raiders item(s) (showing {}):",
        returned.len()
    )];
    for item in &returned {
        let locs = if item.locations.is_empty() {
            String::new()
        } else {
            format!(" | Locations: {}", item.locations.join(", "))
        };
        lines.push(format!(
            "- {} (`{}`) — {}, {}{}",
            item.name, item.slug, item.rarity, item.item_type, locs
        ));
    }

    Ok(tool_ok(
        lines.join("\n"),
        json!({
            "total_matched": total_matched,
            "returned": returned.len(),
            "items": returned,
        }),
    ))
}

#[derive(Deserialize)]
struct GetItemDetailsArgs {
    item: String,
}

async fn tool_get_item_details(arguments: Value) -> laravel::Result<Value> {
    let args: GetItemDetailsArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid get_item_details arguments: {err}"), None)),
    };

    let query = args.item.trim();
    if query.is_empty() {
        return Ok(tool_error("Parameter \"item\" must not be empty.", None));
    }

    let graph = catalog::load_catalog_graph().await?;
    let Some(found) = graph.find_item_by_query(query) else {
        let suggestions = suggest_items(&graph, query);
        return Ok(tool_error(
            format!("Could not find ARC Raiders item matching \"{query}\"."),
            Some(json!({ "query": query, "suggestions": suggestions })),
        ));
    };

    let tracker = catalog::load_tracker_snapshot().await?;
    let Some(explorer) = loot_planner::build_item_explorer(&graph, &tracker, &found.slug) else {
        return Ok(tool_error(
            format!("Failed to build explorer breakdown for \"{}\".", found.slug),
            None,
        ));
    };

    let mut lines = vec![
        format!(
            "{} (`{}`) — {} {}",
            explorer.item.name, explorer.item.slug, explorer.item.rarity, explorer.item.item_type
        ),
        format!(
            "Verdict: {} | Stash: {} total (shared {}, r1 {}, r2 {}) | Direct needed: {} (remaining {})",
            action_label(explorer.verdict),
            explorer.inventory.total,
            explorer.inventory.shared,
            explorer.inventory.raider_1,
            explorer.inventory.raider_2,
            explorer.direct_needed_qty,
            explorer.direct_remaining_qty,
        ),
    ];

    if explorer.excluded {
        lines.push(format!(
            "Excluded: yes{}",
            explorer
                .excluded_reason
                .as_deref()
                .map(|r| format!(" ({r})"))
                .unwrap_or_default()
        ));
    }
    if !explorer.item.locations.is_empty() {
        lines.push(format!("Locations: {}", explorer.item.locations.join(", ")));
    }
    if !explorer.finding_data.source_methods.is_empty() {
        lines.push(format!(
            "Source methods: {}",
            explorer.finding_data.source_methods.join(", ")
        ));
    }
    if !explorer.finding_data.arc_sources.is_empty() {
        lines.push(format!(
            "ARC enemy drops: {}",
            explorer.finding_data.arc_sources.join(", ")
        ));
    }
    if !explorer.finding_data.container_sources.is_empty() {
        lines.push(format!(
            "Best containers: {}",
            explorer.finding_data.container_sources.join(", ")
        ));
    }
    if !explorer.finding_data.trader_offers.is_empty() {
        let offers: Vec<String> = explorer
            .finding_data
            .trader_offers
            .iter()
            .map(|offer| {
                let price_part = match (offer.price, offer.currency.as_deref()) {
                    (Some(price), Some(currency)) if !currency.is_empty() => format!(" ({price} {currency})"),
                    (Some(price), _) => format!(" ({price})"),
                    _ => String::new(),
                };
                let limit_part = offer
                    .daily_limit
                    .map(|limit| format!(", {limit}/day"))
                    .unwrap_or_default();
                format!("{}{}{}", offer.trader, price_part, limit_part)
            })
            .collect();
        lines.push(format!("Sold by traders: {}", offers.join("; ")));
    }
    if let Some(ref guide) = explorer.finding_data.wiki_guide
        && !guide.trim().is_empty()
    {
        lines.push(format!("Wiki finding guide: {}", guide.trim()));
    }
    if !explorer.map_recommendations.is_empty() {
        lines.push("Recommended maps & POIs:".to_owned());
        for rec in explorer.map_recommendations.iter().take(4) {
            let poi_list: Vec<String> = rec
                .recommended_pois
                .iter()
                .take(4)
                .map(|poi| {
                    if poi.is_explicit_callout {
                        format!("{} [{} | WIKI CALLOUT]", poi.name, poi.loot_tier.to_uppercase())
                    } else {
                        format!("{} [{}]", poi.name, poi.loot_tier.to_uppercase())
                    }
                })
                .collect();
            let callout_note = rec
                .callouts
                .first()
                .map(|c| format!(" — {}", c.note))
                .unwrap_or_default();
            lines.push(format!(
                "  - {} (score {}): {}{}",
                rec.map_name,
                rec.score,
                poi_list.join(", "),
                callout_note
            ));
        }
    }
    if !explorer.recycle_outputs.is_empty() {
        let outs: Vec<String> = explorer
            .recycle_outputs
            .iter()
            .map(|o| format!("{}x {}", o.output_qty, o.item.name))
            .collect();
        lines.push(format!("Speranza Recycle outputs: {}", outs.join(", ")));
    }
    if !explorer.salvage_outputs.is_empty() {
        let outs: Vec<String> = explorer
            .salvage_outputs
            .iter()
            .map(|o| format!("{}x {}", o.output_qty, o.item.name))
            .collect();
        lines.push(format!("Topside Salvage outputs: {}", outs.join(", ")));
    }
    if !explorer.craft_tree.recipes.is_empty() {
        lines.push(format!("Crafting recipes: {}", explorer.craft_tree.recipes.len()));
        for recipe in &explorer.craft_tree.recipes {
            let ing_list: Vec<String> = recipe
                .ingredients
                .iter()
                .map(|i| format!("{}x {}", i.qty_needed, i.item.name))
                .collect();
            let station = recipe.station.as_deref().unwrap_or("Inventory");
            let bp = if recipe.require_blueprint { " [BP]" } else { "" };
            lines.push(format!(
                "  - {}x via {}{}: {}",
                recipe.result_qty,
                station,
                bp,
                ing_list.join(", ")
            ));
        }
    }
    if !explorer.active_paths_to_goals.is_empty() {
        lines.push("Active paths to current duo goals:".to_owned());
        for path in explorer.active_paths_to_goals.iter().take(5) {
            lines.push(format!("  - {} (for {})", path.summary, path.goal_labels.join(", ")));
        }
    }
    if !explorer.salvage_sources.is_empty() {
        lines.push(format!(
            "Can be obtained by recycling/salvaging {} item(s); top sources: {}",
            explorer.salvage_sources.len(),
            explorer
                .salvage_sources
                .iter()
                .take(8)
                .map(|s| s.source_item.name.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }

    Ok(tool_ok(
        lines.join("\n"),
        serde_json::to_value(&explorer).unwrap_or_else(|_| json!({})),
    ))
}

#[derive(Deserialize)]
struct ListWorkshopUpgradesArgs {
    #[serde(default)]
    station: Option<String>,
    #[serde(default)]
    only_untracked: Option<bool>,
}

async fn tool_list_workshop_upgrades(arguments: Value) -> laravel::Result<Value> {
    let args: ListWorkshopUpgradesArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => {
            return Ok(tool_error(
                format!("Invalid list_workshop_upgrades arguments: {err}"),
                None,
            ));
        }
    };

    let graph = catalog::load_catalog_graph().await?;
    let tracker = catalog::load_tracker_snapshot().await?;

    let mut inventory_totals: HashMap<i64, i32> = HashMap::new();
    for row in &tracker.inventory {
        *inventory_totals.entry(row.item_id).or_insert(0) += row.quantity.max(0);
    }

    let mut upgrade_goals: HashMap<i64, &NeedGoal> = HashMap::new();
    for goal in &tracker.goals {
        if goal.goal_type == "upgrade"
            && let Some(uid) = goal.workshop_upgrade_id
        {
            let replace = match upgrade_goals.get(&uid) {
                None => true,
                Some(existing) => existing.completed && !goal.completed,
            };
            if replace {
                upgrade_goals.insert(uid, goal);
            }
        }
    }

    let station_filter = args.station.as_deref().map(str::trim).unwrap_or("");
    let station_slug_filter = catalog::slugify(station_filter);
    let only_untracked = args.only_untracked.unwrap_or(false);

    let mut upgrades_json = Vec::new();
    let mut lines = Vec::new();
    let mut stations_seen = HashSet::new();

    for upgrade in &graph.upgrades {
        if !station_filter.is_empty()
            && !upgrade
                .station
                .to_ascii_lowercase()
                .contains(&station_filter.to_ascii_lowercase())
            && !upgrade.station_slug.contains(&station_slug_filter)
        {
            continue;
        }

        let tracked_goal = upgrade_goals.get(&upgrade.id).copied();
        let tracked = tracked_goal.is_some_and(|g| !g.completed);
        let completed = tracked_goal.is_some_and(|g| g.completed);

        if only_untracked && (tracked || completed) {
            continue;
        }

        stations_seen.insert(upgrade.station.clone());

        let mut req_rows = Vec::new();
        let mut req_parts = Vec::new();
        let mut ready_to_complete = true;

        for req in &upgrade.requirements.0 {
            let item = graph.item_by_slug(&req.item_slug);
            let have_qty = item.and_then(|i| inventory_totals.get(&i.id).copied()).unwrap_or(0);
            let remaining_qty = (req.qty - have_qty).max(0);
            if remaining_qty > 0 {
                ready_to_complete = false;
            }
            let item_name = item.map(|i| i.name.as_str()).unwrap_or(req.item_slug.as_str());
            req_parts.push(format!("{have_qty}/{} {item_name}", req.qty));
            req_rows.push(json!({
                "item_slug": req.item_slug,
                "item_name": item_name,
                "needed_qty": req.qty,
                "have_qty": have_qty,
                "remaining_qty": remaining_qty,
            }));
        }

        let status_tag = if completed {
            "DONE"
        } else if tracked && ready_to_complete {
            "TRACKED • READY"
        } else if tracked {
            "TRACKED"
        } else if ready_to_complete {
            "READY"
        } else {
            "untracked"
        };

        lines.push(format!(
            "- {} Lv {} [{}]: {}",
            upgrade.station,
            upgrade.level,
            status_tag,
            req_parts.join(", ")
        ));

        upgrades_json.push(json!({
            "id": upgrade.id,
            "station": upgrade.station,
            "station_slug": upgrade.station_slug,
            "level": upgrade.level,
            "station_image_url": upgrade.station_image_url,
            "tracked": tracked,
            "tracked_goal_id": tracked_goal.map(|g| g.id),
            "completed": completed,
            "ready_to_complete": ready_to_complete,
            "requirements": req_rows,
        }));
    }

    let header = format!(
        "Workshop upgrades ({} entries across {} station(s)):",
        upgrades_json.len(),
        stations_seen.len()
    );
    lines.insert(0, header);

    Ok(tool_ok(
        lines.join("\n"),
        json!({
            "stations_count": stations_seen.len(),
            "upgrade_count": upgrades_json.len(),
            "upgrades": upgrades_json,
        }),
    ))
}

#[derive(Deserialize)]
struct GetTrackerStateArgs {
    #[serde(default)]
    include_completed: Option<bool>,
    #[serde(default)]
    owner: Option<String>,
}

async fn tool_get_tracker_state(arguments: Value) -> laravel::Result<Value> {
    let args: GetTrackerStateArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid get_tracker_state arguments: {err}"), None)),
    };

    let owner_filter = match normalize_optional_owner(args.owner.as_deref()) {
        Ok(owner) => owner,
        Err(msg) => return Ok(tool_error(msg, None)),
    };
    let include_completed = args.include_completed.unwrap_or(true);

    let graph = catalog::load_catalog_graph().await?;
    let tracker = catalog::load_tracker_snapshot().await?;

    let mut inventory_rows = Vec::new();
    for row in &tracker.inventory {
        if let Some(ref owner) = owner_filter
            && row.owner != *owner
        {
            continue;
        }
        let Some(item) = graph.item_by_id(row.item_id) else {
            continue;
        };
        inventory_rows.push(json!({
            "id": row.id,
            "item_slug": item.slug,
            "item_name": item.name,
            "rarity": item.rarity,
            "item_type": item.item_type,
            "owner": row.owner,
            "quantity": row.quantity,
            "notes": row.notes,
        }));
    }

    let mut active_goals = Vec::new();
    let mut completed_goals = Vec::new();
    for goal in &tracker.goals {
        if let Some(ref owner) = owner_filter
            && goal.owner != *owner
        {
            continue;
        }
        let goal_json = serialize_goal_row(&graph, goal);
        if goal.completed {
            if include_completed {
                completed_goals.push(goal_json);
            }
        } else {
            active_goals.push(goal_json);
        }
    }

    let mut excluded_rows = Vec::new();
    for ex in &tracker.excluded {
        let Some(item) = graph.item_by_id(ex.item_id) else {
            continue;
        };
        excluded_rows.push(json!({
            "id": ex.id,
            "item_slug": item.slug,
            "item_name": item.name,
            "reason": ex.reason,
        }));
    }

    let mut lines = vec![format!(
        "Squad: {} & {} | Speranza Recycling: {} | Topside Salvaging: {} | Max Craft Depth: {}",
        tracker.settings.raider_one_name,
        tracker.settings.raider_two_name,
        tracker.settings.allow_speranza_recycling,
        tracker.settings.allow_topside_salvaging,
        tracker.settings.max_craft_depth,
    )];
    lines.push(format!(
        "Active goals: {} | Completed goals: {} | Stash entries: {} | Excluded items: {}",
        active_goals.len(),
        completed_goals.len(),
        inventory_rows.len(),
        excluded_rows.len()
    ));

    if !active_goals.is_empty() {
        lines.push("Active Needs:".to_owned());
        for g in &active_goals {
            lines.push(format!(
                "  - #{} {} (qty {}, {}, {}, owner: {})",
                g["id"],
                g["label"].as_str().unwrap_or("Goal"),
                g["quantity"],
                g["category"].as_str().unwrap_or(""),
                g["priority"].as_str().unwrap_or(""),
                g["owner"].as_str().unwrap_or(""),
            ));
        }
    }
    if !inventory_rows.is_empty() {
        lines.push("Stash (What We Have):".to_owned());
        for inv in inventory_rows.iter().take(40) {
            lines.push(format!(
                "  - {}x {} ({})",
                inv["quantity"],
                inv["item_name"].as_str().unwrap_or(""),
                inv["owner"].as_str().unwrap_or("shared"),
            ));
        }
        if inventory_rows.len() > 40 {
            lines.push(format!("  ... and {} more stash entries", inventory_rows.len() - 40));
        }
    }
    if !excluded_rows.is_empty() {
        lines.push("Excluded (Do Not Need):".to_owned());
        for ex in &excluded_rows {
            let reason = ex["reason"].as_str().map(|r| format!(" — {r}")).unwrap_or_default();
            lines.push(format!("  - {}{}", ex["item_name"].as_str().unwrap_or(""), reason));
        }
    }

    Ok(tool_ok(
        lines.join("\n"),
        json!({
            "squad_settings": tracker.settings,
            "inventory": inventory_rows,
            "active_goals": active_goals,
            "completed_goals": completed_goals,
            "excluded_items": excluded_rows,
        }),
    ))
}

#[derive(Deserialize)]
struct GetTopsideLootPlanArgs {
    #[serde(default)]
    owner: Option<String>,
    #[serde(default)]
    location: Option<String>,
    #[serde(default)]
    limit: Option<usize>,
}

async fn tool_get_topside_loot_plan(arguments: Value) -> laravel::Result<Value> {
    let args: GetTopsideLootPlanArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => {
            return Ok(tool_error(
                format!("Invalid get_topside_loot_plan arguments: {err}"),
                None,
            ));
        }
    };

    let owner_filter = match normalize_optional_owner(args.owner.as_deref()) {
        Ok(owner) => owner,
        Err(msg) => return Ok(tool_error(msg, None)),
    };
    let limit = args.limit.unwrap_or(50).clamp(1, 200);
    let location_filter = args.location.as_deref().map(str::trim).filter(|s| !s.is_empty());

    let graph = catalog::load_catalog_graph().await?;
    let tracker = catalog::load_tracker_snapshot().await?;
    let mut plan = loot_planner::compute_loot_plan(&graph, &tracker, owner_filter.as_deref());

    if let Some(loc) = location_filter {
        plan.topside_targets
            .retain(|t| t.item.locations.iter().any(|l| l.eq_ignore_ascii_case(loc)));
    }

    let total_topside_targets = plan.topside_targets.len();
    plan.topside_targets.truncate(limit);

    let mut lines = vec![format!(
        "Topside Loot Plan — {} active goal(s), {} direct need(s), {} ready stash action(s), {} topside target(s) (showing {})",
        plan.stats.active_goal_count,
        plan.stats.direct_need_count,
        plan.stats.stash_action_count,
        total_topside_targets,
        plan.topside_targets.len(),
    )];

    if !plan.direct_needs.is_empty() {
        lines.push("\nDirect Remaining Needs:".to_owned());
        for need in &plan.direct_needs {
            if need.remaining_qty > 0 && !need.excluded {
                lines.push(format!(
                    "- {} — have {}/{} (need {} more) [{} | {}]",
                    need.item.name,
                    need.have_qty,
                    need.required_qty,
                    need.remaining_qty,
                    need.highest_priority,
                    need.goal_labels.join(", ")
                ));
            }
        }
    }

    if !plan.stash_actions.is_empty() {
        lines.push("\nReady in Speranza Stash (Act Now):".to_owned());
        for action in &plan.stash_actions {
            lines.push(format!("- [{}] {}", action.action_kind, action.description));
        }
    }

    if !plan.topside_targets.is_empty() {
        lines.push("\nTopside Shopping List (Direct + Craft + Salvage/Recycle):".to_owned());
        for target in &plan.topside_targets {
            let top_path = target
                .paths
                .first()
                .map(|p| format!(" -> {}", p.summary))
                .unwrap_or_default();
            let locs = if target.item.locations.is_empty() {
                String::new()
            } else {
                format!(" [{}]", target.item.locations.join(", "))
            };
            lines.push(format!(
                "- [{}] {}{}{} (have {}, goals: {})",
                action_label(target.best_action),
                target.item.name,
                locs,
                top_path,
                target.have_qty,
                target.goal_labels.join(", "),
            ));
        }
    } else if plan.stats.active_goal_count == 0 {
        lines.push("No active goals tracked yet. Use upsert_needs to add workshop upgrades or items.".to_owned());
    }

    if !plan.map_recommendations.is_empty() {
        lines.push("\nRecommended Raid Maps (Best Drops):".to_owned());
        for (idx, rec) in plan.map_recommendations.iter().take(4).enumerate() {
            let pois: Vec<String> = rec
                .top_pois
                .iter()
                .take(4)
                .map(|p| format!("{} [{}]", p.name, p.loot_tier.to_uppercase()))
                .collect();
            let zones = if rec.top_zones.is_empty() {
                String::new()
            } else {
                format!(" | Zones: {}", rec.top_zones.join(", "))
            };
            lines.push(format!(
                "{}. {} (score {}, {} targets, {} direct){} — Top POIs: {}",
                idx + 1,
                rec.map_name,
                rec.score,
                rec.matched_target_count,
                rec.direct_need_count,
                zones,
                pois.join(", ")
            ));
        }
    }

    let mut structured = serde_json::to_value(&plan).unwrap_or_else(|_| json!({}));
    if let Some(map) = structured.as_object_mut() {
        map.insert("location_filter".to_owned(), json!(location_filter));
        map.insert("total_topside_targets".to_owned(), json!(total_topside_targets));
    }

    Ok(tool_ok(lines.join("\n"), structured))
}

#[derive(Deserialize)]
struct CheckTopsideItemsArgs {
    items: Vec<String>,
}

async fn tool_check_topside_items(arguments: Value) -> laravel::Result<Value> {
    let args: CheckTopsideItemsArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => {
            return Ok(tool_error(
                format!("Invalid check_topside_items arguments: {err}"),
                None,
            ));
        }
    };

    let cleaned: Vec<String> = args
        .items
        .into_iter()
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty())
        .collect();

    if cleaned.is_empty() {
        return Ok(tool_error(
            "Parameter \"items\" must contain at least one item name or slug.",
            None,
        ));
    }

    let graph = catalog::load_catalog_graph().await?;
    let tracker = catalog::load_tracker_snapshot().await?;
    let verdicts = loot_planner::evaluate_topside_items(&graph, &tracker, &cleaned);

    let mut lines = vec![format!("Topside Loot Check ({} item(s)):", verdicts.len())];
    for v in &verdicts {
        if !v.matched {
            let suggestions = suggest_items(&graph, &v.query);
            let hint = if suggestions.is_empty() {
                String::new()
            } else {
                format!(" (did you mean: {}?)", suggestions.join(", "))
            };
            lines.push(format!("- [UNMATCHED] \"{}\"{}", v.query, hint));
            continue;
        }
        let name = v.item.as_ref().map(|i| i.name.as_str()).unwrap_or(v.query.as_str());
        let mut line = format!("- [{}] {} — {}", action_label(v.verdict), name, v.reason);
        if let Some(ref note) = v.recycle_vs_salvage_note {
            line.push_str(&format!(" | Note: {note}"));
        }
        if let Some(first_path) = v.paths.first() {
            line.push_str(&format!(" | Path: {}", first_path.summary));
        }
        lines.push(line);
    }

    Ok(tool_ok(
        lines.join("\n"),
        json!({
            "count": verdicts.len(),
            "verdicts": verdicts,
        }),
    ))
}

#[derive(Deserialize)]
struct GetMapGuideArgs {
    #[serde(default)]
    map: Option<String>,
    #[serde(default)]
    item: Option<String>,
    #[serde(default)]
    zone: Option<String>,
    #[serde(default)]
    owner: Option<String>,
}

async fn tool_get_map_guide(arguments: Value) -> laravel::Result<Value> {
    let args: GetMapGuideArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid get_map_guide arguments: {err}"), None)),
    };

    let owner_filter = match normalize_optional_owner(args.owner.as_deref()) {
        Ok(owner) => owner,
        Err(msg) => return Ok(tool_error(msg, None)),
    };

    let graph = catalog::load_catalog_graph().await?;
    let tracker = catalog::load_tracker_snapshot().await?;
    let plan = loot_planner::compute_loot_plan(&graph, &tracker, owner_filter.as_deref());

    let highlight_item_record = if let Some(raw_item) = args.item.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let Some(found) = graph
            .item_by_slug(raw_item)
            .or_else(|| graph.find_item_by_query(raw_item))
        else {
            let suggestions = suggest_items(&graph, raw_item);
            return Ok(tool_error(
                format!("Could not find ARC Raiders item matching \"{raw_item}\"."),
                Some(json!({ "query": raw_item, "suggestions": suggestions })),
            ));
        };
        Some(found)
    } else {
        None
    };

    let requested_map = if let Some(raw_map) = args.map.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let Some(found) = graph.map_by_slug(raw_map).or_else(|| graph.find_map_by_query(raw_map)) else {
            let available: Vec<String> = graph
                .maps
                .iter()
                .map(|m| format!("{} (`{}`)", m.name, m.slug))
                .collect();
            return Ok(tool_error(
                format!("Could not find ARC Raiders map matching \"{raw_map}\"."),
                Some(json!({ "query": raw_map, "available_maps": available })),
            ));
        };
        Some(found)
    } else {
        None
    };

    let zone_filter = args.zone.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let highlight_item = highlight_item_record.map(loot_planner::build_map_highlight_item);

    let mut maps = loot_planner::build_maps_page_data(&graph, &plan, highlight_item_record);

    if let Some(target_map) = requested_map {
        maps.retain(|m| m.slug == target_map.slug);
    }

    if let Some(zone) = zone_filter {
        for map in &mut maps {
            map.pois
                .retain(|poi| poi.loot_zones.iter().any(|z| z.eq_ignore_ascii_case(zone)));
        }
        if requested_map.is_none() {
            maps.retain(|m| !m.pois.is_empty());
        }
    }

    let mut lines = Vec::new();
    if let Some(ref hi) = highlight_item {
        lines.push(format!("Map & Finding Guide for {} (`{}`)", hi.item.name, hi.item.slug));
        if !hi.matched_zones.is_empty() {
            lines.push(format!("Loot Zones: {}", hi.matched_zones.join(", ")));
        }
        if !hi.finding_data.arc_sources.is_empty() {
            lines.push(format!("ARC Drops: {}", hi.finding_data.arc_sources.join(", ")));
        }
        if !hi.finding_data.container_sources.is_empty() {
            lines.push(format!(
                "Best Containers: {}",
                hi.finding_data.container_sources.join(", ")
            ));
        }
        if let Some(ref guide) = hi.finding_data.wiki_guide
            && !guide.trim().is_empty()
        {
            lines.push(format!("Wiki Guide: {}", guide.trim()));
        }
    } else {
        lines.push(format!(
            "ARC Raiders Tactical Map Guide ({} map(s), {} active topside target(s))",
            maps.len(),
            plan.stats.topside_target_count
        ));
    }

    for (idx, map) in maps.iter().enumerate() {
        let dyn_tag = if map.is_dynamic_loot { " | DYNAMIC LOOT" } else { "" };
        lines.push(format!(
            "\n{}. {} (`{}`) — Diff {}/5, {}m{} | Active plan: {} target(s), {} direct need(s)",
            idx + 1,
            map.name,
            map.slug,
            map.difficulty,
            map.raid_minutes,
            dyn_tag,
            map.matched_target_count,
            map.direct_need_count
        ));

        let mut shown_pois = 0usize;
        for poi in &map.pois {
            if highlight_item.is_some() && !poi.highlight_match {
                continue;
            }
            if requested_map.is_none() && shown_pois >= 6 {
                break;
            }
            shown_pois += 1;

            let zones = if poi.loot_zones.is_empty() {
                String::new()
            } else {
                format!(" [{}]", poi.loot_zones.join(", "))
            };
            let key = poi
                .key_or_puzzle
                .as_deref()
                .map(|k| format!(" | Key/Puzzle: {k}"))
                .unwrap_or_default();
            let callout = poi
                .highlight_callout
                .as_deref()
                .map(|c| format!(" | WIKI CALLOUT: {c}"))
                .unwrap_or_default();
            let active_hits = if poi.matched_items.is_empty() {
                String::new()
            } else {
                let sample: Vec<&str> = poi.matched_items.iter().take(4).map(|m| m.item.name.as_str()).collect();
                format!(" | Active goals ({}): {}", poi.matched_items.len(), sample.join(", "))
            };

            lines.push(format!(
                "  - {} ({}, {}){}{}{}{}",
                poi.name,
                poi.loot_tier.to_uppercase(),
                poi.layer,
                zones,
                key,
                callout,
                active_hits
            ));
        }

        if shown_pois == 0 && highlight_item.is_some() {
            lines.push("  - No matching POIs on this map.".to_owned());
        }
    }

    Ok(tool_ok(
        lines.join("\n"),
        json!({
            "maps": maps,
            "highlight_item": highlight_item,
            "zone_filter": zone_filter,
            "owner_filter": owner_filter,
            "zone_icons": catalog::zone_icons(),
        }),
    ))
}

#[derive(Deserialize)]
struct SyncInventoryEntry {
    item: String,
    quantity: i32,
    #[serde(default)]
    owner: Option<String>,
    #[serde(default)]
    notes: Option<String>,
}

#[derive(Deserialize)]
struct SyncInventoryArgs {
    items: Vec<SyncInventoryEntry>,
    #[serde(default)]
    mode: Option<String>,
    #[serde(default)]
    owner: Option<String>,
    #[serde(default)]
    replace_all: Option<bool>,
}

async fn tool_sync_inventory(arguments: Value) -> laravel::Result<Value> {
    let args: SyncInventoryArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid sync_inventory arguments: {err}"), None)),
    };

    let mode = args.mode.as_deref().unwrap_or("set").trim().to_ascii_lowercase();
    if mode != "set" && mode != "delta" {
        return Ok(tool_error(
            format!("Invalid mode \"{mode}\". Expected \"set\" or \"delta\"."),
            None,
        ));
    }

    let default_owner = match normalize_owner(args.owner.as_deref()) {
        Ok(owner) => owner,
        Err(msg) => return Ok(tool_error(msg, None)),
    };
    let replace_all = args.replace_all.unwrap_or(false);

    let graph = catalog::load_catalog_graph().await?;

    let mut updated = Vec::new();
    let mut removed = Vec::new();
    let mut unresolved = Vec::new();
    let mut kept_by_owner: HashMap<String, HashSet<i64>> = HashMap::new();

    if replace_all && args.items.is_empty() {
        kept_by_owner.entry(default_owner.clone()).or_default();
    }

    for entry in args.items {
        let entry_owner = match entry.owner.as_deref() {
            Some(raw) => match normalize_owner(Some(raw)) {
                Ok(owner) => owner,
                Err(msg) => return Ok(tool_error(msg, None)),
            },
            None => default_owner.clone(),
        };

        let query = entry.item.trim();
        let Some(item) = graph.find_item_by_query(query) else {
            unresolved.push(json!({
                "query": entry.item,
                "suggestions": suggest_items(&graph, query),
            }));
            continue;
        };

        let existing = InventoryItem::query()
            .filter(InventoryItem::item_id.eq(item.id) & InventoryItem::owner.eq(&entry_owner))
            .first()
            .await?;

        let previous_qty = existing.as_ref().map(|r| r.quantity).unwrap_or(0);
        let new_qty = if mode == "delta" {
            previous_qty.saturating_add(entry.quantity)
        } else {
            entry.quantity
        };

        if new_qty <= 0 {
            if let Some(row) = existing {
                row.delete().await?;
            }
            removed.push(json!({
                "item_slug": item.slug,
                "item_name": item.name,
                "owner": entry_owner,
                "previous_qty": previous_qty,
                "quantity": 0,
            }));
        } else {
            kept_by_owner.entry(entry_owner.clone()).or_default().insert(item.id);
            let cleaned_notes = normalize_optional_text(entry.notes);

            if let Some(mut row) = existing {
                let next_notes = cleaned_notes.or_else(|| row.notes.clone());
                update!(row {
                    quantity: new_qty,
                    notes: next_notes,
                })
                .await?;
                updated.push(json!({
                    "action": "updated",
                    "id": row.id,
                    "item_slug": item.slug,
                    "item_name": item.name,
                    "owner": entry_owner,
                    "previous_qty": previous_qty,
                    "quantity": row.quantity,
                }));
            } else {
                let created = create!(InventoryItem {
                    item_id: item.id,
                    owner: entry_owner.clone(),
                    quantity: new_qty,
                    notes: cleaned_notes,
                })
                .await?;
                updated.push(json!({
                    "action": "created",
                    "id": created.id,
                    "item_slug": item.slug,
                    "item_name": item.name,
                    "owner": entry_owner,
                    "previous_qty": 0,
                    "quantity": created.quantity,
                }));
            }
        }
    }

    let mut cleared_count = 0usize;
    if replace_all {
        if kept_by_owner.is_empty() {
            kept_by_owner.entry(default_owner.clone()).or_default();
        }
        for (owner, kept_ids) in &kept_by_owner {
            let owner_rows = InventoryItem::query()
                .filter(InventoryItem::owner.eq(owner))
                .get()
                .await?;
            for row in owner_rows {
                if !kept_ids.contains(&row.item_id) {
                    row.delete().await?;
                    cleared_count += 1;
                }
            }
        }
    }

    let mut lines = vec![format!(
        "Inventory sync ({mode}) complete: {} updated, {} removed, {} cleared by replace_all, {} unresolved.",
        updated.len(),
        removed.len(),
        cleared_count,
        unresolved.len(),
    )];
    for row in updated.iter().take(25) {
        lines.push(format!(
            "- {} ({}): {} -> {}",
            row["item_name"].as_str().unwrap_or(""),
            row["owner"].as_str().unwrap_or("shared"),
            row["previous_qty"],
            row["quantity"],
        ));
    }
    if !unresolved.is_empty() {
        let names: Vec<&str> = unresolved.iter().filter_map(|u| u["query"].as_str()).collect();
        lines.push(format!("Unresolved items: {}", names.join(", ")));
    }

    Ok(tool_ok(
        lines.join("\n"),
        json!({
            "mode": mode,
            "replace_all": replace_all,
            "updated": updated,
            "removed": removed,
            "cleared_count": cleared_count,
            "unresolved": unresolved,
        }),
    ))
}

#[derive(Deserialize)]
struct UpsertNeedItemEntry {
    item: String,
    #[serde(default)]
    quantity: Option<i32>,
    #[serde(default)]
    category: Option<String>,
    #[serde(default)]
    priority: Option<String>,
    #[serde(default)]
    owner: Option<String>,
    #[serde(default)]
    notes: Option<String>,
}

#[derive(Deserialize)]
struct UpsertNeedUpgradeEntry {
    station: String,
    level: i32,
    #[serde(default)]
    priority: Option<String>,
    #[serde(default)]
    owner: Option<String>,
    #[serde(default)]
    notes: Option<String>,
}

#[derive(Deserialize)]
struct UpsertNeedsArgs {
    #[serde(default)]
    items: Vec<UpsertNeedItemEntry>,
    #[serde(default)]
    upgrades: Vec<UpsertNeedUpgradeEntry>,
}

async fn tool_upsert_needs(arguments: Value) -> laravel::Result<Value> {
    let args: UpsertNeedsArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid upsert_needs arguments: {err}"), None)),
    };

    if args.items.is_empty() && args.upgrades.is_empty() {
        return Ok(tool_error(
            "Provide at least one entry in \"items\" or \"upgrades\".",
            None,
        ));
    }

    let graph = catalog::load_catalog_graph().await?;
    let mut upserted_goals = Vec::new();
    let mut unresolved = Vec::new();

    for entry in args.items {
        let owner = match normalize_owner(entry.owner.as_deref()) {
            Ok(o) => o,
            Err(msg) => return Ok(tool_error(msg, None)),
        };
        let priority = match normalize_priority(entry.priority.as_deref(), "normal") {
            Ok(p) => p,
            Err(msg) => return Ok(tool_error(msg, None)),
        };
        let quantity = entry.quantity.unwrap_or(1);
        if quantity <= 0 {
            return Ok(tool_error(
                format!("Goal quantity for \"{}\" must be >= 1 (got {quantity}).", entry.item),
                None,
            ));
        }

        let query = entry.item.trim();
        let Some(item) = graph.find_item_by_query(query) else {
            unresolved.push(json!({
                "kind": "item",
                "query": entry.item,
                "suggestions": suggest_items(&graph, query),
            }));
            continue;
        };

        let default_category = if item.is_weapon { "arms" } else { "play" };
        let category = match normalize_category(entry.category.as_deref(), default_category) {
            Ok(c) => c,
            Err(msg) => return Ok(tool_error(msg, None)),
        };
        let cleaned_notes = normalize_optional_text(entry.notes);

        let existing = NeedGoal::query()
            .filter(
                NeedGoal::goal_type.eq("item")
                    & NeedGoal::item_id.eq(item.id)
                    & NeedGoal::owner.eq(&owner)
                    & NeedGoal::completed.eq(false),
            )
            .first()
            .await?;

        let (action, goal) = if let Some(mut goal) = existing {
            let next_notes = cleaned_notes.or_else(|| goal.notes.clone());
            update!(goal {
                quantity: quantity,
                category: category.clone(),
                priority: priority.clone(),
                notes: next_notes,
            })
            .await?;
            ("updated", goal)
        } else {
            let goal = create!(NeedGoal {
                goal_type: "item",
                item_id: Some(item.id),
                workshop_upgrade_id: None,
                quantity: quantity,
                category: category.clone(),
                priority: priority.clone(),
                owner: owner.clone(),
                completed: false,
                notes: cleaned_notes,
            })
            .await?;
            ("created", goal)
        };

        upserted_goals.push(json!({
            "action": action,
            "goal": serialize_goal_row(&graph, &goal),
        }));
    }

    for entry in args.upgrades {
        let owner = match normalize_owner(entry.owner.as_deref()) {
            Ok(o) => o,
            Err(msg) => return Ok(tool_error(msg, None)),
        };
        let priority = match normalize_priority(entry.priority.as_deref(), "high") {
            Ok(p) => p,
            Err(msg) => return Ok(tool_error(msg, None)),
        };

        let Some(upgrade) = graph.find_upgrade_by_station_level(&entry.station, entry.level) else {
            let available: Vec<String> = graph
                .upgrades
                .iter()
                .map(|u| format!("{} Lv {}", u.station, u.level))
                .collect();
            unresolved.push(json!({
                "kind": "upgrade",
                "station": entry.station,
                "level": entry.level,
                "available_upgrades": available,
            }));
            continue;
        };

        let cleaned_notes = normalize_optional_text(entry.notes);
        let existing = NeedGoal::query()
            .filter(
                NeedGoal::goal_type.eq("upgrade")
                    & NeedGoal::workshop_upgrade_id.eq(upgrade.id)
                    & NeedGoal::owner.eq(&owner),
            )
            .first()
            .await?;

        let (action, goal) = if let Some(mut goal) = existing {
            let next_notes = cleaned_notes.or_else(|| goal.notes.clone());
            update!(goal {
                completed: false,
                category: "upgrade",
                priority: priority.clone(),
                notes: next_notes,
            })
            .await?;
            ("updated", goal)
        } else {
            let goal = create!(NeedGoal {
                goal_type: "upgrade",
                item_id: None,
                workshop_upgrade_id: Some(upgrade.id),
                quantity: 1,
                category: "upgrade",
                priority: priority.clone(),
                owner: owner.clone(),
                completed: false,
                notes: cleaned_notes,
            })
            .await?;
            ("created", goal)
        };

        upserted_goals.push(json!({
            "action": action,
            "goal": serialize_goal_row(&graph, &goal),
        }));
    }

    let mut lines = vec![format!(
        "Upserted {} goal(s) ({} unresolved).",
        upserted_goals.len(),
        unresolved.len()
    )];
    for entry in &upserted_goals {
        let g = &entry["goal"];
        lines.push(format!(
            "- [{}] #{} {} (qty {}, {}, {}, owner: {})",
            entry["action"].as_str().unwrap_or("saved"),
            g["id"],
            g["label"].as_str().unwrap_or("Goal"),
            g["quantity"],
            g["category"].as_str().unwrap_or(""),
            g["priority"].as_str().unwrap_or(""),
            g["owner"].as_str().unwrap_or(""),
        ));
    }

    Ok(tool_ok(
        lines.join("\n"),
        json!({
            "upserted_goals": upserted_goals,
            "unresolved": unresolved,
        }),
    ))
}

#[derive(Deserialize)]
struct UpgradeSelector {
    station: String,
    level: i32,
}

#[derive(Deserialize)]
struct RemoveNeedsArgs {
    #[serde(default)]
    goal_ids: Vec<i64>,
    #[serde(default)]
    items: Vec<String>,
    #[serde(default)]
    upgrades: Vec<UpgradeSelector>,
    #[serde(default)]
    owner: Option<String>,
    #[serde(default)]
    mark_completed: Option<bool>,
}

async fn tool_remove_needs(arguments: Value) -> laravel::Result<Value> {
    let args: RemoveNeedsArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid remove_needs arguments: {err}"), None)),
    };

    if args.goal_ids.is_empty() && args.items.is_empty() && args.upgrades.is_empty() {
        return Ok(tool_error(
            "Provide at least one of \"goal_ids\", \"items\", or \"upgrades\".",
            None,
        ));
    }

    let owner_filter = match normalize_optional_owner(args.owner.as_deref()) {
        Ok(o) => o,
        Err(msg) => return Ok(tool_error(msg, None)),
    };
    let mark_completed = args.mark_completed.unwrap_or(false);

    let graph = catalog::load_catalog_graph().await?;
    let all_goals = NeedGoal::query().order_by(NeedGoal::id.asc()).get().await?;

    let mut target_ids: HashSet<i64> = args.goal_ids.into_iter().collect();
    let mut unresolved = Vec::new();

    for query in &args.items {
        let trimmed = query.trim();
        let Some(item) = graph.find_item_by_query(trimmed) else {
            unresolved.push(json!({
                "kind": "item",
                "query": query,
                "suggestions": suggest_items(&graph, trimmed),
            }));
            continue;
        };
        for goal in &all_goals {
            if goal.goal_type == "item"
                && goal.item_id == Some(item.id)
                && owner_filter.as_ref().is_none_or(|o| goal.owner == *o)
            {
                target_ids.insert(goal.id);
            }
        }
    }

    for sel in &args.upgrades {
        let Some(upgrade) = graph.find_upgrade_by_station_level(&sel.station, sel.level) else {
            unresolved.push(json!({
                "kind": "upgrade",
                "station": sel.station,
                "level": sel.level,
            }));
            continue;
        };
        for goal in &all_goals {
            if goal.goal_type == "upgrade"
                && goal.workshop_upgrade_id == Some(upgrade.id)
                && owner_filter.as_ref().is_none_or(|o| goal.owner == *o)
            {
                target_ids.insert(goal.id);
            }
        }
    }

    let mut affected_goal_ids = Vec::new();
    let mut affected_labels = Vec::new();

    for mut goal in all_goals {
        if !target_ids.contains(&goal.id) {
            continue;
        }
        let label = goal_label(&graph, &goal);
        let id = goal.id;
        if mark_completed {
            update!(goal { completed: true }).await?;
        } else {
            goal.delete().await?;
        }
        affected_goal_ids.push(id);
        affected_labels.push(label);
    }

    let action = if mark_completed { "completed" } else { "deleted" };
    let text = if affected_goal_ids.is_empty() {
        format!("No matching goals were {action} ({} unresolved).", unresolved.len())
    } else {
        format!(
            "{} {} goal(s): {}",
            if mark_completed { "Marked completed" } else { "Deleted" },
            affected_goal_ids.len(),
            affected_labels.join(", ")
        )
    };

    Ok(tool_ok(
        text,
        json!({
            "action": action,
            "affected_count": affected_goal_ids.len(),
            "affected_goal_ids": affected_goal_ids,
            "affected_labels": affected_labels,
            "unresolved": unresolved,
        }),
    ))
}

#[derive(Deserialize)]
struct SetNotNeededArgs {
    items: Vec<String>,
    #[serde(default)]
    excluded: Option<bool>,
    #[serde(default)]
    reason: Option<String>,
}

async fn tool_set_not_needed(arguments: Value) -> laravel::Result<Value> {
    let args: SetNotNeededArgs = match serde_json::from_value(arguments) {
        Ok(parsed) => parsed,
        Err(err) => return Ok(tool_error(format!("Invalid set_not_needed arguments: {err}"), None)),
    };

    if args.items.is_empty() {
        return Ok(tool_error(
            "Parameter \"items\" must contain at least one item name or slug.",
            None,
        ));
    }

    let excluded = args.excluded.unwrap_or(true);
    let reason = normalize_optional_text(args.reason);
    let graph = catalog::load_catalog_graph().await?;

    let mut updated = Vec::new();
    let mut unresolved = Vec::new();

    for query in args.items {
        let trimmed = query.trim();
        let Some(item) = graph.find_item_by_query(trimmed) else {
            unresolved.push(json!({
                "query": query,
                "suggestions": suggest_items(&graph, trimmed),
            }));
            continue;
        };

        let existing = ExcludedItem::query()
            .filter(ExcludedItem::item_id.eq(item.id))
            .first()
            .await?;

        if excluded {
            if let Some(mut row) = existing {
                let next_reason = reason.clone().or_else(|| row.reason.clone());
                update!(row { reason: next_reason }).await?;
                updated.push(json!({
                    "action": "updated_exclusion",
                    "item_slug": item.slug,
                    "item_name": item.name,
                    "excluded": true,
                    "reason": row.reason,
                }));
            } else {
                let created = create!(ExcludedItem {
                    item_id: item.id,
                    reason: reason.clone(),
                })
                .await?;
                updated.push(json!({
                    "action": "excluded",
                    "item_slug": item.slug,
                    "item_name": item.name,
                    "excluded": true,
                    "reason": created.reason,
                }));
            }
        } else if let Some(row) = existing {
            row.delete().await?;
            updated.push(json!({
                "action": "unexcluded",
                "item_slug": item.slug,
                "item_name": item.name,
                "excluded": false,
            }));
        } else {
            updated.push(json!({
                "action": "not_excluded",
                "item_slug": item.slug,
                "item_name": item.name,
                "excluded": false,
            }));
        }
    }

    let summary_names: Vec<&str> = updated.iter().filter_map(|u| u["item_name"].as_str()).collect();
    let verb = if excluded {
        "Marked as Not Needed (excluded)"
    } else {
        "Cleared Not Needed exclusion for"
    };
    let text = format!(
        "{verb} {} item(s): {} ({} unresolved).",
        updated.len(),
        summary_names.join(", "),
        unresolved.len()
    );

    Ok(tool_ok(
        text,
        json!({
            "excluded": excluded,
            "updated": updated,
            "unresolved": unresolved,
        }),
    ))
}

fn tool_specs() -> Vec<ToolSpec> {
    vec![
        ToolSpec {
            name: "search_items",
            title: "Search ARC Raiders Items",
            description: "Search the ARC Raiders catalog by item name, slug, type, rarity, loot location, or weapons_only filter. Use this to resolve exact item names or discover loot sources.",
            read_only: true,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "Fuzzy search query (name or slug, e.g. 'ferro', 'metal parts', 'dog collar')." },
                    "item_type": { "type": "string", "description": "Filter by item type (e.g. 'Recyclable', 'Topside Material', 'Refined Material', 'Weapon', 'Mods', 'Quick Use')." },
                    "rarity": { "type": "string", "description": "Filter by rarity ('Common', 'Uncommon', 'Rare', 'Epic', 'Legendary')." },
                    "location": { "type": "string", "description": "Filter by topside loot location (e.g. 'Industrial', 'Mechanical', 'Electrical', 'Medical', 'ARC', 'Residential', 'Security')." },
                    "weapons_only": { "type": "boolean", "description": "If true, only return weapons and tiered weapon variants." },
                    "limit": { "type": "integer", "minimum": 1, "maximum": 100, "default": 20, "description": "Maximum number of items to return (default 20)." }
                }
            }),
        },
        ToolSpec {
            name: "get_item_details",
            title: "Get Item Craft, Salvage & Finding Details",
            description: "Inspect full details for a single ARC Raiders item: stash count, active goal verdict, wiki finding data (ARC enemy drops, containers, traders, wiki guide), ranked map & POI recommendations, multi-level crafting tree, Speranza recycling vs Topside salvaging outputs, reverse salvage sources, and which recipes or workshop upgrades use it.",
            read_only: true,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "item": { "type": "string", "description": "Item name or slug (e.g. 'Ferro IV', 'Mechanical Components', 'dog-collar')." }
                },
                "required": ["item"]
            }),
        },
        ToolSpec {
            name: "list_workshop_upgrades",
            title: "List Workshop Station Upgrades",
            description: "List all 8 ARC Raiders hideout/workshop stations and their upgrade levels (Scrappy, Gunsmith, Gear Bench, Medical Lab, Explosives Station, Utility Station, Refiner, Research Station) with required materials, current stash progress, and tracked status.",
            read_only: true,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "station": { "type": "string", "description": "Optional station name or slug filter (e.g. 'Gunsmith', 'Scrappy')." },
                    "only_untracked": { "type": "boolean", "description": "If true, return only upgrades not yet tracked or completed." }
                }
            }),
        },
        ToolSpec {
            name: "get_tracker_state",
            title: "Get Duo Tracker State",
            description: "Return the duo's current squad settings, stash inventory ('what we have'), active and completed goals ('what we need'), and excluded items ('what we do not need').",
            read_only: true,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "include_completed": { "type": "boolean", "default": true, "description": "Include completed goals in the response." },
                    "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "description": "Optional owner filter." }
                }
            }),
        },
        ToolSpec {
            name: "get_topside_loot_plan",
            title: "Get Topside Loot, Craft & Raid Map Plan",
            description: "Compute the full multi-level ARC Raiders topside shopping list from active goals minus current stash. Returns direct remaining needs, ready-in-stash actions (craft now / recycle in Speranza), ranked raid map recommendations with High/Medium POIs, and every topside item that helps via direct pickup, crafting chains, Speranza recycling, or Topside salvaging.",
            read_only: true,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "description": "Optional filter to plan for a specific Raider or shared goals." },
                    "location": { "type": "string", "description": "Optional topside loot zone filter (e.g. 'Industrial', 'Mechanical', 'Medical', 'Electrical')." },
                    "limit": { "type": "integer", "minimum": 1, "maximum": 200, "default": 50, "description": "Maximum number of topside target items to return (default 50)." }
                }
            }),
        },
        ToolSpec {
            name: "check_topside_items",
            title: "Check Topside Raid Items",
            description: "Use this when the user asks about specific items spotted topside or uploads a raid loot/container screenshot. Evaluates a list of item names and returns instant verdicts (keep_direct, keep_for_recycle, salvage_topside, craft_ingredient, excluded, safe_to_skip), recycle-vs-salvage advice, and exact goal paths.",
            read_only: true,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": { "type": "string" },
                        "minItems": 1,
                        "description": "List of ARC Raiders item names or slugs to evaluate."
                    }
                },
                "required": ["items"]
            }),
        },
        ToolSpec {
            name: "get_map_guide",
            title: "Get Tactical Map & POI Finding Guide",
            description: "Return ranked ARC Raiders maps, High/Medium/Standard/Dynamic loot POIs, key/puzzle requirements, official loot zone icons, wiki finding callouts, and which active duo needed items drop at each POI. Filter optionally by map, item, loot zone, or owner.",
            read_only: true,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "map": { "type": "string", "description": "Optional map name or slug (e.g. 'Dam Battlegrounds', 'buried-city', 'stella-montis', 'pendola-pass')." },
                    "item": { "type": "string", "description": "Optional item name or slug to highlight matching POIs, ARC enemy drops, containers, and wiki finding callouts." },
                    "zone": { "type": "string", "description": "Optional official loot zone filter (e.g. 'Industrial', 'Mechanical', 'Medical', 'Electrical', 'Nature', 'Exodus')." },
                    "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "description": "Optional owner filter for active duo goal overlays." }
                }
            }),
        },
        ToolSpec {
            name: "sync_inventory",
            title: "Sync Stash Inventory (What We Have)",
            description: "Bulk add, set, increment, or clear items in the duo's Speranza stash. Ideal for syncing a screenshot of the stash or updating loot after extraction. Fuzzy-matches item names, deletes entries when quantity <= 0, and reports any unresolved names.",
            read_only: false,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "description": "Items and quantities to sync.",
                        "items": {
                            "type": "object",
                            "properties": {
                                "item": { "type": "string", "description": "Item name or slug." },
                                "quantity": { "type": "integer", "description": "Absolute count (mode='set') or signed delta (mode='delta'). <= 0 removes the entry." },
                                "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "description": "Optional owner override for this row." },
                                "notes": { "type": "string", "description": "Optional note." }
                            },
                            "required": ["item", "quantity"]
                        }
                    },
                    "mode": { "type": "string", "enum": ["set", "delta"], "default": "set", "description": "'set' sets exact quantity; 'delta' adds/subtracts from current quantity." },
                    "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "default": "shared", "description": "Default owner for rows without an explicit owner." },
                    "replace_all": { "type": "boolean", "default": false, "description": "If true, removes omitted stash items for the touched owner(s) so the stash matches the screenshot exactly." }
                },
                "required": ["items"]
            }),
        },
        ToolSpec {
            name: "upsert_needs",
            title: "Add or Update Needed Goals",
            description: "Bulk add or update ARC Raiders goals ('what we need') for items/weapons/consumables and workshop station upgrades. Ideal when the user uploads a screenshot of workshop upgrade requirements or lists gear they want to craft.",
            read_only: false,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "description": "Item goals to track (weapons, components, consumables, quest items).",
                        "items": {
                            "type": "object",
                            "properties": {
                                "item": { "type": "string", "description": "Item name or slug (e.g. 'Ferro IV', 'Mechanical Components')." },
                                "quantity": { "type": "integer", "minimum": 1, "default": 1, "description": "Target quantity needed." },
                                "category": { "type": "string", "enum": ["upgrade", "arms", "play", "quest"], "description": "Goal category (defaults to 'arms' for weapons, else 'play')." },
                                "priority": { "type": "string", "enum": ["high", "normal", "low"], "default": "normal" },
                                "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "default": "shared" },
                                "notes": { "type": "string" }
                            },
                            "required": ["item"]
                        }
                    },
                    "upgrades": {
                        "type": "array",
                        "description": "Workshop station upgrades to track (expands automatically into all required items).",
                        "items": {
                            "type": "object",
                            "properties": {
                                "station": { "type": "string", "description": "Station name or slug (e.g. 'Gunsmith', 'Scrappy', 'Medical Lab')." },
                                "level": { "type": "integer", "minimum": 1, "description": "Target station level (e.g. 2, 3, 4, 5)." },
                                "priority": { "type": "string", "enum": ["high", "normal", "low"], "default": "high" },
                                "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "default": "shared" },
                                "notes": { "type": "string" }
                            },
                            "required": ["station", "level"]
                        }
                    }
                }
            }),
        },
        ToolSpec {
            name: "remove_needs",
            title: "Remove or Complete Needed Goals",
            description: "Delete tracked goals or mark them completed by goal ID, item name, or workshop station + level.",
            read_only: false,
            destructive: true,
            idempotent: false,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "goal_ids": { "type": "array", "items": { "type": "integer" }, "description": "Specific goal IDs to remove or complete." },
                    "items": { "type": "array", "items": { "type": "string" }, "description": "Item names/slugs whose goals should be removed or completed." },
                    "upgrades": {
                        "type": "array",
                        "description": "Workshop station upgrades to remove or complete.",
                        "items": {
                            "type": "object",
                            "properties": {
                                "station": { "type": "string" },
                                "level": { "type": "integer" }
                            },
                            "required": ["station", "level"]
                        }
                    },
                    "owner": { "type": "string", "enum": ["shared", "raider_1", "raider_2"], "description": "Optional owner filter when matching by items or upgrades." },
                    "mark_completed": { "type": "boolean", "default": false, "description": "If true, marks goals completed instead of deleting them." }
                }
            }),
        },
        ToolSpec {
            name: "set_not_needed",
            title: "Mark Items as Not Needed / Excluded",
            description: "Bulk mark or unmark ARC Raiders items as 'Not Needed / Excluded' so they are suppressed from topside loot recommendations and flagged as excluded in raid checks.",
            read_only: false,
            destructive: false,
            idempotent: true,
            input_schema: json!({
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": { "type": "string" },
                        "minItems": 1,
                        "description": "Item names or slugs to exclude or unexclude."
                    },
                    "excluded": { "type": "boolean", "default": true, "description": "True to exclude (Not Needed); false to remove the exclusion." },
                    "reason": { "type": "string", "description": "Optional reason why the duo does not need this item." }
                },
                "required": ["items"]
            }),
        },
    ]
}

fn server_info_value() -> Value {
    json!({
        "name": SERVER_NAME,
        "version": SERVER_VERSION,
    })
}

fn response_version(protocol_header: Option<&str>, is_modern: bool) -> Option<String> {
    if is_modern {
        return Some(MODERN_PROTOCOL_VERSION.to_owned());
    }
    protocol_header
        .filter(|v| SUPPORTED_VERSIONS.contains(v))
        .map(str::to_owned)
}

fn jsonrpc_result(id: Value, result: Value) -> Value {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": result,
    })
}

fn jsonrpc_error(id: Value, code: i32, message: impl Into<String>, data: Option<Value>) -> Value {
    let mut error = json!({
        "code": code,
        "message": message.into(),
    });
    if let Some(data_val) = data
        && let Some(map) = error.as_object_mut()
    {
        map.insert("data".to_owned(), data_val);
    }
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "error": error,
    })
}

fn tool_ok(text: String, structured: Value) -> Value {
    json!({
        "content": [
            {
                "type": "text",
                "text": text,
            }
        ],
        "structuredContent": structured,
        "isError": false,
    })
}

fn tool_error(message: impl Into<String>, details: Option<Value>) -> Value {
    let msg = message.into();
    let mut payload = json!({
        "content": [
            {
                "type": "text",
                "text": msg,
            }
        ],
        "isError": true,
    });
    if let Some(structured) = details
        && let Some(map) = payload.as_object_mut()
    {
        map.insert("structuredContent".to_owned(), structured);
    }
    payload
}

fn suggest_items(graph: &CatalogGraph, query: &str) -> Vec<String> {
    graph
        .search_items(query, 5)
        .into_iter()
        .map(|i| format!("{} ({})", i.name, i.slug))
        .collect()
}

fn normalize_owner(raw: Option<&str>) -> Result<String, String> {
    let value = raw.unwrap_or("shared").trim().to_ascii_lowercase();
    if VALID_OWNERS.contains(&value.as_str()) {
        Ok(value)
    } else {
        Err(format!(
            "Invalid owner \"{value}\". Expected one of: {}.",
            VALID_OWNERS.join(", ")
        ))
    }
}

fn normalize_optional_owner(raw: Option<&str>) -> Result<Option<String>, String> {
    match raw.map(str::trim).filter(|s| !s.is_empty()) {
        None => Ok(None),
        Some(value) => normalize_owner(Some(value)).map(Some),
    }
}

fn normalize_category(raw: Option<&str>, default: &str) -> Result<String, String> {
    let value = raw.unwrap_or(default).trim().to_ascii_lowercase();
    if VALID_CATEGORIES.contains(&value.as_str()) {
        Ok(value)
    } else {
        Err(format!(
            "Invalid category \"{value}\". Expected one of: {}.",
            VALID_CATEGORIES.join(", ")
        ))
    }
}

fn normalize_priority(raw: Option<&str>, default: &str) -> Result<String, String> {
    let value = raw.unwrap_or(default).trim().to_ascii_lowercase();
    if VALID_PRIORITIES.contains(&value.as_str()) {
        Ok(value)
    } else {
        Err(format!(
            "Invalid priority \"{value}\". Expected one of: {}.",
            VALID_PRIORITIES.join(", ")
        ))
    }
}

fn normalize_optional_text(raw: Option<String>) -> Option<String> {
    raw.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty())
}

fn goal_label(graph: &CatalogGraph, goal: &NeedGoal) -> String {
    if goal.goal_type == "upgrade"
        && let Some(uid) = goal.workshop_upgrade_id
        && let Some(upgrade) = graph.upgrades_by_id.get(&uid)
    {
        return format!("{} Lv {}", upgrade.station, upgrade.level);
    }
    if let Some(iid) = goal.item_id
        && let Some(item) = graph.item_by_id(iid)
    {
        return item.name.clone();
    }
    format!("Goal #{}", goal.id)
}

fn serialize_goal_row(graph: &CatalogGraph, goal: &NeedGoal) -> Value {
    let item_slug = goal.item_id.and_then(|id| graph.item_by_id(id)).map(|i| i.slug.clone());
    let upgrade = goal.workshop_upgrade_id.and_then(|id| graph.upgrades_by_id.get(&id));

    json!({
        "id": goal.id,
        "goal_type": goal.goal_type,
        "label": goal_label(graph, goal),
        "item_slug": item_slug,
        "workshop_upgrade_id": goal.workshop_upgrade_id,
        "station": upgrade.map(|u| u.station.clone()),
        "station_level": upgrade.map(|u| u.level),
        "quantity": goal.quantity,
        "category": goal.category,
        "priority": goal.priority,
        "owner": goal.owner,
        "completed": goal.completed,
        "notes": goal.notes,
    })
}

fn action_label(action: TopsideAction) -> &'static str {
    match action {
        TopsideAction::KeepDirect => "KEEP DIRECT",
        TopsideAction::KeepForRecycle => "KEEP FOR RECYCLE",
        TopsideAction::SalvageTopside => "SALVAGE TOPSIDE",
        TopsideAction::CraftIngredient => "CRAFT INGREDIENT",
        TopsideAction::Excluded => "EXCLUDED",
        TopsideAction::SafeToSkip => "SAFE TO SKIP",
    }
}
