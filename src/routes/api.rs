use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::api;

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.get("/items", api::items);
    route.post("/topside-check", api::topside_check);
    route.get("/loot-plan", api::loot_plan);
    route.get("/maps", api::maps);
}
