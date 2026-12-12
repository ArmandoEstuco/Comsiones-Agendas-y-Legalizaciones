import os
from uuid import uuid4

from flask import Blueprint, current_app, request, send_from_directory
from flask_jwt_extended import get_jwt, get_jwt_identity
from PIL import Image, UnidentifiedImageError
import psycopg

from ..database import get_connection
from ..services.acceso_agenda import puede_consultar
from ..utils.permisos import (
    SUBDIRECTOR_DEL_CENTRO,
    SUPERVISOR_DEL_CONTRATO,
    AREA_DE_VIATICOS,
    requiere_roles,
)


firmas_bp = Blueprint("firmas", __name__)
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG"}


@firmas_bp.post("/<int:id_agenda>/firmas")
@requiere_roles(SUBDIRECTOR_DEL_CENTRO)
def subir_firma(id_agenda):
    archivo = request.files.get("archivo")
    if archivo is None or archivo.filename == "":
        return {
            "mensaje": "Debe enviar una imagen en el campo archivo"
        }, 400

    archivo.stream.seek(0, os.SEEK_END)
    file_size = archivo.stream.tell()
    archivo.stream.seek(0)

    if file_size > current_app.config["MAX_SIGNATURE_SIZE"]:
        return {
            "mensaje": "La imagen supera el tamaño máximo de 1 MB"
        }, 413

    try:
        with Image.open(archivo.stream) as image:
            image_format = image.format
            image.verify()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError):
        return {
            "mensaje": "Solo se permiten imágenes PNG, JPG o JPEG"
        }, 415

    if image_format not in ALLOWED_IMAGE_FORMATS:
        return {
            "mensaje": "Solo se permiten imágenes PNG, JPG o JPEG"
        }, 415

    archivo.stream.seek(0)
    extension = ".jpg" if image_format == "JPEG" else ".png"
    upload_folder = current_app.config["FIRMAS_UPLOAD_FOLDER"]
    os.makedirs(upload_folder, mode=0o700, exist_ok=True)

    filename = f"{uuid4().hex}{extension}"
    destination = os.path.join(upload_folder, filename)

    try:
        with open(destination, "xb") as destination_file:
            while True:
                chunk = archivo.stream.read(1024 * 1024)
                if not chunk:
                    break
                destination_file.write(chunk)
    except FileExistsError:
        return {
            "mensaje": "No fue posible guardar la imagen"
        }, 500
    except OSError:
        return {
            "mensaje": "No fue posible guardar la imagen"
        }, 500

    documento = get_jwt_identity()
    try:
        with get_connection() as connection:
            agenda = connection.execute(
                """
                SELECT a.id_agenda, e.nombre_estado
                  FROM agendas AS a
                  JOIN estados_agenda AS e
                    ON e.id_estado_agenda = a.id_estado_agenda
                 WHERE a.id_agenda = %s
                """,
                (id_agenda,),
            ).fetchone()
            if agenda is None:
                os.remove(destination)
                return {"mensaje": "Agenda no encontrada"}, 404
            if agenda["nombre_estado"] != "En firma del subdirector":
                os.remove(destination)
                return {
                    "mensaje": "La agenda no se encuentra en la etapa de firma"
                }, 409
            connection.execute(
                """
                INSERT INTO firmas_documentos (
                    id_agenda, documento_usuario, tipo_firma,
                    archivo_firma_url, fecha_firma
                ) VALUES (%s, %s, 'Subdirector', %s, CURRENT_TIMESTAMP)
                """,
                (id_agenda, documento, filename),
            )
            connection.commit()
    except psycopg.Error:
        if os.path.exists(destination):
            os.remove(destination)
        return {"mensaje": "No fue posible registrar la firma"}, 503

    return {
        "mensaje": "Firma guardada correctamente",
        "archivo": filename,
        "id_agenda": id_agenda,
        "asociada_a_base_datos": True,
    }, 201


@firmas_bp.get("/<int:id_agenda>/firmas/<filename>")
@requiere_roles(
    SUBDIRECTOR_DEL_CENTRO,
    SUPERVISOR_DEL_CONTRATO,
    AREA_DE_VIATICOS,
)
def consultar_firma(id_agenda, filename):
    try:
        with get_connection() as connection:
            if not puede_consultar(connection, id_agenda, get_jwt_identity(), get_jwt()["rol"]):
                return {"mensaje": "Firma no encontrada"}, 404
            firma = connection.execute(
                """
                SELECT archivo_firma_url
                  FROM firmas_documentos
                 WHERE id_agenda = %s
                   AND archivo_firma_url = %s
                 ORDER BY fecha_firma DESC
                 LIMIT 1
                """,
                (id_agenda, filename),
            ).fetchone()
    except psycopg.Error:
        return {"mensaje": "No fue posible consultar la firma"}, 503
    if firma is None:
        return {"mensaje": "Firma no encontrada"}, 404
    return send_from_directory(
        current_app.config["FIRMAS_UPLOAD_FOLDER"],
        filename,
        as_attachment=False,
    )
