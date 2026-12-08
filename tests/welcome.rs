use laravel::testing::prelude::*;

#[laravel::test]
async fn the_dashboard_page_renders(app: Application) {
    app.get("/").await.assert_ok().assert_inertia().component("Dashboard");
}
