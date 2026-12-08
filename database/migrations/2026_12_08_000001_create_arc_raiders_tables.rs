use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("items", |table| {
            table.id();
            table.string("slug").unique();
            table.string("name").unique();
            table.string("wiki_page").default("");
            table.text("image_url").default("");
            table.string("rarity").default("Common");
            table.integer("rarity_sort").default(0);
            table.string("item_type").default("Misc");
            table.jsonb("locations").default("[]");
            table.text("description").default("");
            table.double("weight").nullable();
            table.integer("stack_size").nullable();
            table.integer("sell_price").nullable();
            table.boolean("is_weapon").default(false);
            table.string("base_weapon").nullable();
            table.integer("tier").nullable();
            table.timestamps();

            table.index("item_type");
            table.index("rarity_sort");
            table.index("is_weapon");
        })
        .await?;

    tx.schema()
        .create("crafting_recipes", |table| {
            table.id();
            table.foreign_id("result_item_id").references("items").cascade_on_delete();
            table.integer("result_qty").default(1);
            table.string("station").nullable();
            table.boolean("require_blueprint").default(false);
            table.string("require_skill").nullable();
            table.jsonb("ingredients").default("[]");
            table.timestamps();

            table.index("result_item_id");
        })
        .await?;

    tx.schema()
        .create("salvage_outputs", |table| {
            table.id();
            table.foreign_id("input_item_id").references("items").cascade_on_delete();
            table.foreign_id("output_item_id").references("items").cascade_on_delete();
            table.integer("output_qty");
            table.string("method");
            table.timestamps();

            table.unique(["input_item_id", "output_item_id", "method"]);
            table.index("output_item_id");
        })
        .await?;

    tx.schema()
        .create("workshop_upgrades", |table| {
            table.id();
            table.string("station");
            table.string("station_slug");
            table.integer("level");
            table.text("station_image_url").default("");
            table.jsonb("requirements").default("[]");
            table.timestamps();

            table.unique(["station_slug", "level"]);
        })
        .await?;

    tx.schema()
        .create("squad_settings", |table| {
            table.id();
            table.string("raider_one_name").default("Raider 1");
            table.string("raider_two_name").default("Raider 2");
            table.boolean("allow_speranza_recycling").default(true);
            table.boolean("allow_topside_salvaging").default(true);
            table.integer("max_craft_depth").default(5);
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("inventory_items", |table| {
            table.id();
            table.foreign_id("item_id").references("items").cascade_on_delete();
            table.string("owner").default("shared");
            table.integer("quantity").default(0);
            table.text("notes").nullable();
            table.timestamps();

            table.unique(["item_id", "owner"]);
        })
        .await?;

    tx.schema()
        .create("need_goals", |table| {
            table.id();
            table.string("goal_type");
            table.foreign_id("item_id").nullable().references("items").cascade_on_delete();
            table
                .foreign_id("workshop_upgrade_id")
                .nullable()
                .references("workshop_upgrades")
                .cascade_on_delete();
            table.integer("quantity").default(1);
            table.string("category").default("play");
            table.string("priority").default("normal");
            table.string("owner").default("shared");
            table.boolean("completed").default(false);
            table.text("notes").nullable();
            table.timestamps();

            table.index("completed");
            table.index("goal_type");
        })
        .await?;

    tx.schema()
        .create("excluded_items", |table| {
            table.id();
            table.foreign_id("item_id").unique().references("items").cascade_on_delete();
            table.text("reason").nullable();
            table.timestamps();
        })
        .await
}
