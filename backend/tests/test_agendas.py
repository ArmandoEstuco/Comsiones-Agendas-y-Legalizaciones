from flask_jwt_extended import create_access_token


def token(app, rol="Comisionado contratista"):
    with app.app_context():
        return create_access_token(
            identity="DEMO-S1-001",
            additional_claims={"rol": rol},
        )


def test_agenda_preview_rechaza_solicitud_sin_fechas(app, client):
    response = client.post(
        "/api/agendas/liquidacion/preview",
        json={},
        headers={
            "Authorization": f"Bearer {token(app)}",
        },
    )

    assert response.status_code == 400
    assert response.get_json()["mensaje"] == "Indica fechas de inicio y fin válidas."


def test_agenda_preview_requires_jwt(client):
    response = client.post("/api/agendas/liquidacion/preview", json={})

    assert response.status_code == 401


def test_borradores_require_commisionado_role(app, client):
    response = client.get(
        "/api/agendas/borradores",
        headers={
            "Authorization": f"Bearer {token(app, 'Subdirector del centro')}",
        },
    )

    assert response.status_code == 403


def test_revision_rejects_contratista(app, client):
    response = client.get(
        "/api/agendas/revision",
        headers={
            "Authorization": f"Bearer {token(app)}",
        },
    )

    assert response.status_code == 403


def test_revision_rejects_devolucion_sin_observacion(app, client):
    response = client.post(
        "/api/agendas/123/revision",
        json={"accion": "devolver", "observacion": ""},
        headers={
            "Authorization": f"Bearer {token(app, 'Supervisor del contrato')}",
        },
    )

    assert response.status_code == 400


def test_create_contratista_rejects_sunday(app, client):
    headers = {
        "Authorization": f"Bearer {token(app)}",
    }
    response = client.post(
        "/api/agendas/contratista",
        json={
            "destinoId": "1",
            "entidadDestino": "Entidad de prueba",
            "contactoDestino": "Contacto de prueba",
            "fechaInicio": "2026-12-13",
            "fechaFin": "2026-12-13",
            "objetivo": "Realizar seguimiento",
            "obligaciones": ["1"],
        },
        headers=headers,
    )

    assert response.status_code in {400, 409}
