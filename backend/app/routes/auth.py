import re
from datetime import datetime, timezone

import psycopg
from flask import Blueprint, current_app, request
from flask_jwt_extended import create_access_token, get_jwt, get_jwt_identity, jwt_required
from flask_limiter.util import get_remote_address

from ..database import get_connection
from ..extensions import jwt, limiter
from ..services.auth_service import authenticate_user


auth_bp = Blueprint("auth", __name__)
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
TIPOS_POR_ROL = {
    "Coordinador académico": "funcionario",
    "Comisionado contratista": "contratista",
    "Comisionado funcionario": "funcionario",
}


@auth_bp.post("/login")
@limiter.limit(
    "5 per 15 minutes",
    key_func=get_remote_address,
    deduct_when=lambda response: response.status_code == 401,
)
def login():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return {"mensaje": "Credenciales inválidas"}, 401
    correo = payload.get("correo")
    contrasena = payload.get("contrasena")

    if (
        not isinstance(correo, str)
        or not EMAIL_PATTERN.fullmatch(correo.strip())
        or not isinstance(contrasena, str)
        or not contrasena
        or len(contrasena.encode("utf-8")) > 72
    ):
        return {"mensaje": "Credenciales inválidas"}, 401

    try:
        user = authenticate_user(correo.strip(), contrasena)
    except (psycopg.Error, ValueError):
        return {"mensaje": "El servicio no está disponible en este momento"}, 503

    if user is None:
        return {"mensaje": "Credenciales inválidas"}, 401

    token = create_access_token(
        identity=user["id"],
        additional_claims={"rol": user["rol"]},
    )
    return {
        "mensaje": "Inicio de sesión exitoso",
        "token": token,
        "usuario": user,
    }, 200


@jwt.token_in_blocklist_loader
def sesion_revocada(_header, claims):
    if current_app.config["TESTING"]:
        return False
    with get_connection() as connection:
        return connection.execute(
            "SELECT 1 FROM sesiones_revocadas WHERE jti = %s",
            (claims["jti"],),
        ).fetchone() is not None


@auth_bp.post("/salir")
@jwt_required(skip_revocation_check=True)
def cerrar_sesion():
    claims = get_jwt()
    with get_connection() as connection:
        connection.execute(
            "INSERT INTO sesiones_revocadas (jti, expira) VALUES (%s, %s) ON CONFLICT DO NOTHING",
            (claims["jti"], datetime.fromtimestamp(claims["exp"], timezone.utc)),
        )
    return {"mensaje": "Sesión cerrada"}, 200


@auth_bp.get("/yo")
@jwt_required()
def obtener_usuario_actual():
    documento = get_jwt_identity()
    try:
        with get_connection() as connection:
            user = connection.execute(
                """
                SELECT u.documento_usuario, u.nombres, u.apellidos,
                       u.correo, u.estado, r.nombre_rol
                  FROM usuarios AS u
                  JOIN roles AS r ON r.id_rol = u.id_rol
                 WHERE u.documento_usuario = %s
                """,
                (documento,),
            ).fetchone()
    except psycopg.Error:
        return {"mensaje": "No fue posible consultar la sesión"}, 503

    if user is None or user["estado"].lower() != "activo":
        return {"mensaje": "La sesión ya no es válida"}, 401

    return {
        "usuario": {
            "id": user["documento_usuario"],
            "documento": user["documento_usuario"],
            "nombre": user["nombres"],
            "apellidos": user["apellidos"],
            "correo": user["correo"],
            "rol": user["nombre_rol"],
            "tipo": TIPOS_POR_ROL.get(user["nombre_rol"]),
        }
    }, 200
