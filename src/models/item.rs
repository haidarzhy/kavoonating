use laravel::db::Json;
use laravel::model::{HasMany, HasOne, model};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{CraftingRecipe, ExcludedItem, InventoryItem, NeedGoal, SalvageOutput};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ItemQuantity {
    pub item_slug: String,
    pub qty: i32,
}

#[model(route_key = "slug")]
pub struct Item {
    pub id: i64,
    pub slug: String,
    pub name: String,
    #[default]
    pub wiki_page: String,
    #[default]
    pub image_url: String,
    #[default]
    pub rarity: String,
    #[default]
    pub rarity_sort: i32,
    #[default]
    pub item_type: String,
    #[default]
    pub locations: Json<Vec<String>>,
    #[default]
    pub description: String,
    pub weight: Option<f64>,
    pub stack_size: Option<i32>,
    pub sell_price: Option<i32>,
    #[default]
    pub is_weapon: bool,
    pub base_weapon: Option<String>,
    pub tier: Option<i32>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many(foreign_key = "result_item_id")]
    pub crafting_recipes: HasMany<CraftingRecipe>,
    #[has_many(foreign_key = "input_item_id")]
    pub salvage_outputs: HasMany<SalvageOutput>,
    #[has_many(foreign_key = "output_item_id")]
    pub salvage_sources: HasMany<SalvageOutput>,
    #[has_many]
    pub inventory_items: HasMany<InventoryItem>,
    #[has_many]
    pub need_goals: HasMany<NeedGoal>,
    #[has_one]
    pub excluded_item: HasOne<Option<ExcludedItem>>,
}
