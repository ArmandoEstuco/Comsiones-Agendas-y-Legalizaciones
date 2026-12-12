from flask import Blueprint
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

from ..database import get_connection
from ..services.acceso_agenda import puede_consultar

notificaciones_bp = Blueprint("notificaciones", __name__)


@notificaciones_bp.get("")
@jwt_required()
def listar():
    documento, rol = get_jwt_identity(), get_jwt().get("rol")
    with get_connection() as conn:
        items = conn.execute("""
            SELECT id_notificacion AS id,id_agenda AS "agendaId",titulo AS asunto,
                   mensaje,fecha_creacion AS fecha,fecha_lectura IS NOT NULL AS leida
              FROM notificaciones WHERE documento_destinatario=%s AND canal='sistema'
             ORDER BY fecha_creacion DESC,id_notificacion DESC
        """, (documento,)).fetchall()
        ids_agenda = {item["agendaId"] for item in items if item["agendaId"]}
        acceso = {id_agenda: puede_consultar(conn, id_agenda, documento, rol)
                  for id_agenda in ids_agenda}
    return {"notificaciones": [
        dict(item, fecha=item["fecha"].isoformat(), puedeAbrirAgenda=acceso.get(item["agendaId"], False))
        for item in items
    ]}


@notificaciones_bp.patch("/<int:id_notificacion>/leer")
@jwt_required()
def marcar_leida(id_notificacion):
    with get_connection() as conn:
        result = conn.execute("""
            UPDATE notificaciones SET fecha_lectura=coalesce(fecha_lectura,CURRENT_TIMESTAMP)
            WHERE id_notificacion=%s AND documento_destinatario=%s AND canal='sistema'
        """, (id_notificacion,get_jwt_identity()))
        if not result.rowcount:
            return {"mensaje":"Notificación no encontrada"}, 404
    return {"leida":True}
