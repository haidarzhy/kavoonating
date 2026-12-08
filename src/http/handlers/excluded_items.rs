use laravel::inertia;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::models::{ExcludedItem, Item};
use crate::services::catalog::find_item_by_query;

#[laravel::input]
#[validate(anyone)]
pub struct StoreExcludedItem {
    #[validate(required)]
    pub item_slug: String,
    #[validate(max_length(500))]
    pub reason: Option<String>,
}

pub async fn store(Valid(input): Valid<StoreExcludedItem>) -> laravel::Result<Redirect> {
    let item = match Item::query().filter(Item::slug.eq(&input.item_slug)).first().await? {
        Some(item) => item,
        None => match find_item_by_query(&input.item_slug).await? {
            Some(item) => item,
            None => invalid!(item_slug => "Unknown ARC Raiders item."),
        },
    };

    if let Some(mut existing) = ExcludedItem::query()
        .filter(ExcludedItem::item_id.eq(item.id))
        .first()
        .await?
    {
        update!(existing { reason: input.reason }).await?;
    } else {
        create!(ExcludedItem {
            item_id: item.id,
            reason: input.reason,
        })
        .await?;
    }

    inertia::flash("toast", format!("Marked {} as not needed.", item.name))?;
    Ok(Redirect::back())
}

pub async fn destroy(Params(id): Params<i64>) -> laravel::Result<Redirect> {
    let row = ExcludedItem::find_or_fail(id).await?;
    row.delete().await?;

    inertia::flash("toast", "Removed item from not-needed list.")?;
    Ok(Redirect::back())
}
