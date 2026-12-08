use laravel::db::Json;
use laravel::model::{HasMany, model};
use laravel::time::Timestamp;

use crate::models::{ItemQuantity, NeedGoal};

#[model]
pub struct WorkshopUpgrade {
    pub id: i64,
    pub station: String,
    pub station_slug: String,
    pub level: i32,
    #[default]
    pub station_image_url: String,
    #[default]
    pub requirements: Json<Vec<ItemQuantity>>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many]
    pub need_goals: HasMany<NeedGoal>,
}
