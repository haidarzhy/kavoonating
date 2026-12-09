use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::catalog::{load_catalog_graph, load_tracker_snapshot};
use crate::services::recipe_tree::{build_recipe_trees, combined_shopping_list};

#[laravel::query]
pub struct RecipeTreeQuery {
    pub goal: Option<i64>,
}

pub async fn index(Query(query): Query<RecipeTreeQuery>) -> laravel::Result<Page> {
    let graph = load_catalog_graph().await?;
    let tracker = load_tracker_snapshot().await?;

    let trees = build_recipe_trees(&graph, &tracker);
    let shopping_list = combined_shopping_list(&trees);
    let selected_goal_id = query
        .goal
        .filter(|id| trees.iter().any(|t| t.goal_id == Some(*id)))
        .or_else(|| trees.first().and_then(|t| t.goal_id));

    Ok(inertia::render(
        "RecipeTree",
        props! {
            trees,
            shoppingList => shopping_list,
            selectedGoalId => selected_goal_id,
        },
    ))
}
