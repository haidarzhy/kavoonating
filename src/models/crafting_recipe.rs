use laravel::db::Json;
use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::{Item, ItemQuantity};

#[model]
pub struct CraftingRecipe {
    pub id: i64,
    pub result_item_id: i64,
    #[default]
    pub result_qty: i32,
    pub station: Option<String>,
    #[default]
    pub require_blueprint: bool,
    pub require_skill: Option<String>,
    #[default]
    pub ingredients: Json<Vec<ItemQuantity>>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to(foreign_key = "result_item_id")]
    pub result_item: BelongsTo<Item>,
}
