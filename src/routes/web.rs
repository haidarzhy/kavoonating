use laravel::prelude::*;

use crate::http::handlers::{
    catalog, dashboard, excluded_items, items, maps, mcp_setup, needs, recipe_tree, squad_settings, stash, workshop,
};

pub fn routes(route: &mut Router) {
    route.get("/", dashboard::index);

    route.get("/needs", needs::index);
    route.post("/needs", needs::store);
    route.patch("/needs/{goal}", needs::update);
    route.delete("/needs/{goal}", needs::destroy);

    route.get("/stash", stash::index);
    route.post("/stash", stash::store);
    route.delete("/stash/{inventory_item}", stash::destroy);

    route.post("/excluded", excluded_items::store);
    route.delete("/excluded/{excluded_item}", excluded_items::destroy);

    route.patch("/squad-settings", squad_settings::update);

    route.get("/recipe-tree", recipe_tree::index);
    route.get("/workshop", workshop::index);
    route.get("/maps", maps::index);
    route.get("/catalog", catalog::index);
    route.get("/items/{slug}", items::show);
    route.get("/mcp-setup", mcp_setup::show);

    route.fallback(async || laravel::abort(404));
}
