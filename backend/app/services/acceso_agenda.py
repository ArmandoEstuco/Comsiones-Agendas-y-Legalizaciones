from ..utils.permisos import (
    AREA_DE_VIATICOS, COORDINADOR_ACADEMICO, SUBDIRECTOR_DEL_CENTRO,
    SUPERVISOR_DEL_CONTRATO,
)


def puede_revisar(agenda, documento, rol):
    if documento == agenda["documento_comisionado"]:
        return False
    estado = agenda["nombre_estado"]
    if rol in (SUPERVISOR_DEL_CONTRATO, COORDINADOR_ACADEMICO):
        if estado == "Enviada a supervisor":
            return documento == agenda["documento_supervisor"]
        return (rol == COORDINADOR_ACADEMICO and
                estado in ("En revisión de coordinación", "Devuelta a coordinación") and
                documento == agenda["documento_coordinador"])
    if rol == AREA_DE_VIATICOS:
        if estado == "En revisión de viáticos":
            return True
        return (agenda["tipo_agenda"] == "funcionario" and
                estado in ("En revisión de coordinación", "En firma del subdirector") and
                agenda["version_verificada_viaticos"] != agenda["version"])
    return rol == SUBDIRECTOR_DEL_CENTRO and estado == "En firma del subdirector"


CONSULTA_AGENDAS = """
        SELECT a.*, e.nombre_estado, supervisor_vigente(a.id_contrato) AS documento_supervisor,
               u.documento_coordinador, r.nombre_rol AS rol_comisionado,
               concat_ws(' ',u.nombres,u.apellidos) AS comisionado,
               c.numero_contrato, c.objeto_contractual, c.fecha_inicio AS inicio_contrato,
               c.fecha_fin AS fin_contrato, d.id_destino, d.ciudad AS destino
          FROM agendas a JOIN estados_agenda e USING (id_estado_agenda)
          JOIN usuarios u ON u.documento_usuario=a.documento_comisionado
          JOIN roles r USING (id_rol)
          LEFT JOIN contratos c USING (id_contrato)
          LEFT JOIN LATERAL (
              SELECT d.id_destino,d.ciudad FROM agenda_destinos ad JOIN destinos d USING (id_destino)
              WHERE ad.id_agenda=a.id_agenda AND ad.tipo_trayecto='ida'
              ORDER BY ad.orden,ad.id_agenda_destino LIMIT 1
          ) d ON true
"""


def cargar_agenda(connection, id_agenda, *, bloquear=False):
    if bloquear:
        # Una transición simultánea puede cambiar la clave del estado mientras se
        # espera el bloqueo. Leer los joins después evita mezclar ambas versiones.
        existe = connection.execute(
            "SELECT id_agenda FROM agendas WHERE id_agenda=%s FOR UPDATE", (id_agenda,),
        ).fetchone()
        if existe is None:
            return None
    return connection.execute(CONSULTA_AGENDAS + " WHERE a.id_agenda=%s", (id_agenda,)).fetchone()


def cargar_bandeja(connection, documento, historial):
    return connection.execute(CONSULTA_AGENDAS + """
        WHERE (%s AND EXISTS (
            SELECT 1 FROM revisiones_agenda rr WHERE rr.id_agenda=a.id_agenda AND rr.documento_revisor=%s
        )) OR (NOT %s AND e.nombre_estado IN (
            'Enviada a supervisor','En revisión de coordinación','Devuelta a coordinación',
            'En revisión de viáticos','En firma del subdirector'
        ))
        ORDER BY a.fecha_creacion DESC,a.id_agenda DESC
    """, (historial, documento, historial)).fetchall()


def puede_consultar(connection, id_agenda, documento, rol):
    agenda = cargar_agenda(connection, id_agenda)
    if not agenda:
        return False
    if documento == agenda["documento_comisionado"] or puede_revisar(agenda, documento, rol):
        return True
    # Un revisor conserva acceso a los expedientes en los que ya intervino.
    return bool(connection.execute(
        "SELECT 1 FROM revisiones_agenda WHERE id_agenda=%s AND documento_revisor=%s LIMIT 1",
        (id_agenda, documento),
    ).fetchone())
