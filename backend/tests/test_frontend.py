def configurar_dist(app, dist):
    assets = dist / "assets"
    assets.mkdir()
    (dist / "index.html").write_text(
        "<!doctype html><div id='raiz'></div>",
        encoding="utf-8",
    )
    (assets / "app.js").write_text("console.log('built');", encoding="utf-8")
    app.config["FRONTEND_DIST"] = dist


def test_root_and_react_routes_serve_the_compiled_entry(app, client, tmp_path):
    configurar_dist(app, tmp_path)

    for path in ("/", "/mi-perfil", "/ruta-inexistente"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.mimetype == "text/html"
        assert b"id='raiz'" in response.data


def test_compiled_assets_are_served_from_dist(app, client, tmp_path):
    configurar_dist(app, tmp_path)

    response = client.get("/assets/app.js")

    assert response.status_code == 200
    assert response.mimetype in {"text/javascript", "application/javascript"}
    assert response.data == b"console.log('built');"


def test_missing_api_assets_and_private_paths_are_not_spa_fallbacks(
    app, client, tmp_path
):
    configurar_dist(app, tmp_path)

    for path in (
        "/api",
        "/api/no-such-endpoint",
        "/assets/missing.js",
        "/favicon.ico",
        "/backend/app/config.py",
        "/.env",
    ):
        response = client.get(path)
        assert response.status_code == 404
        assert response.mimetype == "application/json"
        assert b"id='raiz'" not in response.data


def test_frontend_is_unavailable_until_a_build_exists(app, client, tmp_path):
    app.config["FRONTEND_DIST"] = tmp_path

    response = client.get("/")

    assert response.status_code == 404
    assert response.mimetype == "application/json"
