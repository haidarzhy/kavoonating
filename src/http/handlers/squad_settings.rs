use laravel::inertia;
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::Sometimes;

use crate::services::catalog::ensure_squad_settings;

#[laravel::input]
#[validate(anyone)]
pub struct UpdateSquadSettings {
    #[validate(required, max_length(60))]
    pub raider_one_name: Sometimes<String>,
    #[validate(required, max_length(60))]
    pub raider_two_name: Sometimes<String>,
    pub allow_speranza_recycling: Sometimes<bool>,
    pub allow_topside_salvaging: Sometimes<bool>,
    #[validate(min_value(1), max_value(10))]
    pub max_craft_depth: Sometimes<i32>,
}

pub async fn update(Valid(input): Valid<UpdateSquadSettings>) -> laravel::Result<Redirect> {
    let mut settings = ensure_squad_settings().await?;

    let raider_one_name = input
        .raider_one_name
        .present()
        .cloned()
        .unwrap_or_else(|| settings.raider_one_name.clone());
    let raider_two_name = input
        .raider_two_name
        .present()
        .cloned()
        .unwrap_or_else(|| settings.raider_two_name.clone());
    let allow_speranza_recycling = input
        .allow_speranza_recycling
        .present()
        .copied()
        .unwrap_or(settings.allow_speranza_recycling);
    let allow_topside_salvaging = input
        .allow_topside_salvaging
        .present()
        .copied()
        .unwrap_or(settings.allow_topside_salvaging);
    let max_craft_depth = input
        .max_craft_depth
        .present()
        .copied()
        .unwrap_or(settings.max_craft_depth);

    update!(settings {
        raider_one_name: raider_one_name,
        raider_two_name: raider_two_name,
        allow_speranza_recycling: allow_speranza_recycling,
        allow_topside_salvaging: allow_topside_salvaging,
        max_craft_depth: max_craft_depth,
    })
    .await?;

    inertia::flash("toast", "Saved squad settings.")?;
    Ok(Redirect::back())
}
