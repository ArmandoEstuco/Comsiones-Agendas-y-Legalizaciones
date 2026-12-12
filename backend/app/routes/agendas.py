from datetime import date, time, timedelta, datetime, timezone
from hashlib import sha256
import json

import psycopg
from flask import Blueprint, request
from psycopg.types.json import Jsonb
from flask_jwt_extended import get_jwt, get_jwt_identity

from ..database import get_connection
from ..services.acceso_agenda import cargar_agenda, puede_consultar, puede_revisar
from ..services.avisos import registrar_historial
from ..utils.permisos import (
    COORDINADOR_ACADEMICO,
    COMISIONADO_CONTRATISTA,
    COMISIONADO_FUNCIONARIO,
    SUPERVISOR_DEL_CONTRATO,
    AREA_DE_VIATICOS,
    SUBDIRECTOR_DEL_CENTRO,
    ROLES_OFICIALES,
    requiere_roles,
)


agendas_bp = Blueprint("agendas", __name__)


def estado_borrador(connection):
    return connection.execute(
        """
        SELECT id_estado_agenda
          FROM estados_agenda
         WHERE nombre_estado = 'Borrador'
        """
    ).fetchone()


def error_texto(value, nombre, maximo):
    if not isinstance(value, str):
        return f"El campo {nombre} debe ser texto"
    value = value.strip()
    if not value:
        return f"El campo {nombre} no puede estar vacío"
    if len(value) > maximo:
        return f"El campo {nombre} supera la longitud máxima"
    return None


def parse_fecha(value, nombre):
    if not isinstance(value, str):
        return None, f"El campo {nombre} debe tener formato YYYY-MM-DD"
    try:
        return date.fromisoformat(value), None
    except ValueError:
        return None, f"El campo {nombre} debe tener formato YYYY-MM-DD"


def validar_objetivo_infinitivo(valor):
    if not isinstance(valor, str) or not valor.strip():
        return "El campo objetivo no puede estar vacío"
    primera = valor.strip().split()[0].lower()
    primera = primera.rstrip(",.;:")
    if not primera.endswith(("ar", "er", "ir")):
        return "El objetivo debe comenzar con un verbo en infinitivo"
    return None


def validar_anticipacion_habil(inicio, connection):
    hoy = datetime.now(timezone(timedelta(hours=-5))).date()
    festivos = {
        row["fecha"]
        for row in connection.execute(
            "SELECT fecha FROM dias_festivos WHERE fecha >= %s",
            (hoy,),
        ).fetchall()
    }
    restantes = 5
    candidato = hoy
    while restantes:
        candidato += timedelta(days=1)
        if candidato.weekday() < 5 and candidato not in festivos:
            restantes -= 1
    if inicio < candidato:
        return "La agenda requiere al menos cinco días hábiles de anticipación"
    return None


def guardar_campos_formulario(connection, agenda_id, payload):
    campos = (
        "contactoDestino", "direccionRegional", "dependencia", "horaSalida",
        "viajaSolo", "justificacionPersonaUnica", "justificacionSalidaTarde",
        "usaVehiculoSena", "observaciones", "origenId", "gastos",
    )
    datos = {campo: payload[campo] for campo in campos if campo in payload}
    if isinstance(payload.get("dias"), list):
        datos["trayectosPorFecha"] = {
            dia["fecha"]: {tramo: dia[tramo] for tramo in ("ida", "regreso") if tramo in dia}
            for dia in payload["dias"]
        }
    connection.execute(
        "UPDATE agendas SET datos_formulario = datos_formulario || %s WHERE id_agenda = %s",
        (Jsonb(datos), agenda_id),
    )


def guardar_detalle(connection, agenda_id, dias, actualizar=False):
    ids = []
    for dia in dias:
        dia_id = connection.execute(
            """INSERT INTO dias_agenda (id_agenda, fecha, observaciones)
               VALUES (%s, %s, %s)
               ON CONFLICT (id_agenda, fecha)
               DO UPDATE SET observaciones = EXCLUDED.observaciones
               RETURNING id_dia_agenda""",
            (agenda_id, dia["fecha"], dia.get("observaciones")),
        ).fetchone()["id_dia_agenda"]
        ids.append(dia_id)
        if actualizar:
            connection.execute("DELETE FROM actividades WHERE id_dia_agenda = %s", (dia_id,))
        for actividad in dia["actividades"]:
            connection.execute(
                """INSERT INTO actividades
                   (id_dia_agenda, hora_inicio, hora_fin, descripcion, desplazamiento_interno)
                   VALUES (%s, %s::time, %s::time, %s, %s)""",
                (dia_id, actividad["horaInicio"], actividad["horaFin"],
                 actividad["descripcion"].strip(), bool(actividad.get("desplazamientoInterno"))),
            )
    if actualizar:
        connection.execute(
            "DELETE FROM dias_agenda WHERE id_agenda = %s AND id_dia_agenda <> ALL(%s)",
            (agenda_id, ids),
        )


def validar_detalle(payload, inicio, fin):
    dias = payload.get("dias", [])
    if not isinstance(dias, list):
        return "El detalle diario debe ser una lista"
    fechas = set()
    for dia in dias:
        if not isinstance(dia, dict) or not isinstance(dia.get("actividades"), list):
            return "Cada día debe incluir una lista de actividades"
        fecha, error = parse_fecha(dia.get("fecha"), "fecha")
        if error:
            return error
        if not inicio <= fecha <= fin or fecha in fechas:
            return "Las fechas del detalle deben ser únicas y estar dentro del rango"
        fechas.add(fecha)
        for tramo in ("ida", "regreso"):
            if tramo not in dia:
                continue
            ruta = dia[tramo]
            if not isinstance(ruta, dict) or ruta.get("medio") not in ("terrestre", "aereo", "fluvial"):
                return "Selecciona un medio de transporte válido"
            if any(not str(ruta.get(campo, "")).isdigit() for campo in ("origenId", "destinoId")):
                return "Selecciona el origen y el destino de cada trayecto"
        for actividad in dia["actividades"]:
            if not isinstance(actividad, dict):
                return "Cada actividad debe ser un objeto"
            error = error_texto(actividad.get("descripcion"), "descripcion", 2000)
            if error:
                return error
            try:
                horas = [time.fromisoformat(actividad[campo]) for campo in ("horaInicio", "horaFin")]
                if any(hora.tzinfo for hora in horas) or horas[0] >= horas[1]:
                    return "La hora final debe ser posterior a la inicial"
            except (KeyError, TypeError, ValueError):
                return "Ingresa un horario válido para cada actividad"
            if not isinstance(actividad.get("desplazamientoInterno", False), bool):
                return "El indicador de desplazamiento interno debe ser verdadero o falso"
        if not isinstance(dia.get("observaciones", ""), str):
            return "Las observaciones del día deben ser texto"
    for campo in ("viajaSolo", "usaVehiculoSena"):
        if campo in payload and not isinstance(payload[campo], bool):
            return f"El campo {campo} debe ser verdadero o falso"
    if "gastos" in payload and not isinstance(payload["gastos"], dict):
        return "Los gastos deben enviarse como objeto"
    for campo in ("entidadDestino", "contactoDestino", "observaciones", "direccionRegional",
                  "dependencia", "horaSalida", "justificacionPersonaUnica", "justificacionSalidaTarde"):
        valor = payload.get(campo)
        if valor is not None and (not isinstance(valor, str) or len(valor) > 2000):
            return f"El campo {campo} debe ser texto de hasta 2000 caracteres"
    return None


@agendas_bp.get("/configuracion")
@requiere_roles(COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def configuracion_agenda():
    try:
        with get_connection() as connection:
            destinos = connection.execute(
                """
                SELECT id_destino, ciudad, departamento
                  FROM destinos
                 ORDER BY LOWER(ciudad), id_destino
                """
            ).fetchall()
            ordenadores = connection.execute("""
                SELECT concat_ws(' ', nombres, apellidos) AS nombre, nombre_rol AS cargo
                FROM usuarios JOIN roles USING (id_rol) WHERE nombre_rol=%s AND estado='activo'
            """, (SUBDIRECTOR_DEL_CENTRO,)).fetchall()
    except psycopg.Error:
        return {"mensaje": "No fue posible consultar la configuración"}, 503

    municipios = [
        {
            "id_municipio": row["id_destino"],
            "nombre": row["ciudad"],
            "departamento": row["departamento"] or "",
            "activo": True,
        }
        for row in destinos
    ]
    return {
        "municipios": municipios,
        "regionales": ["Regional Valle del Cauca"],
        "dependencias": ["Centro de Biotecnología Industrial, Palmira"],
        "ordenador": ordenadores[0] if len(ordenadores) == 1 else None,
        "liquidacionDisponible": True,
    }, 200


@agendas_bp.get("/borradores")
@requiere_roles(COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def listar_borradores():
    documento = get_jwt_identity()
    try:
        with get_connection() as connection:
            agendas = connection.execute(
                """
                SELECT a.id_agenda, a.tipo_agenda,
                       a.fecha_inicio, a.fecha_fin,
                       COALESCE(a.objetivo_desplazamiento, a.objeto_comision, '') AS objetivo,
                       d.ciudad AS entidad_destino
                  FROM agendas AS a
                  JOIN estados_agenda AS e
                    ON e.id_estado_agenda = a.id_estado_agenda
                  LEFT JOIN LATERAL (
                        SELECT ad.id_destino
                          FROM agenda_destinos AS ad
                         WHERE ad.id_agenda = a.id_agenda
                         ORDER BY ad.orden
                         LIMIT 1
                  ) AS principal ON TRUE
                  LEFT JOIN destinos AS d
                    ON d.id_destino = principal.id_destino
                 WHERE a.documento_comisionado = %s
                   AND e.nombre_estado = 'Borrador'
                 ORDER BY a.fecha_creacion DESC
                """,
                (documento,),
            ).fetchall()
    except psycopg.Error:
        return {"mensaje": "No fue posible consultar los borradores"}, 503

    return [
        {
            "id": row["id_agenda"],
            "tipo": row["tipo_agenda"],
            "fechaInicio": str(row["fecha_inicio"]),
            "fechaFin": str(row["fecha_fin"]),
            "entidadDestino": row["entidad_destino"] or row["objetivo"],
            "objetivo": row["objetivo"],
        }
        for row in agendas
    ], 200


@agendas_bp.get("/<int:id_agenda>")
@requiere_roles(*ROLES_OFICIALES)
def consultar_agenda(id_agenda):
    documento = get_jwt_identity()
    try:
        with get_connection() as connection:
            if not puede_consultar(connection, id_agenda, documento, get_jwt()["rol"]):
                return {"mensaje": "Agenda no encontrada"}, 404
            agenda = cargar_agenda(connection, id_agenda)
            firmas = connection.execute("""
                SELECT concat_ws(' ',u.nombres,u.apellidos) AS nombre, f.tipo_firma AS tipo,
                       f.fecha_firma AS fecha, f.version
                FROM firmas_documentos f JOIN usuarios u USING (documento_usuario)
                WHERE f.id_agenda=%s ORDER BY f.id_firma_documento
            """, (id_agenda,)).fetchall()

            destinos = connection.execute(
                """
                SELECT ad.tipo_trayecto, ad.id_destino, ad.orden
                  FROM agenda_destinos AS ad
                 WHERE ad.id_agenda = %s
                 ORDER BY ad.orden
                """,
                (id_agenda,),
            ).fetchall()
            obligaciones = connection.execute(
                """
                SELECT ob.id_obligacion, ob.descripcion
                  FROM agenda_obligaciones AS ao
                  JOIN obligaciones AS ob
                    ON ob.id_obligacion = ao.id_obligacion
                 WHERE ao.id_agenda = %s
                 ORDER BY ob.id_obligacion
                """,
                (id_agenda,),
            ).fetchall()
            dias = connection.execute(
                """
                SELECT id_dia_agenda, fecha, observaciones
                  FROM dias_agenda
                 WHERE id_agenda = %s
                 ORDER BY fecha
                """,
                (id_agenda,),
            ).fetchall()

            datos_formulario = dict(agenda["datos_formulario"])
            trayectos = datos_formulario.pop("trayectosPorFecha", {})
            detalle_dias = []
            for dia in dias:
                actividades = connection.execute(
                    """
                    SELECT hora_inicio, hora_fin, descripcion,
                           desplazamiento_interno
                      FROM actividades
                     WHERE id_dia_agenda = %s
                     ORDER BY hora_inicio NULLS LAST, id_actividad
                    """,
                    (dia["id_dia_agenda"],),
                ).fetchall()
                detalle_dias.append({
                    "fecha": str(dia["fecha"]),
                    **trayectos.get(str(dia["fecha"]), {}),
                    "observaciones": dia["observaciones"] or "",
                    "actividades": [
                        {
                            "horaInicio": str(item["hora_inicio"]) if item["hora_inicio"] else "",
                            "horaFin": str(item["hora_fin"]) if item["hora_fin"] else "",
                            "descripcion": item["descripcion"],
                            "desplazamientoInterno": item["desplazamiento_interno"],
                        }
                        for item in actividades
                    ],
                })
    except psycopg.Error:
        return {"mensaje": "No fue posible consultar la agenda"}, 503

    principal = next(
        (row for row in destinos if row["tipo_trayecto"] == "ida"),
        None,
    )
    return {
        "agenda": {
            "tipo": agenda["tipo_agenda"],
            "version": agenda["version"],
            "comisionado": agenda["comisionado"],
            "esPropia": agenda["documento_comisionado"] == documento,
            "puedeRevisar": puede_revisar(agenda, documento, get_jwt()["rol"]),
            "contrato": agenda["numero_contrato"],
            "objetoContractual": agenda["objeto_contractual"],
            "supervisor": agenda["documento_supervisor"],
            "destino": agenda["destino"],
            "obligacionesDetalle": [{"id":row["id_obligacion"],"descripcion":row["descripcion"]} for row in obligaciones],
            "firmas": [dict(f, fecha=f["fecha"].isoformat() if f["fecha"] else None) for f in firmas],
            "estado": agenda["nombre_estado"],
            "destinoId": str(principal["id_destino"]) if principal else "",
            "entidadDestino": agenda["observaciones"] or "",
            "contactoDestino": "",
            **datos_formulario,
            "fechaElaboracion": str(agenda["fecha_elaboracion"]),
            "fechaInicio": str(agenda["fecha_inicio"]),
            "fechaFin": str(agenda["fecha_fin"]),
            "objetivo": agenda["objetivo_desplazamiento"] or agenda["objeto_comision"] or "",
            "obligaciones": [str(row["id_obligacion"]) for row in obligaciones],
            "dias": detalle_dias,
        }
    }, 200


@agendas_bp.get("/<int:id_agenda>/liquidacion")
@requiere_roles(*ROLES_OFICIALES)
def consultar_liquidacion_agenda(id_agenda):
    from ..services.liquidacion import proyeccion_de_agenda

    with get_connection() as connection:
        if not puede_consultar(connection, id_agenda, get_jwt_identity(), get_jwt()["rol"]):
            return {"mensaje": "Agenda no encontrada"}, 404
        return proyeccion_de_agenda(connection, id_agenda)


@agendas_bp.post("/contratista")
@requiere_roles(COMISIONADO_CONTRATISTA)
def crear_agenda_contratista():
    documento = get_jwt_identity()
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return {"mensaje": "Debe enviar un objeto JSON"}, 400

    inicio, error = parse_fecha(payload.get("fechaInicio"), "fechaInicio")
    if error:
        return {"mensaje": error}, 400
    fin, error = parse_fecha(payload.get("fechaFin"), "fechaFin")
    if error:
        return {"mensaje": error}, 400
    if fin < inicio or (fin - inicio).days >= 366:
        return {"mensaje": "Revisa las fechas. La agenda admite hasta 366 días"}, 400
    if inicio <= datetime.now(timezone(timedelta(hours=-5))).date() + timedelta(days=4):
        return {"mensaje": "La agenda requiere al menos cinco días hábiles de anticipación"}, 400
    error = validar_objetivo_infinitivo(payload.get("objetivo"))
    if error:
        return {"mensaje": error}, 400

    try:
        destino_id = int(payload.get("destinoId"))
    except (TypeError, ValueError):
        return {"mensaje": "El campo destinoId debe ser un identificador válido"}, 400

    for nombre, campo, largo in (
        ("entidadDestino", "entidadDestino", 180),
        ("contactoDestino", "contactoDestino", 150),
        ("objetivo", "objetivo", 2000),
    ):
        error = error_texto(payload.get(nombre), campo, largo)
        if error:
            return {"mensaje": error}, 400

    obligaciones = payload.get("obligaciones")
    if not isinstance(obligaciones, list) or not 1 <= len(obligaciones) <= 3:
        return {"mensaje": "Selecciona entre una y tres obligaciones"}, 400

    try:
        obligacion_ids = [int(item) for item in obligaciones]
    except (TypeError, ValueError):
        return {"mensaje": "Las obligaciones deben ser identificadores válidos"}, 400

    error = validar_detalle(payload, inicio, fin)
    if error:
        return {"mensaje": error}, 400

    if len(set(obligacion_ids)) != len(obligacion_ids):
        return {"mensaje": "Selecciona obligaciones diferentes"}, 400

    try:
        with get_connection() as connection:
            error = validar_anticipacion_habil(inicio, connection)
            if error:
                return {"mensaje": error}, 400
            contrato = connection.execute(
                """
                SELECT id_contrato
                  FROM contratos
                 WHERE documento_contratista = %s
                   AND fecha_inicio <= %s AND fecha_fin >= %s
                 ORDER BY anio DESC, id_contrato DESC
                 LIMIT 1
                """,
                (documento, inicio, fin),
            ).fetchone()
            if contrato is None:
                return {"mensaje": "Se requiere un contrato vigente durante todo el desplazamiento"}, 409

            destino = connection.execute(
                "SELECT id_destino FROM destinos WHERE id_destino = %s",
                (destino_id,),
            ).fetchone()
            if destino is None:
                return {"mensaje": "El municipio seleccionado no existe"}, 400

            validas = connection.execute(
                """
                SELECT id_obligacion
                  FROM obligaciones
                 WHERE id_contrato = %s
                   AND activa
                   AND id_obligacion = ANY(%s)
                """,
                (contrato["id_contrato"], obligacion_ids),
            ).fetchall()
            if len(validas) != len(set(obligacion_ids)):
                return {"mensaje": "Hay obligaciones que no pertenecen al contrato"}, 400

            estado = estado_borrador(connection)
            if estado is None:
                return {"mensaje": "No existe el estado Borrador"}, 503

            cursor = connection.execute(
                """
                INSERT INTO agendas (
                    documento_comisionado, id_estado_agenda, id_contrato,
                    tipo_agenda, fecha_inicio, fecha_fin,
                    objetivo_desplazamiento, observaciones
                ) VALUES (%s, %s, %s, 'contratista', %s, %s, %s, %s)
                RETURNING id_agenda
                """,
                (
                    documento,
                    estado["id_estado_agenda"],
                    contrato["id_contrato"],
                    inicio,
                    fin,
                    payload["objetivo"].strip(),
                    payload["entidadDestino"].strip(),
                ),
            )
            agenda_id = cursor.fetchone()["id_agenda"]
            guardar_campos_formulario(connection, agenda_id, payload)
            connection.execute(
                """
                INSERT INTO agenda_destinos
                    (id_agenda, id_destino, orden, tipo_trayecto)
                VALUES (%s, %s, 1, 'ida')
                """,
                (agenda_id, destino_id),
            )
            for obligacion_id in set(obligacion_ids):
                connection.execute(
                    """
                    INSERT INTO agenda_obligaciones
                        (id_agenda, id_obligacion)
                    VALUES (%s, %s)
                    """,
                    (agenda_id, obligacion_id),
                )
            guardar_detalle(connection, agenda_id, payload.get("dias", []))
            registrar_historial(connection, agenda_id, documento, None, "Borrador")
            connection.commit()
    except psycopg.Error:
        return {"mensaje": "No fue posible guardar el borrador"}, 503

    return {
        "mensaje": "Borrador guardado correctamente",
        "id": agenda_id,
    }, 201


@agendas_bp.post("/funcionario")
@requiere_roles(COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def crear_agenda_funcionario():
    documento = get_jwt_identity()
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return {"mensaje": "Debe enviar un objeto JSON"}, 400

    inicio, error = parse_fecha(payload.get("fechaInicio"), "fechaInicio")
    if error:
        return {"mensaje": error}, 400
    fin, error = parse_fecha(payload.get("fechaFin"), "fechaFin")
    if error:
        return {"mensaje": error}, 400
    if fin < inicio or (fin - inicio).days >= 366:
        return {"mensaje": "Revisa las fechas. La agenda admite hasta 366 días"}, 400
    error = validar_objetivo_infinitivo(payload.get("objetivo"))
    if error:
        return {"mensaje": error}, 400

    try:
        destino_id = int(payload.get("destinoId"))
    except (TypeError, ValueError):
        return {"mensaje": "El campo destinoId debe ser un identificador válido"}, 400

    error = error_texto(payload.get("objetivo"), "objetivo", 2000)
    if error:
        return {"mensaje": error}, 400

    error = validar_detalle(payload, inicio, fin)
    if error:
        return {"mensaje": error}, 400

    try:
        with get_connection() as connection:
            error = validar_anticipacion_habil(inicio, connection)
            if error:
                return {"mensaje": error}, 400
            destino = connection.execute(
                "SELECT id_destino FROM destinos WHERE id_destino = %s",
                (destino_id,),
            ).fetchone()
            if destino is None:
                return {"mensaje": "El municipio seleccionado no existe"}, 400

            estado = estado_borrador(connection)
            if estado is None:
                return {"mensaje": "No existe el estado Borrador"}, 503

            cursor = connection.execute(
                """
                INSERT INTO agendas (
                    documento_comisionado, id_estado_agenda,
                    tipo_agenda, fecha_inicio, fecha_fin,
                    objetivo_desplazamiento, observaciones
                ) VALUES (%s, %s, 'funcionario', %s, %s, %s, %s)
                RETURNING id_agenda
                """,
                (
                    documento,
                    estado["id_estado_agenda"],
                    inicio,
                    fin,
                    payload["objetivo"].strip(),
                    payload.get("entidadDestino") or None,
                ),
            )
            agenda_id = cursor.fetchone()["id_agenda"]
            guardar_campos_formulario(connection, agenda_id, payload)
            connection.execute(
                """
                INSERT INTO agenda_destinos
                    (id_agenda, id_destino, orden, tipo_trayecto)
                VALUES (%s, %s, 1, 'ida')
                """,
                (agenda_id, destino_id),
            )
            guardar_detalle(connection, agenda_id, payload.get("dias", []))
            registrar_historial(connection, agenda_id, documento, None, "Borrador")
            connection.commit()
    except psycopg.Error:
        return {"mensaje": "No fue posible guardar el borrador"}, 503

    return {
        "mensaje": "Borrador guardado correctamente",
        "id": agenda_id,
    }, 201


@agendas_bp.put("/<int:id_agenda>")
@requiere_roles(COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def actualizar_agenda(id_agenda):
    documento = get_jwt_identity()
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return {"mensaje": "Debe enviar un objeto JSON"}, 400

    try:
        with get_connection() as connection:
            agenda = connection.execute(
                """
                SELECT a.id_agenda, a.tipo_agenda
                  FROM agendas AS a
                  JOIN estados_agenda AS e
                    ON e.id_estado_agenda = a.id_estado_agenda
                 WHERE a.id_agenda = %s
                   AND a.documento_comisionado = %s
                   AND e.nombre_estado IN ('Borrador', 'Devuelta')
                 FOR UPDATE OF a
                """,
                (id_agenda, documento),
            ).fetchone()
            if agenda is None:
                return {"mensaje": "Borrador no encontrado"}, 404

            inicio, error = parse_fecha(payload.get("fechaInicio"), "fechaInicio")
            if error:
                return {"mensaje": error}, 400
            fin, error = parse_fecha(payload.get("fechaFin"), "fechaFin")
            if error:
                return {"mensaje": error}, 400
            if fin < inicio or (fin - inicio).days >= 366:
                return {"mensaje": "Revisa las fechas. La agenda admite hasta 366 días"}, 400

            objetivo = payload.get("objetivo")
            error = error_texto(objetivo, "objetivo", 2000)
            if error:
                return {"mensaje": error}, 400
            error = validar_objetivo_infinitivo(objetivo)
            if error:
                return {"mensaje": error}, 400
            error = validar_anticipacion_habil(inicio, connection)
            if error:
                return {"mensaje": error}, 400
            if agenda["tipo_agenda"] == "contratista" and not connection.execute("""
                SELECT 1 FROM agendas JOIN contratos USING (id_contrato)
                WHERE id_agenda=%s AND contratos.fecha_inicio<=%s AND contratos.fecha_fin>=%s
            """, (id_agenda, inicio, fin)).fetchone():
                return {"mensaje":"El desplazamiento excede la vigencia del contrato"}, 400

            error = validar_detalle(payload, inicio, fin)
            if error:
                return {"mensaje": error}, 400
            if agenda["tipo_agenda"] == "contratista":
                obligaciones = payload.get("obligaciones")
                if not isinstance(obligaciones, list) or not 1 <= len(obligaciones) <= 3:
                    return {"mensaje": "Selecciona entre una y tres obligaciones"}, 400

            connection.execute(
                """
                UPDATE agendas
                   SET fecha_inicio = %s,
                       fecha_fin = %s,
                       objetivo_desplazamiento = %s,
                       observaciones = %s,
                       objeto_comision = %s
                 WHERE id_agenda = %s
                """,
                (
                    inicio,
                    fin,
                    objetivo.strip(),
                    payload.get("entidadDestino") or None,
                    objetivo.strip() if agenda["tipo_agenda"] == "funcionario" else None,
                    id_agenda,
                ),
            )
            if payload.get("destinoId"):
                try:
                    destino_id = int(payload["destinoId"])
                except (TypeError, ValueError):
                    connection.rollback()
                    return {"mensaje": "El destino no es válido"}, 400
                destino = connection.execute(
                    "SELECT id_destino FROM destinos WHERE id_destino = %s",
                    (destino_id,),
                ).fetchone()
                if destino is None:
                    connection.rollback()
                    return {"mensaje": "El destino no existe"}, 400
                connection.execute(
                    "DELETE FROM agenda_destinos WHERE id_agenda = %s AND tipo_trayecto = 'ida' AND orden = 1",
                    (id_agenda,),
                )
                connection.execute(
                    """
                    INSERT INTO agenda_destinos
                        (id_agenda, id_destino, orden, tipo_trayecto)
                    VALUES (%s, %s, 1, 'ida')
                    """,
                    (id_agenda, destino_id),
                )

            obligaciones = payload.get("obligaciones")
            if agenda["tipo_agenda"] == "contratista":
                try:
                    obligacion_ids = [int(item) for item in obligaciones]
                except (TypeError, ValueError):
                    connection.rollback()
                    return {"mensaje": "Las obligaciones no son válidas"}, 400
                agenda_propietario = connection.execute(
                    """
                    SELECT id_contrato
                      FROM agendas
                     WHERE id_agenda = %s
                    """,
                    (id_agenda,),
                ).fetchone()
                if agenda_propietario and agenda_propietario["id_contrato"]:
                    validas = connection.execute(
                        """
                        SELECT id_obligacion
                          FROM obligaciones
                         WHERE id_contrato = %s
                           AND activa
                           AND id_obligacion = ANY(%s)
                        """,
                        (agenda_propietario["id_contrato"], obligacion_ids),
                    ).fetchall()
                    if len(validas) != len(obligacion_ids):
                        connection.rollback()
                        return {"mensaje": "Hay obligaciones que no pertenecen al contrato"}, 400
                connection.execute(
                    "DELETE FROM agenda_obligaciones WHERE id_agenda = %s",
                    (id_agenda,),
                )
                for obligacion_id in set(obligacion_ids):
                    connection.execute(
                        """
                        INSERT INTO agenda_obligaciones
                            (id_agenda, id_obligacion)
                        VALUES (%s, %s)
                        """,
                        (id_agenda, obligacion_id),
                    )

            if "dias" in payload:
                guardar_detalle(connection, id_agenda, payload["dias"], actualizar=True)
            guardar_campos_formulario(connection, id_agenda, payload)
            connection.commit()
    except psycopg.Error:
        return {"mensaje": "No fue posible actualizar el borrador"}, 503

    return {"mensaje": "Borrador actualizado correctamente", "id": id_agenda}, 200


@agendas_bp.post("/liquidacion/preview")
@requiere_roles(COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def preview_liquidacion():
    from ..services.liquidacion import vista_previa
    return vista_previa()


@agendas_bp.get("/mis-agendas")
@requiere_roles(COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def listar_mis_agendas():
    documento = get_jwt_identity()
    try:
        with get_connection() as connection:
            filas = connection.execute(
                """
                SELECT a.id_agenda, a.tipo_agenda, a.fecha_inicio, a.fecha_fin,
                       a.fecha_creacion, e.nombre_estado,
                       d.ciudad AS destino
                  FROM agendas AS a
                  JOIN estados_agenda AS e
                    ON e.id_estado_agenda = a.id_estado_agenda
                  LEFT JOIN LATERAL (
                        SELECT ad.id_destino
                          FROM agenda_destinos AS ad
                         WHERE ad.id_agenda = a.id_agenda
                         ORDER BY ad.orden
                         LIMIT 1
                  ) AS principal ON TRUE
                  LEFT JOIN destinos AS d ON d.id_destino = principal.id_destino
                 WHERE a.documento_comisionado = %s
                 ORDER BY a.fecha_creacion DESC
                """,
                (documento,),
            ).fetchall()
    except psycopg.Error:
        return {"mensaje": "No fue posible consultar las agendas"}, 503
    return {"agendas": [
        {
            "id": fila["id_agenda"],
            "tipo": fila["tipo_agenda"],
            "destino": fila["destino"] or "",
            "fechaInicio": str(fila["fecha_inicio"]),
            "fechaFin": str(fila["fecha_fin"]),
            "estado": fila["nombre_estado"],
            "actualizacion": fila["fecha_creacion"].isoformat(),
        }
        for fila in filas
    ]}, 200


@agendas_bp.get("/<int:id_agenda>/observaciones")
@requiere_roles(COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
def listar_observaciones_agenda(id_agenda):
    documento = get_jwt_identity()
    try:
        with get_connection() as connection:
            agenda = connection.execute(
                "SELECT id_agenda FROM agendas WHERE id_agenda = %s AND documento_comisionado = %s",
                (id_agenda, documento),
            ).fetchone()
            if agenda is None:
                return {"mensaje": "Agenda no encontrada"}, 404
            filas = connection.execute(
                """
                SELECT decision, observacion, fecha_revision
                  FROM revisiones_agenda
                 WHERE id_agenda = %s
                 ORDER BY fecha_revision DESC
                """,
                (id_agenda,),
            ).fetchall()
    except psycopg.Error:
        return {"mensaje": "No fue posible consultar las observaciones"}, 503
    return {"observaciones": [
        {
            "decision": fila["decision"],
            "observacion": fila["observacion"] or "",
            "fecha": fila["fecha_revision"].isoformat(),
        }
        for fila in filas
    ]}, 200


from .flujos_agenda import flujos_bp
agendas_bp.register_blueprint(flujos_bp)
