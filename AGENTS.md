# Kavoonating — Laravel for Rust Application

This is a full-stack Laravel for Rust application (ARC Raiders duo loot, crafting, and salvaging helper) with an Inertia + React + TypeScript + Tailwind frontend and an authless Streamable HTTP MCP server.

## Project Workflow Rules

- **Push directly to `master`**: Do not create pull request branches unless explicitly requested. Commit and push directly to `master`.
- **Push often**: Commit and push working milestones directly to `master` frequently rather than batching everything into one huge commit.
- **No real production mode**: This is a personal duo helper app for two Raiders, not a high-stakes multi-tenant production service. Agents are free to push migrations, seeders, and wiki catalog updates directly to `master` and verify everything live in the browser.

## Project Layout

- `src/app.rs` — Application configuration (`Application::configure()`), migrations, auth, routing, and middleware.
- `src/routes/` — Route definitions (`web.rs`, `api.rs`, `mcp.rs`, `channels.rs`).
- `src/http/handlers/` — Request handlers organized by resource (including the Streamable HTTP MCP handler).
- `src/http/middleware/` — Application middleware (including `HandleInertiaRequests`).
- `src/models/` — Database models and factories.
- `src/services/` — Core domain services (`catalog.rs` for catalog sync/lookup, `loot_planner.rs` for the multi-level craft/salvage/recycle graph solver, `recipe_tree.rs` for per-goal bill-of-materials trees and the combined shopping list, `mcp.rs` for MCP JSON-RPC tool dispatch).
- `src/config/` — Application configuration structs.
- `src/console/` — Console commands.
- `src/events/` & `src/listeners/` — Application events and listeners.
- `database/migrations/` — Forward-only Rust schema and catalog data migrations.
- `database/data/arc_raiders_catalog.json` — Committed ARC Raiders wiki catalog snapshot embedded at compile time and upserted idempotently during migrations.
- `scripts/fetch_arc_wiki_catalog.py` — Sequential MediaWiki Cargo API script to refresh `database/data/arc_raiders_catalog.json` from `arcraiders.wiki`.
- `resources/js/pages/` — Inertia React page components.
- `tests/` — Feature and direct component tests (`#[laravel::test]`).

## Commands

- Start local Postgres 18 (matches CI & `.env`):
  `docker run -d --name kavoonating-pg -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=laravel -p 127.0.0.1:5432:5432 postgres:18-alpine`
- Run tests: `cargo test` (filter by name, e.g. `cargo test loot_planner`)
- Run app commands: `laravel <command>` (e.g. `laravel route:list`, `laravel list`, `laravel migrate`), or `cargo run -- <command>` if the `laravel` CLI is not installed
- Refresh wiki catalog: `python3 scripts/fetch_arc_wiki_catalog.py`
- Lint Rust: `cargo clippy --all-targets`
- Format Rust: `cargo fmt`
- Typecheck frontend: `npm run types:check`
- Lint/format frontend: `npm run check` / `npm run check:fix`
- Build frontend assets: `npm run build` (or `npm run build:ssr` for SSR)

## Conventions

- Check the installed framework docs first. Never guess Laravel for Rust APIs from Laravel PHP or other Rust frameworks—use the `writing-laravel-rust-apps` skill to locate and read the exact Markdown docs for the installed `laravel-rust` version.
- Check sibling files before adding new code and match the application's existing patterns. Be disciplined about creating new folders—organize cleanly by domain, keep a model's factory and policy in the same file as the model, and group small sets of events or listeners together rather than splitting every type into its own file.
- Keep handlers lean and resource-oriented, using standard CRUD actions (`index`, `show`, `create`, `store`, `edit`, `update`, `destroy`). When an operation doesn't fit those verbs, create a focused sub-resource handler module rather than adding custom verb functions to an existing resource.
- Write expressive, direct, idiomatic Rust. Favor clear domain names, short cohesive functions, and shallow structure over layers of indirection (no speculative repositories or abstract wrappers). Use comments sparingly—only for a non-obvious *why*, never to narrate what the code does.
- Keep tests straightforward and focused on app behavior. Write HTTP feature tests (`app.get`, `app.post`, etc.) with subsystem fakes (`queue::fake`, `mail::fake`, etc.), and test jobs, listeners, and scheduled logic directly in their own test files. Verify changes with real tests rather than throwaway scripts, and do not test framework behavior itself.

## Skills

Load the relevant skill under `.agents/skills/` when working on these areas:

- `writing-laravel-rust-apps` — Locating version-matched framework docs, application structure, resource handlers, action functions, and Rust style.
- `database-and-models` — Models, typed queries, relationships, forward-only migrations, schema builder, and factories.
- `validation-and-input` — Typed request bodies (`Valid<T>`), query structs (`Query<T>`), authorization hooks, and custom rules.
- `auth-and-authorization` — Session/request authentication, auth pages, `#[policy]` structs, and permission checks.
- `queues-and-workflows` — Queued jobs, durable workflows, events, listeners, and scheduled tasks.
- `testing-laravel-rust-apps` — Writing feature tests, database/factory/seeder setup, faking subsystems, and testing jobs and scheduled code directly.
- `inertia-frontend` — Building Inertia v3 + React + TypeScript pages, forms, shared props, and Vite Plus assets.
- `upgrading-laravel-rust` — Upgrading `laravel-rust` to the latest release and applying applicable changes from the bundled `docs/upgrade.md`.
