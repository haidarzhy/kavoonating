use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::mcp;

pub const PRODUCTION_APP_URL: &str = "https://kavoonating-production-he0h5o.laravel.cloud";
pub const PRODUCTION_MCP_URL: &str = "https://kavoonating-production-he0h5o.laravel.cloud/mcp";

pub fn resolve_mcp_endpoint_url(request: &Request) -> String {
    let origin = request.origin();
    let trimmed = origin.trim_end_matches('/');
    if !trimmed.is_empty() && trimmed.starts_with("http") {
        return format!("{trimmed}/mcp");
    }

    let config = laravel::config();
    let app_url = config.app.url.trim_end_matches('/');
    if !app_url.is_empty() {
        return format!("{app_url}/mcp");
    }

    PRODUCTION_MCP_URL.to_owned()
}

pub async fn show(request: Request) -> Page {
    let current_mcp_url = resolve_mcp_endpoint_url(&request);
    let tools = mcp::tool_summaries();

    inertia::render(
        "McpSetup",
        props! {
            productionUrl => PRODUCTION_APP_URL,
            productionMcpUrl => PRODUCTION_MCP_URL,
            currentMcpUrl => current_mcp_url,
            tools,
        },
    )
}
