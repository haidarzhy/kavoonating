use laravel::db::seeder;

use crate::services::catalog;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    catalog::sync_embedded_catalog().await?;

    Ok(())
}
