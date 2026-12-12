def registrar_historial(connection, agenda_id, documento, anterior, nuevo, comentario=None):
    connection.execute("""
        INSERT INTO historial_agenda(id_agenda,documento_usuario,estado_anterior,estado_nuevo,comentario)
        VALUES (%s,%s,%s,%s,%s)
    """, (agenda_id,documento,anterior,nuevo,comentario))


def notificar(connection, id_agenda, destinatarios, titulo, mensaje):
    for destinatario in set(destinatarios) - {None}:
        connection.execute("""
            INSERT INTO notificaciones
                (id_agenda, documento_destinatario, titulo, mensaje, canal, estado_envio, fecha_envio)
            VALUES (%s,%s,%s,%s,'sistema','enviada',CURRENT_TIMESTAMP),
                   (%s,%s,%s,%s,'correo','pendiente',NULL)
        """, (id_agenda, destinatario, titulo, mensaje) * 2)


def usuarios_del_rol(connection, rol):
    return [r["documento_usuario"] for r in connection.execute("""
        SELECT documento_usuario FROM usuarios JOIN roles USING (id_rol)
        WHERE nombre_rol=%s AND estado='activo'
    """, (rol,)).fetchall()]
