use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("items", |table| {
            table.jsonb("finding_data").default("{}");
        })
        .await?;

    tx.schema()
        .create("game_maps", |table| {
            table.id();
            table.string("slug").unique();
            table.string("name").unique();
            table.string("wiki_page").default("");
            table.integer("difficulty").default(1);
            table.integer("unlock_rounds").default(0);
            table.integer("raid_minutes").default(30);
            table.boolean("is_dynamic_loot").default(false);
            table.text("banner_url").default("");
            table.text("tactical_map_url").default("");
            table.text("secondary_map_url").nullable();
            table.string("primary_layer_label").default("Surface");
            table.string("secondary_layer_label").nullable();
            table.text("description").default("");
            table.jsonb("conditions").default("[]");
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("map_pois", |table| {
            table.id();
            table.foreign_id("game_map_id").references("game_maps").cascade_on_delete();
            table.string("slug");
            table.string("name");
            table.string("layer").default("primary");
            table.string("loot_tier").default("standard");
            table.jsonb("loot_zones").default("[]");
            table.double("x_pct");
            table.double("y_pct");
            table.string("key_or_puzzle").nullable();
            table.text("notes").nullable();
            table.timestamps();

            table.unique(["game_map_id", "slug"]);
            table.index("game_map_id");
        })
        .await?;

    crate::services::catalog::sync_maps_and_finding_data_in_tx(tx).await?;

    Ok(())
}
