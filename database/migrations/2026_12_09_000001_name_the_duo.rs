use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    db::query!(tx, "UPDATE squad_settings SET raider_one_name = 'Arkadiy' WHERE raider_one_name = 'Raider 1'")
        .update()
        .await?;
    db::query!(tx, "UPDATE squad_settings SET raider_two_name = 'Vitalii' WHERE raider_two_name = 'Raider 2'")
        .update()
        .await?;
    Ok(())
}
