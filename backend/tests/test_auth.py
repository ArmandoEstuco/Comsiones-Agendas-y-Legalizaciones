from contextlib import contextmanager
from unittest.mock import patch

from flask import jsonify
from unittest.mock import MagicMock

from app.utils.permisos import (
    requiere_roles,
)

def test_login_rejects_invalid_credentials(client):
    with patch("app.routes.auth.authenticate_user", return_value=None):
        response = client.post(
            "/api/auth/login",
            json={
                "correo": "usuario@ejemplo.com",
                "contrasena": "incorrecta",
            },
        )

    assert response.status_code == 401
    assert "token" not in response.get_json()


def test_login_returns_jwt_with_role(client):
    user = {
        "id": "DEMO-S1-001",
        "correo": "prueba.s1.01@sena.edu.co",
        "rol": "Comisionado contratista",
    }
    with patch("app.routes.auth.authenticate_user", return_value=user):
        response = client.post(
            "/api/auth/login",
            json={
                "correo": user["correo"],
                "contrasena": "SenaDemo2026!",
            },
        )

    assert response.status_code == 200
    assert response.get_json()["usuario"]["rol"] == user["rol"]
    assert response.get_json()["token"]


def test_auth_yo_requires_jwt(client):
    response = client.get("/api/auth/yo")

    assert response.status_code == 401


def test_auth_yo_returns_database_user_for_token(app, client):
    from flask_jwt_extended import create_access_token

    connection = MagicMock()
    connection.execute.return_value.fetchone.return_value = {
        "documento_usuario": "SENA-001",
        "nombres": "Ana",
        "apellidos": "Prueba",
        "correo": "ana@sena.edu.co",
        "estado": "activo",
        "nombre_rol": "Comisionado contratista",
    }

    @contextmanager
    def mocked_connection():
        yield connection

    with app.app_context():
        token = create_access_token(identity="SENA-001")

    with patch("app.routes.auth.get_connection", mocked_connection):
        response = client.get(
            "/api/auth/yo",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert response.status_code == 200
    assert response.get_json()["usuario"] == {
        "id": "SENA-001",
        "documento": "SENA-001",
        "nombre": "Ana",
        "apellidos": "Prueba",
        "correo": "ana@sena.edu.co",
        "rol": "Comisionado contratista",
        "tipo": "contratista",
    }


def test_festivos_rejects_invalid_year(client):
    response = client.get("/api/dias-festivos?anio=no-es-un-anio")

    assert response.status_code == 400


def test_protected_route_rejects_invalid_token(app):
    @app.get("/api/protegida")
    @requiere_roles("Comisionado funcionario")
    def protected():
        return jsonify({"ok": True})

    response = app.test_client().get(
        "/api/protegida",
        headers={"Authorization": "Bearer token-invalido"},
    )

    assert response.status_code == 422
