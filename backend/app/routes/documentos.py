from flask import Blueprint, current_app, request, send_file
from flask_jwt_extended import get_jwt, get_jwt_identity
from ..database import get_connection
from ..utils.permisos import requiere_roles, ROLES_OFICIALES
from ..services.acceso_agenda import puede_consultar
from ..services.documento_agenda import crear_pdf, nombre_pdf
from ..services.liquidacion import proyeccion_de_agenda

documentos_bp = Blueprint("documentos_agenda", __name__)


@documentos_bp.get("/<int:id_agenda>/pdf")
@requiere_roles(*ROLES_OFICIALES)
def documento(id_agenda):
    with get_connection() as c:
        c.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        if not puede_consultar(c,id_agenda,get_jwt_identity(),get_jwt()["rol"]):
            return {"mensaje":"Agenda no encontrada"},404
        fila = c.execute("""SELECT a.version,e.nombre_estado,
            CASE WHEN e.nombre_estado IN ('Borrador','Devuelta') THEN contenido_documento(a.id_agenda)
            ELSE coalesce(v.contenido,contenido_documento(a.id_agenda)) END AS contenido
            FROM agendas a JOIN estados_agenda e USING(id_estado_agenda)
            LEFT JOIN versiones_documento_agenda v USING(id_agenda,version) WHERE id_agenda=%s""",(id_agenda,)).fetchone()
        firmas = [] if fila["nombre_estado"] in {"Borrador","Devuelta"} else c.execute("""
            SELECT f.tipo_firma,f.documento_usuario,f.archivo_firma_url,f.fecha_firma,
                   coalesce(f.nombre_firmante,concat_ws(' ',u.nombres,u.apellidos)) AS nombre
            FROM firmas_documentos f JOIN usuarios u USING(documento_usuario)
            WHERE id_agenda=%s AND (f.version=%s OR (f.version IS NULL AND %s=0))
            ORDER BY f.fecha_firma,f.id_firma_documento""",(id_agenda,fila["version"],fila["version"])).fetchall()
        proyeccion = proyeccion_de_agenda(c, id_agenda)
    pdf = crear_pdf(fila["contenido"],fila["nombre_estado"],firmas,current_app.config["FIRMAS_UPLOAD_FOLDER"],
                    proyeccion)
    return send_file(pdf,mimetype="application/pdf",download_name=nombre_pdf(fila["contenido"]),
                     as_attachment=request.args.get("descargar")=="1",max_age=0)

