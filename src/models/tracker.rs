use laravel::model::{BelongsTo, model};
use laravel::time::Timestamp;

use crate::models::{Item, WorkshopUpgrade};

#[model(table = "squad_settings")]
pub struct SquadSettings {
    pub id: i64,
    #[default]
    pub raider_one_name: String,
    #[default]
    pub raider_two_name: String,
    #[default]
    pub allow_speranza_recycling: bool,
    #[default]
    pub allow_topside_salvaging: bool,
    #[default]
    pub max_craft_depth: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model]
pub struct InventoryItem {
    pub id: i64,
    pub item_id: i64,
    #[default]
    pub owner: String,
    #[default]
    pub quantity: i32,
    pub notes: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub item: BelongsTo<Item>,
}

#[model]
pub struct NeedGoal {
    pub id: i64,
    pub goal_type: String,
    pub item_id: Option<i64>,
    pub workshop_upgrade_id: Option<i64>,
    #[default]
    pub quantity: i32,
    #[default]
    pub category: String,
    #[default]
    pub priority: String,
    #[default]
    pub owner: String,
    #[default]
    pub completed: bool,
    pub notes: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub item: BelongsTo<Option<Item>>,
    #[belongs_to]
    pub workshop_upgrade: BelongsTo<Option<WorkshopUpgrade>>,
}

#[model]
pub struct ExcludedItem {
    pub id: i64,
    pub item_id: i64,
    pub reason: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub item: BelongsTo<Item>,
}
