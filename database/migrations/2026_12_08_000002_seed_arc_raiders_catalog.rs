use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    crate::services::catalog::sync_embedded_catalog_in_tx(tx).await?;

    Ok(())
}
