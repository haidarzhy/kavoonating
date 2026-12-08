use laravel::http::HeaderMap;
use laravel::prelude::*;
use laravel::storage::Bytes;

use crate::services::mcp::{self, McpHttpOutcome};

pub async fn handle(headers: HeaderMap, body: Bytes) -> Response {
    let protocol_header = headers
        .get("mcp-protocol-version")
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned);

    let raw_body = match std::str::from_utf8(&body) {
        Ok(text) => text,
        Err(_) => {
            return Json(serde_json::json!({
                "jsonrpc": "2.0",
                "id": null,
                "error": {
                    "code": -32700,
                    "message": "Parse error: request body is not valid UTF-8",
                }
            }))
            .with_status(StatusCode::BAD_REQUEST);
        }
    };

    match mcp::handle_jsonrpc(raw_body, protocol_header.as_deref()).await {
        McpHttpOutcome::Accepted => (StatusCode::ACCEPTED, "").into_response(),
        McpHttpOutcome::Json {
            status,
            body,
            protocol_version,
        } => {
            let mut response = Json(body).with_status(status);
            if let Some(version) = protocol_version {
                response = response.with_header("mcp-protocol-version", version);
            }
            response
        }
    }
}

pub async fn method_not_allowed() -> Response {
    "".with_status(StatusCode::METHOD_NOT_ALLOWED)
        .with_header("allow", "POST, OPTIONS")
}
