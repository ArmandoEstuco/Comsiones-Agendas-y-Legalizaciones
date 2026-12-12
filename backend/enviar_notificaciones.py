"""Procesa un lote de notificaciones pendientes mediante el servidor SMTP configurado."""
import os
import smtplib
import ssl
from email.message import EmailMessage

from app.database import get_connection


def enviar_lote(host, port, remitente, *, tls=True, usuario=None, clave=None):
    enviados = fallidos = 0
    with smtplib.SMTP(host, port, timeout=10) as smtp:
        if tls:
            smtp.starttls(context=ssl.create_default_context())
        if usuario:
            smtp.login(usuario, clave)
        for _ in range(50):
            with get_connection() as conn:
                aviso = conn.execute("""
                    SELECT n.id_notificacion,n.titulo,n.mensaje,u.correo
                      FROM notificaciones n JOIN usuarios u
                        ON u.documento_usuario=n.documento_destinatario
                     WHERE n.canal='correo' AND n.estado_envio <> 'enviada'
                       AND (n.proximo_intento IS NULL OR n.proximo_intento <= now())
                       AND u.estado='activo'
                     ORDER BY n.id_notificacion LIMIT 1 FOR UPDATE OF n SKIP LOCKED
                """).fetchone()
                if aviso is None:
                    break
                mensaje = EmailMessage()
                mensaje["From"] = remitente
                mensaje["To"] = aviso["correo"]
                mensaje["Subject"] = aviso["titulo"]
                mensaje.set_content(aviso["mensaje"])
                try:
                    smtp.send_message(mensaje)
                except (OSError, smtplib.SMTPException):
                    conn.execute("""
                        UPDATE notificaciones SET estado_envio='fallida',intentos=intentos+1,
                               proximo_intento=now()+interval '15 minutes' WHERE id_notificacion=%s
                    """, (aviso["id_notificacion"],))
                    fallidos += 1
                else:
                    conn.execute("""
                        UPDATE notificaciones SET estado_envio='enviada',intentos=intentos+1,
                               fecha_envio=now(),proximo_intento=NULL WHERE id_notificacion=%s
                    """, (aviso["id_notificacion"],))
                    enviados += 1
    return enviados, fallidos


if __name__ == "__main__":
    host = os.getenv("SICAL_SMTP_HOST")
    remitente = os.getenv("SICAL_SMTP_FROM")
    if not host or not remitente:
        raise SystemExit("Configura SICAL_SMTP_HOST y SICAL_SMTP_FROM.")
    tls = os.getenv("SICAL_SMTP_TLS", "true").lower() == "true"
    if not tls and host not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("El modo SMTP sin cifrar se limita a pruebas locales.")
    enviados, fallidos = enviar_lote(host, int(os.getenv("SICAL_SMTP_PORT", "587")), remitente,
                                    tls=tls, usuario=os.getenv("SICAL_SMTP_USER"), clave=os.getenv("SICAL_SMTP_PASSWORD"))
    print(f"Enviados: {enviados}. Fallidos: {fallidos}.")

