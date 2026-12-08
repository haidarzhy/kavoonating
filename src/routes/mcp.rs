use laravel::prelude::*;

use crate::http::handlers;

pub fn routes(route: &mut Router) {
    route.post("/mcp", handlers::mcp::handle);
    route.get("/mcp", handlers::mcp::method_not_allowed);
    route.delete("/mcp", handlers::mcp::method_not_allowed);
}
