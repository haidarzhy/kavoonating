use laravel::db::Json;
use laravel::model::{BelongsTo, HasMany, model};
use laravel::time::Timestamp;

#[model(table = "game_maps", route_key = "slug")]
pub struct GameMap {
    pub id: i64,
    pub slug: String,
    pub name: String,
    #[default]
    pub wiki_page: String,
    #[default]
    pub difficulty: i32,
    #[default]
    pub unlock_rounds: i32,
    #[default]
    pub raid_minutes: i32,
    #[default]
    pub is_dynamic_loot: bool,
    #[default]
    pub banner_url: String,
    #[default]
    pub tactical_map_url: String,
    pub secondary_map_url: Option<String>,
    #[default]
    pub primary_layer_label: String,
    pub secondary_layer_label: Option<String>,
    #[default]
    pub description: String,
    #[default]
    pub conditions: Json<Vec<String>>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many]
    pub pois: HasMany<MapPoi>,
}

#[model(table = "map_pois")]
pub struct MapPoi {
    pub id: i64,
    pub game_map_id: i64,
    pub slug: String,
    pub name: String,
    #[default]
    pub layer: String,
    #[default]
    pub loot_tier: String,
    #[default]
    pub loot_zones: Json<Vec<String>>,
    pub x_pct: f64,
    pub y_pct: f64,
    pub key_or_puzzle: Option<String>,
    pub notes: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub game_map: BelongsTo<GameMap>,
}
