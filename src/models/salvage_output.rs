use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::Item;

pub const METHOD_RECYCLING: &str = "recycling";
pub const METHOD_SALVAGING: &str = "salvaging";

#[model]
pub struct SalvageOutput {
    pub id: i64,
    pub input_item_id: i64,
    pub output_item_id: i64,
    pub output_qty: i32,
    pub method: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to(foreign_key = "input_item_id")]
    pub input_item: BelongsTo<Item>,
    #[belongs_to(foreign_key = "output_item_id")]
    pub output_item: BelongsTo<Item>,
}
