from datetime import time
from hashlib import sha256
import json

from flask import Blueprint, request
from flask_jwt_extended import get_jwt, get_jwt_identity

from ..database import get_connection
from ..services.acceso_agenda import cargar_agenda, cargar_bandeja, puede_consultar, puede_revisar
from ..services.avisos import notificar, registrar_historial, usuarios_del_rol
from ..utils.permisos import (
    AREA_DE_VIATICOS, COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO,
    COORDINADOR_ACADEMICO, ROLES_OFICIALES, SUBDIRECTOR_DEL_CENTRO,
    SUPERVISOR_DEL_CONTRATO, requiere_roles,
)
from .agendas import (
    error_texto, estado_borrador, guardar_campos_formulario, parse_fecha, validar_anticipacion_habil,
    validar_objetivo_infinitivo,
)

flujos_bp = Blueprint("flujos", __name__)
COMISIONADOS = (COMISIONADO_CONTRATISTA, COMISIONADO_FUNCIONARIO, COORDINADOR_ACADEMICO)
REVISORES = (SUPERVISOR_DEL_CONTRATO, COORDINADOR_ACADEMICO, AREA_DE_VIATICOS, SUBDIRECTOR_DEL_CENTRO)


@flujos_bp.get("/revision")
@requiere_roles(*REVISORES)
def bandeja_revision():
    documento, rol = get_jwt_identity(), get_jwt()["rol"]
    historial = request.args.get("historial") == "1"
    with get_connection() as connection:
        candidatas = cargar_bandeja(connection, documento, historial)
        resultados = []
        for agenda in candidatas:
            if not historial and not puede_revisar(agenda, documento, rol):
                continue
            resultados.append({
                "id": agenda["id_agenda"], "tipo": agenda["tipo_agenda"],
                "comisionado": agenda["comisionado"], "destino": agenda["destino"],
                "fechaInicio": agenda["fecha_inicio"].isoformat(),
                "fechaFin": agenda["fecha_fin"].isoformat(),
                "estado": agenda["nombre_estado"], "recepcion": agenda["fecha_creacion"].isoformat(),
            })
    return {"agendas": resultados}


class ErrorFlujo(Exception):
    def __init__(self, mensaje, codigo=409):
        self.mensaje = mensaje
        self.codigo = codigo


@flujos_bp.errorhandler(ErrorFlujo)
def responder_error(error):
    return {"mensaje": error.mensaje}, error.codigo


def exigir(condicion, mensaje, codigo=409):
    if not condicion:
        raise ErrorFlujo(mensaje, codigo)


def objeto_json():
    datos = request.get_json(silent=True)
    exigir(isinstance(datos, dict), "Debe enviar un objeto JSON", 400)
    return datos


def observacion_de(datos, obligatoria):
    valor = datos.get("observacion") or ""
    exigir(isinstance(valor, str) and len(valor) <= 2000, "La observación admite hasta 2000 caracteres", 400)
    valor = valor.strip()
    exigir(valor or not obligatoria, "La devolución requiere una observación", 400)
    return valor or None


def requiere_excepcion(conn, agenda):
    return bool(conn.execute("""
        SELECT 1 FROM generate_series(%s::timestamp,%s::timestamp,interval '1 day') d
        LEFT JOIN dias_festivos f ON f.fecha=d::date
        WHERE extract(isodow from d)=7 OR f.fecha IS NOT NULL LIMIT 1
    """, (agenda["fecha_inicio"], agenda["fecha_fin"])).fetchone())


@flujos_bp.get("/excepciones")
@requiere_roles(COORDINADOR_ACADEMICO, SUBDIRECTOR_DEL_CENTRO)
def listar_excepciones():
    doc, rol = get_jwt_identity(), get_jwt()["rol"]
    with get_connection() as conn:
        candidatas = conn.execute("""
            SELECT a.id_agenda FROM agendas a JOIN usuarios u ON u.documento_usuario=a.documento_comisionado
            JOIN estados_agenda e USING (id_estado_agenda)
            WHERE e.nombre_estado IN ('Borrador','Devuelta') AND
            ((%s AND (u.documento_coordinador=%s OR u.documento_usuario=%s))
              OR (NOT %s AND EXISTS (SELECT 1 FROM excepciones_agenda x
                  WHERE x.id_agenda=a.id_agenda AND x.estado='pendiente')))
            ORDER BY a.fecha_inicio,a.id_agenda
        """, (rol==COORDINADOR_ACADEMICO,doc,doc,rol==COORDINADOR_ACADEMICO)).fetchall()
        resultados = []
        for candidata in candidatas:
            a = cargar_agenda(conn,candidata["id_agenda"])
            if not a or not a["id_destino"] or not requiere_excepcion(conn,a):
                continue
            fila = conn.execute("""
                SELECT id_excepcion,estado,justificacion,observacion FROM excepciones_agenda
                WHERE id_agenda=%s AND fecha_inicio=%s AND fecha_fin=%s AND id_destino=%s
                ORDER BY id_excepcion DESC LIMIT 1
            """,(a["id_agenda"],a["fecha_inicio"],a["fecha_fin"],a["id_destino"])).fetchone()
            if rol == SUBDIRECTOR_DEL_CENTRO and (not fila or fila["estado"] != "pendiente"):
                continue
            resultados.append(dict(fila or {}, agenda=a["id_agenda"], comisionado=a["comisionado"],
                                  destino=a["destino"], inicio=str(a["fecha_inicio"]), fin=str(a["fecha_fin"])))
    return {"solicitudes": resultados}


@flujos_bp.post("/<int:id_agenda>/excepciones")
@requiere_roles(COORDINADOR_ACADEMICO)
def solicitar_excepcion(id_agenda):
    datos = objeto_json()
    justificacion = datos.get("justificacion")
    error = error_texto(justificacion,"justificación",2000)
    exigir(not error,error,400)
    doc = get_jwt_identity()
    with get_connection() as conn:
        a = cargar_agenda(conn,id_agenda,bloquear=True)
        exigir(a and doc in (a["documento_coordinador"],a["documento_comisionado"]), "Agenda no encontrada",404)
        exigir(a["nombre_estado"] in ("Borrador","Devuelta") and a["id_destino"] and requiere_excepcion(conn,a),
               "La agenda debe estar abierta e incluir un domingo o festivo")
        fila = conn.execute("""
            INSERT INTO excepciones_agenda(id_agenda,fecha_inicio,fecha_fin,id_destino,justificacion,documento_solicitante,estado)
            VALUES (%s,%s,%s,%s,%s,%s,'pendiente') ON CONFLICT DO NOTHING RETURNING id_excepcion
        """,(id_agenda,a["fecha_inicio"],a["fecha_fin"],a["id_destino"],justificacion.strip(),doc)).fetchone()
        exigir(fila,"Ya existe una solicitud pendiente o aprobada para este destino y fechas")
        notificar(conn,id_agenda,usuarios_del_rol(conn,SUBDIRECTOR_DEL_CENTRO),
                  "Autorización excepcional pendiente","Revisa la solicitud en Autorizaciones excepcionales.")
    return {"mensaje":"Solicitud de autorización enviada"},201


@flujos_bp.post("/excepciones/<int:identificador>/decision")
@requiere_roles(SUBDIRECTOR_DEL_CENTRO)
def decidir_excepcion(identificador):
    accion = request.form.get("accion")
    exigir(accion in ("aprobar","devolver"),"Selecciona una decisión válida",400)
    observacion = observacion_de(request.form,accion=="devolver")
    soporte = None
    if accion=="aprobar":
        archivo = request.files.get("soporte")
        exigir(archivo is not None,"Adjunta el soporte de autorización en PDF",400)
        soporte = archivo.stream.read(1_048_577)
        exigir(len(soporte)<=1_048_576,"El soporte supera 1 MB",413)
        exigir(soporte.startswith(b"%PDF-") and soporte.rstrip().endswith(b"%%EOF"),"El soporte debe ser PDF",415)
    doc = get_jwt_identity()
    with get_connection() as conn:
        fila = conn.execute("SELECT * FROM excepciones_agenda WHERE id_excepcion=%s FOR UPDATE",(identificador,)).fetchone()
        exigir(fila,"Solicitud no encontrada",404)
        exigir(fila["estado"]=="pendiente" and fila["documento_solicitante"]!=doc,"La solicitud no puede decidirse")
        a = cargar_agenda(conn,fila["id_agenda"],bloquear=True)
        exigir(a["nombre_estado"] in ("Borrador","Devuelta") and
               all(a[k]==fila[k] for k in ("fecha_inicio","fecha_fin","id_destino")),"La agenda cambió desde la solicitud")
        estado = "aprobada" if accion=="aprobar" else "devuelta"
        conn.execute("""
            UPDATE excepciones_agenda SET estado=%s,documento_decisor=%s,fecha_decision=now(),observacion=%s,soporte_pdf=%s
            WHERE id_excepcion=%s
        """,(estado,doc,observacion,soporte,identificador))
        notificar(conn,a["id_agenda"],[fila["documento_solicitante"],a["documento_comisionado"]],
                  "Autorización excepcional "+estado,observacion or "Puedes continuar el trámite de la agenda.")
    return {"mensaje":"Decisión registrada"}


def exigir_envio_completo(conn, a):
    inicio, fin = a["fecha_inicio"], a["fecha_fin"]
    error = validar_anticipacion_habil(inicio, conn)
    exigir(not error, error)
    if requiere_excepcion(conn, a):
        permiso = conn.execute("""
            SELECT 1 FROM excepciones_agenda
            WHERE id_agenda=%s AND fecha_inicio=%s AND fecha_fin=%s AND id_destino=%s
              AND estado='aprobada' AND soporte_pdf IS NOT NULL
        """, (a["id_agenda"], inicio, fin, a["id_destino"])).fetchone()
        exigir(permiso, "Un domingo o festivo requiere autorización de subdirección con soporte")
    datos = a["datos_formulario"]
    objetivo = a["objetivo_desplazamiento"] or a["objeto_comision"]
    exigir(not validar_objetivo_infinitivo(objetivo), "El objetivo debe iniciar con un verbo en infinitivo")
    exigir(a["id_destino"] and a["observaciones"], "Completa el municipio y la entidad de destino")
    contacto = datos.get("contactoDestino") or ""
    exigir(isinstance(contacto, str) and any(c.isalpha() for c in contacto),
           "Registra el nombre del contacto responsable en el destino")
    if a["tipo_agenda"] == "contratista":
        exigir(a["inicio_contrato"] and a["fin_contrato"] and
               a["inicio_contrato"] <= inicio <= fin <= a["fin_contrato"],
               "El contrato debe estar vigente durante todo el desplazamiento")
        n = conn.execute("""
            SELECT count(*) AS n FROM agenda_obligaciones ao JOIN obligaciones o USING (id_obligacion)
            WHERE ao.id_agenda=%s AND o.id_contrato=%s AND o.activa
        """, (a["id_agenda"], a["id_contrato"])).fetchone()["n"]
        exigir(1 <= n <= 3, "Selecciona de una a tres obligaciones vigentes del contrato")
    else:
        try:
            hora = time.fromisoformat(datos.get("horaSalida") or "")
        except (TypeError, ValueError):
            raise ErrorFlujo("Registra la hora de salida")
        exigir(not hora.tzinfo, "Ingresa la hora local de salida")
        exigir(hora <= time(12) or (datos.get("justificacionSalidaTarde") or "").strip(),
               "Justifica la salida después del mediodía")
        exigir(not datos.get("viajaSolo") or (datos.get("justificacionPersonaUnica") or "").strip(),
               "Justifica la asistencia de una sola persona")
    dias = conn.execute("""
        SELECT d.fecha,count(ac.id_actividad) AS n FROM dias_agenda d
        LEFT JOIN actividades ac USING (id_dia_agenda) WHERE d.id_agenda=%s
        GROUP BY d.fecha ORDER BY d.fecha
    """, (a["id_agenda"],)).fetchall()
    exigir(len(dias) == (fin-inicio).days+1 and dias[0]["fecha"] == inicio and
           dias[-1]["fecha"] == fin and all(d["n"] for d in dias),
           "Registra al menos una actividad para cada día del desplazamiento")
    rutas = datos.get("trayectosPorFecha", {})
    ids = set()
    for dia in dias:
        rutas_dia = rutas.get(str(dia["fecha"]), {})
        for tramo in ("ida", "regreso"):
            ruta = rutas_dia.get(tramo) or {}
            if not ruta:
                continue
            exigir(isinstance(ruta,dict) and ruta.get("medio") in ("terrestre","aereo","fluvial"),
                   "Selecciona el medio de cada trayecto")
            for campo in ("origenId", "destinoId"):
                valor = str(ruta.get(campo))
                exigir(valor.isascii() and valor.isdigit() and len(valor) < 19,
                       "Selecciona municipios válidos para los trayectos")
                ids.add(int(valor))
    municipios = conn.execute("SELECT id_destino,ciudad FROM destinos WHERE id_destino=ANY(%s)", (list(ids),)).fetchall()
    exigir(len(municipios)==len(ids), "Un municipio de la ruta no existe")
    palma = {str(m["id_destino"]) for m in municipios if m["ciudad"].strip().casefold()=="palmira"}
    primera = rutas.get(str(inicio), {}).get("ida", {})
    ultima = rutas.get(str(fin), {}).get("regreso", {})
    exigir(str(primera.get("origenId")) in palma and str(ultima.get("destinoId")) in palma,
           "La ruta debe salir de Palmira el primer día y regresar a Palmira el último día")
    exigir(str(primera.get("destinoId")) == str(a["id_destino"]) and
           str(ultima.get("origenId")) == str(a["id_destino"]),
           "La ruta principal debe corresponder al destino de la agenda")


def firmar(conn, a, doc, tipo):
    persona = conn.execute("SELECT firma_perfil FROM usuarios WHERE documento_usuario=%s", (doc,)).fetchone()
    exigir(persona and persona["firma_perfil"], "Guarda tu firma en Mi perfil antes de continuar")
    conn.execute("""
        INSERT INTO firmas_documentos(id_agenda,documento_usuario,tipo_firma,archivo_firma_url,fecha_firma,version)
        SELECT %s,%s,%s,%s,CURRENT_TIMESTAMP,%s
        WHERE NOT EXISTS (
            SELECT 1 FROM firmas_documentos WHERE id_agenda=%s AND documento_usuario=%s
              AND tipo_firma=%s AND version=%s
        )
    """, (a["id_agenda"],doc,tipo,persona["firma_perfil"],a["version"],
          a["id_agenda"],doc,tipo,a["version"]))


def cambiar_estado(conn, a, doc, nuevo, comentario=None):
    estado = conn.execute("SELECT id_estado_agenda FROM estados_agenda WHERE nombre_estado=%s", (nuevo,)).fetchone()
    exigir(estado, "El estado de destino no está configurado", 503)
    conn.execute("UPDATE agendas SET id_estado_agenda=%s WHERE id_agenda=%s",
                 (estado["id_estado_agenda"],a["id_agenda"]))
    registrar_historial(conn,a["id_agenda"],doc,a["nombre_estado"],nuevo,comentario)
    destinatarios = [a["documento_comisionado"]]
    if nuevo == "Enviada a supervisor":
        destinatarios.append(a["documento_supervisor"])
    elif nuevo in ("En revisión de coordinación","Devuelta a coordinación"):
        destinatarios.append(a["documento_coordinador"])
    elif nuevo == "En firma del subdirector":
        destinatarios += usuarios_del_rol(conn,SUBDIRECTOR_DEL_CENTRO)
    if nuevo == "En revisión de viáticos" or (a["tipo_agenda"]=="funcionario" and
        nuevo in ("En revisión de coordinación","En firma del subdirector") and a["version_verificada_viaticos"] != a["version"]):
        destinatarios += usuarios_del_rol(conn,AREA_DE_VIATICOS)
    notificar(conn,a["id_agenda"],destinatarios, f"Agenda {a['id_agenda']} · {nuevo}",
              comentario or f"La agenda pasó al estado {nuevo}.")


@flujos_bp.post("/<int:id_agenda>/enviar")
@requiere_roles(*COMISIONADOS)
def enviar(id_agenda):
    doc = get_jwt_identity()
    with get_connection() as conn:
        a = cargar_agenda(conn,id_agenda,bloquear=True)
        exigir(a and a["documento_comisionado"]==doc,"Agenda no encontrada",404)
        exigir(a["nombre_estado"] in ("Borrador","Devuelta"), "La agenda no admite envío en su estado actual")
        exigir_envio_completo(conn,a)
        if a["tipo_agenda"]=="contratista":
            exigir(a["documento_supervisor"],"El contrato requiere un supervisor vigente")
            nuevo="Enviada a supervisor"
        elif a["rol_comisionado"]==COORDINADOR_ACADEMICO:
            nuevo="En firma del subdirector"
        else:
            exigir(a["documento_coordinador"],"El funcionario requiere un coordinador académico asignado")
            nuevo="En revisión de coordinación"
        a["version"] += 1
        conn.execute("UPDATE agendas SET version=%s WHERE id_agenda=%s",(a["version"],id_agenda))
        firmar(conn,a,doc,"Comisionado")
        cambiar_estado(conn,a,doc,nuevo)
    return {"mensaje":"Agenda firmada y enviada","estado":nuevo}


def revisar(conn, id_agenda, doc, rol, accion, observacion):
    a = cargar_agenda(conn,id_agenda,bloquear=True)
    exigir(a, "Agenda no encontrada", 404)
    exigir(puede_revisar(a,doc,rol), "La agenda no corresponde a su bandeja de revisión", 403)
    estado = a["nombre_estado"]
    if accion == "devolver":
        if rol == AREA_DE_VIATICOS and a["tipo_agenda"] == "contratista":
            nuevo = "Enviada a supervisor"
        elif rol == SUBDIRECTOR_DEL_CENTRO and a["tipo_agenda"] == "contratista":
            exigir(a["documento_coordinador"], "Asigna el coordinador académico que recibirá la devolución")
            nuevo = "Devuelta a coordinación"
        else:
            nuevo = "Devuelta"
    elif estado == "Enviada a supervisor":
        firmar(conn,a,doc,"Supervisor")
        nuevo = "En revisión de viáticos"
    elif rol == AREA_DE_VIATICOS:
        conn.execute("UPDATE agendas SET version_verificada_viaticos=version WHERE id_agenda=%s",(id_agenda,))
        a["version_verificada_viaticos"] = a["version"]
        nuevo = "En firma del subdirector" if estado=="En revisión de viáticos" else estado
    elif rol == COORDINADOR_ACADEMICO:
        exigir(estado!="Devuelta a coordinación","Devuelve al comisionado la agenda que requiere corrección")
        nuevo = "En firma del subdirector"
    else:
        exigir(a["version_verificada_viaticos"] == a["version"],
               "Viáticos debe verificar el diligenciamiento de esta versión")
        firmas = {r["tipo_firma"] for r in conn.execute("""
            SELECT tipo_firma FROM firmas_documentos WHERE id_agenda=%s AND version=%s
        """,(id_agenda,a["version"])).fetchall()}
        exigir("Comisionado" in firmas and (a["tipo_agenda"]!="contratista" or "Supervisor" in firmas),
               "Faltan firmas de esta versión")
        from ..services.liquidacion import registrar_proyeccion
        proyeccion = registrar_proyeccion(conn,id_agenda)
        exigir(not proyeccion["pendientes"], "Completa el cálculo: " + " ".join(proyeccion["pendientes"]))
        firmar(conn,a,doc,"Subdirector")
        nuevo = "Aprobada"
    conn.execute("""
        INSERT INTO revisiones_agenda(id_agenda,documento_revisor,decision,observacion)
        VALUES (%s,%s,%s,%s)
    """,(id_agenda,doc,"aprobada" if accion=="aprobar" else "devuelta",observacion))
    cambiar_estado(conn,a,doc,nuevo,observacion or ("Diligenciamiento verificado por viáticos" if rol==AREA_DE_VIATICOS else None))
    return nuevo


@flujos_bp.post("/<int:id_agenda>/revision")
@requiere_roles(*REVISORES)
def revision_individual(id_agenda):
    datos = objeto_json()
    accion = datos.get("accion")
    exigir(accion in ("aprobar","devolver"), "Selecciona aprobar o devolver", 400)
    observacion = observacion_de(datos, accion=="devolver")
    with get_connection() as conn:
        estado = revisar(conn,id_agenda,get_jwt_identity(),get_jwt()["rol"],accion,observacion)
    return {"mensaje":"Revisión registrada","estado":estado}


def contratos_equipo(connection, supervisor, inicio=None, fin=None):
    return connection.execute("""
        SELECT c.id_contrato, u.documento_usuario AS documento,
               concat_ws(' ', u.nombres, u.apellidos) AS nombre
          FROM contratos c JOIN usuarios u ON u.documento_usuario = c.documento_contratista
          JOIN roles r USING (id_rol)
         WHERE supervisor_vigente(c.id_contrato) = %s AND u.estado = 'activo'
           AND r.nombre_rol = %s AND u.documento_usuario <> %s
           AND c.fecha_inicio <= coalesce(%s::date, (now() AT TIME ZONE 'America/Bogota')::date)
           AND c.fecha_fin >= coalesce(%s::date, (now() AT TIME ZONE 'America/Bogota')::date)
         ORDER BY u.nombres, u.apellidos, c.id_contrato
        """, (supervisor, COMISIONADO_CONTRATISTA, supervisor, inicio, fin)).fetchall()


@flujos_bp.get("/equipo")
@requiere_roles(SUPERVISOR_DEL_CONTRATO, COORDINADOR_ACADEMICO)
def listar_equipo():
    with get_connection() as connection:
        equipo = contratos_equipo(connection, get_jwt_identity())
        municipios = connection.execute("""
            SELECT id_destino AS id_municipio, ciudad AS nombre
              FROM destinos ORDER BY ciudad, id_destino
        """).fetchall()
    return {"instructores": list({p["documento"]: p for p in equipo}.values()), "municipios": municipios}


@flujos_bp.post("/masivas")
@requiere_roles(SUPERVISOR_DEL_CONTRATO, COORDINADOR_ACADEMICO)
def crear_masivas():
    datos = objeto_json()
    documentos = datos.get("documentos")
    exigir(isinstance(documentos, list) and 1 <= len(documentos) <= 100
           and all(isinstance(doc, str) and 0 < len(doc) <= 30 for doc in documentos)
           and len(set(documentos)) == len(documentos), "Selecciona integrantes distintos del equipo", 400)
    for campo, limite in (("objetivo", 2000), ("entidadDestino", 180), ("contactoDestino", 150)):
        error = error_texto(datos.get(campo), campo, limite)
        exigir(not error, error, 400)
        datos[campo] = datos[campo].strip()
    error = validar_objetivo_infinitivo(datos["objetivo"])
    exigir(not error, error, 400)
    inicio, error = parse_fecha(datos.get("fechaInicio"), "fechaInicio")
    exigir(not error, error, 400)
    fin, error = parse_fecha(datos.get("fechaFin"), "fechaFin")
    exigir(not error, error, 400)
    exigir(0 <= (fin - inicio).days <= 365, "Revisa el rango de desplazamiento", 400)
    destino = str(datos.get("destinoId", ""))
    exigir(destino.isascii() and destino.isdecimal() and len(destino) <= 18, "Selecciona un destino válido", 400)
    supervisor = get_jwt_identity()
    ids = []
    with get_connection() as connection:
        error = validar_anticipacion_habil(inicio, connection)
        exigir(not error, error, 400)
        exigir(connection.execute("SELECT 1 FROM destinos WHERE id_destino=%s", (int(destino),)).fetchone(),
               "El municipio no existe", 400)
        contratos = {}
        for fila in contratos_equipo(connection, supervisor, inicio, fin):
            contratos.setdefault(fila["documento"], []).append(fila["id_contrato"])
        estado = estado_borrador(connection)
        exigir(estado, "El estado Borrador no está configurado", 503)
        for doc in sorted(documentos):
            asignados = contratos.get(doc, [])
            exigir(len(asignados) == 1, "Cada integrante debe tener un único contrato vigente a tu cargo")
            contrato = asignados[0]
            clave = sha256(json.dumps([doc, contrato, int(destino), inicio.isoformat(), fin.isoformat(),
                                      datos["objetivo"], datos["entidadDestino"], datos["contactoDestino"]],
                                     ensure_ascii=False).encode()).hexdigest()
            nueva = connection.execute("""
                INSERT INTO agendas (documento_comisionado, id_estado_agenda, id_contrato, tipo_agenda,
                                     fecha_inicio, fecha_fin, objetivo_desplazamiento, observaciones, clave_masiva)
                VALUES (%s,%s,%s,'contratista',%s,%s,%s,%s,%s)
                ON CONFLICT (clave_masiva) DO NOTHING RETURNING id_agenda
            """, (doc, estado["id_estado_agenda"], contrato, inicio, fin,
                  datos["objetivo"], datos["entidadDestino"], clave)).fetchone()
            if nueva is None:
                existente = connection.execute("SELECT id_agenda FROM agendas WHERE clave_masiva=%s", (clave,)).fetchone()
                ids.append(existente["id_agenda"])
                continue
            agenda_id = nueva["id_agenda"]
            ids.append(agenda_id)
            guardar_campos_formulario(connection, agenda_id, datos)
            connection.execute("""
                INSERT INTO agenda_destinos (id_agenda, id_destino, orden, tipo_trayecto)
                VALUES (%s,%s,1,'ida')
            """, (agenda_id, int(destino)))
            registrar_historial(connection, agenda_id, supervisor, None, "Borrador", "Creación masiva")
            notificar(connection, agenda_id, [doc], "Borrador de agenda disponible",
                      "Completa los datos, el detalle diario y tu firma antes de enviar.")
    return {"ids": ids}, 201


@flujos_bp.post("/devolucion-masiva")
@requiere_roles(AREA_DE_VIATICOS,SUPERVISOR_DEL_CONTRATO)
def devolucion_masiva():
    datos = objeto_json()
    obs = observacion_de(datos, True)
    ids = datos.get("ids")
    exigir(isinstance(ids,list) and ids and all(type(i) is int and 0<i<2**63 for i in ids)
           and len(set(ids))==len(ids),"Selecciona agendas diferentes",400)
    with get_connection() as conn:
        for agenda_id in sorted(ids):
            revisar(conn,agenda_id,get_jwt_identity(),get_jwt()["rol"],"devolver",obs)
    return {"mensaje":"Agendas devueltas","ids":ids}


@flujos_bp.get("/<int:id_agenda>/historial")
@requiere_roles(*ROLES_OFICIALES)
def historial(id_agenda):
    with get_connection() as conn:
        exigir(puede_consultar(conn,id_agenda,get_jwt_identity(),get_jwt()["rol"]),"Agenda no encontrada",404)
        filas = conn.execute("""
            SELECT concat_ws(' ',u.nombres,u.apellidos) AS actor,h.estado_anterior AS anterior,
                   h.estado_nuevo AS estado,h.fecha_evento AS fecha,h.comentario
              FROM historial_agenda h JOIN usuarios u USING (documento_usuario)
             WHERE h.id_agenda=%s ORDER BY h.id_historial
        """,(id_agenda,)).fetchall()
    return {"historial":[dict(f,fecha=f["fecha"].isoformat()) for f in filas]}
