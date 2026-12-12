from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity

from ..database import get_connection
from ..utils.permisos import (
    COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO, requiere_roles,
)

legalizaciones_bp = Blueprint("legalizaciones", __name__)


@legalizaciones_bp.get("")
@requiere_roles(COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def listar_expedientes():
    with get_connection() as connection:
        agendas = connection.execute("""
            SELECT a.id_agenda AS id, a.tipo_agenda AS tipo, destino.ciudad AS destino,
                   a.fecha_inicio::text AS "fechaInicio", a.fecha_fin::text AS "fechaFin",
                   l.estado_legalizacion AS "estadoLegalizacion",
                   l.id_legalizacion AS "idLegalizacion", l.observaciones,
                   (a.tipo_agenda='contratista'
                    AND a.fecha_fin <= (now() AT TIME ZONE 'America/Bogota')::date
                    AND (l.id_legalizacion IS NULL OR
                         (l.documento_responsable=a.documento_comisionado AND l.estado_legalizacion='borrador')))
                        AS "informeEditable",
                   CASE WHEN l.documento_responsable = a.documento_comisionado
                        THEN l.informe_acciones END AS "informeAcciones"
              FROM agendas a JOIN estados_agenda e USING (id_estado_agenda)
              LEFT JOIN legalizaciones l USING (id_agenda)
              LEFT JOIN LATERAL (
                  SELECT d.ciudad FROM agenda_destinos ad JOIN destinos d USING (id_destino)
                   WHERE ad.id_agenda = a.id_agenda AND ad.tipo_trayecto = 'ida'
                   ORDER BY ad.orden, ad.id_agenda_destino LIMIT 1
              ) destino ON true
             WHERE a.documento_comisionado = %s AND e.nombre_estado = 'Aprobada'
             ORDER BY a.fecha_fin DESC, a.id_agenda DESC
        """, (get_jwt_identity(),)).fetchall()
    return {"agendas": agendas}


@legalizaciones_bp.put("/<int:id_agenda>/informe")
@requiere_roles(COMISIONADO_CONTRATISTA)
def guardar_informe(id_agenda):
    payload = request.get_json(silent=True)
    informe = payload.get("informe") if isinstance(payload, dict) else None
    if not isinstance(informe, str) or not 1 <= len(informe.strip()) <= 8000:
        return {"mensaje": "Escribe un informe de hasta 8.000 caracteres."}, 400
    documento = get_jwt_identity()
    with get_connection() as connection:
        agenda = connection.execute("""
            SELECT a.id_agenda FROM agendas a JOIN estados_agenda e USING (id_estado_agenda)
             WHERE a.id_agenda=%s AND a.documento_comisionado=%s AND a.tipo_agenda='contratista'
               AND e.nombre_estado='Aprobada' AND a.fecha_fin <= (now() AT TIME ZONE 'America/Bogota')::date
             FOR UPDATE OF a
        """, (id_agenda, documento)).fetchone()
        if agenda is None:
            return {"mensaje": "La agenda no está disponible para registrar el informe."}, 404
        borrador = connection.execute("""
            INSERT INTO legalizaciones (id_agenda,documento_responsable,informe_acciones)
            VALUES (%s,%s,%s)
            ON CONFLICT (id_agenda) DO UPDATE SET informe_acciones=EXCLUDED.informe_acciones
              WHERE legalizaciones.estado_legalizacion='borrador'
                AND legalizaciones.documento_responsable=EXCLUDED.documento_responsable
            RETURNING id_legalizacion
        """, (id_agenda, documento, informe.strip())).fetchone()
        if borrador is None:
            return {"mensaje": "El expediente ya no está abierto para editar el borrador."}, 409
    return {"mensaje": "Borrador del informe guardado."}

