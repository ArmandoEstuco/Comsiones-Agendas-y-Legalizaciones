"""Formatos imprimibles GCCON-F-095 y GTH-F-188."""
from base64 import b64decode
from binascii import Error as Base64Error
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image as PILImage, UnidentifiedImageError
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle

from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from werkzeug.utils import secure_filename

MESES = "ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC".split()
def nombre_pdf(info):
    desde, hasta = info["inicio"], info["fin"]
    partes = [info["nombres"].split()[0],info["apellidos"].split()[0],info.get("destino") or "Sin_destino",
              desde[8:10]+"-"+hasta[8:10],MESES[int(desde[5:7])-1],desde[:4]]
    return secure_filename("_".join(partes)) + ".pdf"


def imagen_firma(referencia, carpeta):
    if not referencia:
        return None
    try:
        if referencia.startswith("data:image/"):
            contenido = b64decode(referencia.split(",",1)[1], validate=True)
        elif secure_filename(referencia)==referencia:
            contenido = (Path(carpeta)/referencia).read_bytes()
        else:
            return None
        with PILImage.open(BytesIO(contenido)) as img:
            w,h = img.size
            img.verify()
        escala = min(105/w,42/h)
        return Image(BytesIO(contenido),width=w*escala,height=h*escala,hAlign="LEFT")
    except (OSError,ValueError,IndexError,Base64Error,UnidentifiedImageError,PILImage.DecompressionBombError):
        return None




ASSETS = Path(__file__).with_name("formatos")
NORMAL = ParagraphStyle("Dato", fontName="Helvetica", fontSize=8, leading=10)
BOLD = ParagraphStyle("Campo", parent=NORMAL, fontName="Helvetica-Bold")
CENTER = ParagraphStyle("Centro", parent=BOLD, alignment=TA_CENTER)
WHITE = ParagraphStyle("Blanco", parent=CENTER, textColor=colors.white)


def texto(valor, estilo=NORMAL):
    return Paragraph(escape(str(valor or "")).replace("\n", "<br/>"), estilo)


def fecha(valor):
    partes = str(valor or "").split("-")
    return "/".join(reversed(partes)) if len(partes) == 3 else str(valor or "")


class Formulario:
    def __init__(self, ancho, contratista):
        self.ancho = ancho
        self.contratista = contratista
        self.partes = []

    def fila(self, celdas, pesos=None, fondo=None, mantener=False, divisible=True):
        pesos = pesos or [1] * len(celdas)
        anchos = [self.ancho * p / sum(pesos) for p in pesos]
        t = Table([celdas], colWidths=anchos, splitInRow=int(divisible))
        estilo = [("GRID",(0,0),(-1,-1),0.55,colors.black),
                  ("VALIGN",(0,0),(-1,-1),"TOP"), ("TOPPADDING",(0,0),(-1,-1),2), ("BOTTOMPADDING",(0,0),(-1,-1),2),
                  ("LEFTPADDING",(0,0),(-1,-1),3), ("RIGHTPADDING",(0,0),(-1,-1),3)]
        if isinstance(celdas[0], Image):
            estilo.extend([
                ("LEFTPADDING",(0,0),(0,0),(self.ancho-celdas[0].drawWidth)/2),
                ("ALIGN",(0,0),(0,0),"LEFT"),
                ("VALIGN",(0,0),(0,0),"MIDDLE"),
            ])
        if fondo:
            estilo.append(("BACKGROUND",(0,0),(-1,-1),fondo))
        t.setStyle(TableStyle(estilo))
        t.keepWithNext = mantener
        self.partes.append(t)

    def titulo(self, valor):
        self.fila([texto(valor, WHITE if self.contratista else CENTER)],
                  fondo=colors.black if self.contratista else colors.HexColor("#D9D9D9"), mantener=True)

    def campo(self, etiqueta, valor):
        self.fila([texto(etiqueta,BOLD), texto(valor)], [28,72])


def crear_pdf(info, estado, firmas, carpeta, proyeccion=None):
    buffer = BytesIO()
    contratista = info["tipo"] == "contratista"
    margen = 30 if contratista else 54
    doc = SimpleDocTemplate(buffer, pagesize=letter, leftMargin=margen, rightMargin=margen,
                            topMargin=26 if contratista else 110, bottomMargin=40,
                            title="Agenda de desplazamiento" if contratista else "Agenda de labores para comisión",
                            author="SENA", invariant=1)
    form = Formulario(doc.width-12, contratista)
    datos = info.get("datos") or {}
    nombre = " ".join(filter(None,[info.get("nombres"),info.get("apellidos")]))
    destino = " / ".join(filter(None,[info.get("destino"),info.get("departamento")]))
    jornadas = info.get("dias") or []
    trayectos = datos.get("trayectosPorFecha") or {}
    ciudades = info.get("ciudades") or {}
    def ruta(tramo):
        return " - ".join(filter(None,[ciudades.get(str(tramo.get(k))) for k in ("origenId","destinoId")]))
    registradas = {f["tipo_firma"]: f for f in firmas}
    if contratista:
        logo = Image(str(ASSETS/"contratista.png"),width=42,height=40)
        form.fila([logo,texto("Versión: 02\nCódigo:\nGCCON-F-095",CENTER)], [86,14])
        for titulo, valor in [("PROCESO","GESTIÓN CONTRACTUAL"),("NOMBRE DEL FORMATO","FORMATO AGENDA DESPLAZAMIENTO CONTRATISTA")]:
            form.titulo(titulo)
            form.fila([texto(valor,CENTER)])
        form.titulo("CLASIFICACIÓN DE LA INFORMACIÓN")
        form.fila([texto(s,CENTER) for s in ("Pública  [X]","Pública Clasificada  [ ]","Pública Reservada  [ ]")],[31,40,29])
        form.fila([texto("DATOS DEL CONTRATISTA QUE SE DESPLAZA",CENTER)], mantener=True)
        form.campo("FECHA DE ELABORACIÓN DE AGENDA",fecha(info["fecha"]))
        form.fila([texto("NOMBRES Y APELLIDOS",BOLD),texto("IDENTIFICACIÓN",BOLD)],[55,45])
        form.fila([texto(nombre),texto(f"Tipo: {info['tipo_documento']}     No. {info['documento']}")],[55,45])
        form.fila([texto("CONTRATO",BOLD),texto(f"No. {info.get('numero') or ''}"),texto(f"AÑO {info.get('anio') or ''}"),texto("FECHA VENCIMIENTO DEL CONTRATO",BOLD),texto(fecha(info.get("vencimiento")))],[23,17,15,27,18])
        form.campo("OBJETO CONTRACTUAL",info.get("objeto"))
        def doble(a,b,c,d):
            form.fila([texto(a,BOLD),texto(b),texto(c,BOLD),texto(d)],[23,31,17,29])
        doble("DIRECCIÓN GENERAL / REGIONAL","Valle del Cauca","DEPENDENCIA / CENTRO","Centro de Biotecnología Industrial")
        autorizador = registradas.get("Subdirector", {})
        doble("NOMBRE DEL ORDENADOR DEL GASTO (de la Movilización)",autorizador.get("nombre"),"CARGO","Subdirector del centro" if autorizador else None)
        doble("NOMBRE DEL SUPERVISOR(A) DEL CONTRATO",info.get("supervisor"),"CARGO",None)
        form.titulo("INFORMACIÓN DEL DESPLAZAMIENTO")
        form.campo("RUTA"," / ".join(ruta(t[k]) for _,t in sorted(trayectos.items()) for k in ("ida","regreso") if t.get(k)))
        doble("DIRECCIÓN GENERAL / REGIONAL",datos.get("direccionRegional"),"DEPENDENCIA / CENTRO",datos.get("dependencia"))
        form.fila([texto(x) for x in ("CIUDAD / DEPARTAMENTO",destino,"ENTIDAD O EMPRESA",info.get("entidad"),"CONTACTO",datos.get("contactoDestino"))],[21,22,14,17,10,16])
        fechas = [texto("FECHA INICIO DEL DESPLAZAMIENTO",BOLD)]
        fechas.extend(texto(v,CENTER) for v in fecha(info["inicio"]).split("/"))
        fechas.append(texto("FECHA FIN DESPLAZAMIENTO",BOLD))
        fechas.extend(texto(v,CENTER) for v in fecha(info["fin"]).split("/"))
        form.fila(fechas,[22,8,8,8,25,8,8,13])
        form.partes[-1].setStyle(TableStyle([
            ("BACKGROUND",(1,0),(3,0),colors.yellow),
            ("BACKGROUND",(5,0),(7,0),colors.yellow)]))
        form.campo("OBJETIVO DEL DESPLAZAMIENTO",info.get("objetivo"))
        form.fila([texto("OBLIGACIONES DEL CONTRATO RELACIONADAS CON EL OBJETIVO DEL DESPLAZAMIENTO",CENTER)], mantener=True)
        for n,o in enumerate(info.get("obligaciones") or [""],1):
            form.fila([texto(n),texto(o)],[8,92])
        form.titulo("AGENDA")
        form.fila([texto("ACTIVIDADES",BOLD)], mantener=True)
    else:
        form.titulo("DATOS DE LA AGENDA DE COMISIÓN")
        form.campo("FECHA DE ELABORACIÓN DE AGENDA\nSegún la Resolución 2838/2016 art.14",fecha(info["fecha"]))
        form.campo("NOMBRES Y APELLIDOS DEL COMISIONADO",nombre)
        form.fila([texto("FECHA INICIO DE COMISIÓN",BOLD),texto(fecha(info["inicio"])),texto("FECHA FIN DE LA COMISIÓN",BOLD),texto(fecha(info["fin"]))],[28,22,28,22])
        form.titulo("LUGAR DE LA COMISIÓN")
        form.fila([texto(x,CENTER) for x in ("CIUDAD O MUNICIPIO","DIRECCIÓN GENERAL / REGIONAL","DEPENDENCIA / CENTRO DE FORMACIÓN / SEDE / INSTITUCIÓN A VISITAR")],[27,28,45])
        form.fila([texto(destino),texto(datos.get("direccionRegional")),texto(" / ".join(filter(None,[datos.get("dependencia"),info.get("entidad")])) )],[27,28,45])
        form.fila([[texto("OBJETO DE LA COMISIÓN",BOLD),texto(info.get("objetivo"))]])
        form.titulo("ACTIVIDADES A DESARROLLAR DURANTE LA COMISIÓN RESOLUCIÓN 2838/2016 Art.17")
    for n,dia in enumerate(jornadas,1):
        if not contratista:
            lineas = [texto(f"Día {n}: {fecha(dia['fecha'])}",BOLD)]
            tr = trayectos.get(dia["fecha"]) or {}
            def agregar_ruta(clave):
                if tr.get(clave):
                    lineas.extend([texto("Desplazamientos ruta de "+clave+": "+ruta(tr[clave])),
                                   texto("Medio de transporte: "+str(tr[clave].get("medio") or ""))])
            agregar_ruta("ida")
            lineas.append(texto("Actividades a ejecutar:",BOLD))
            for a in dia.get("actividades") or []:
                horario = " - ".join(str(v)[:5] for v in (a.get("hora"),a.get("fin")) if v)
                prefijo = "Desplazamiento interno: " if a.get("interno") else ""
                lineas.append(texto("Hora: "+horario+"   "+prefijo+(a.get("texto") or "")))
            agregar_ruta("regreso")
            if dia.get("notas"):
                lineas.append(texto("Observaciones: "+dia["notas"]))
            form.fila([lineas])
            continue
        form.fila([texto(f"Día {n}:   {fecha(dia['fecha'])}",WHITE if contratista else BOLD)], fondo=colors.black if contratista else None, mantener=True)
        tr = trayectos.get(dia["fecha"]) or {}
        def recorrido(clave):
            tramo = tr.get(clave)
            if tramo:
                form.campo("Desplazamiento ruta de "+clave,ruta(tramo))
                form.campo("Medio de transporte",tramo.get("medio"))
        recorrido("ida")
        for a in dia.get("actividades") or []:
            hora = " - ".join(str(v)[:5] for v in (a.get("hora"),a.get("fin")) if v)
            form.campo("Hora: "+hora,("Desplazamiento interno: " if a.get("interno") else "") + (a.get("texto") or ""))
        recorrido("regreso")
        if dia.get("notas"):
            form.campo("Observaciones",dia["notas"])
    if contratista:
        form.titulo("Observaciones")
        form.fila([texto(datos.get("observaciones"))])
    else:
        form.campo("Observaciones",datos.get("observaciones"))
    if contratista and proyeccion:
        for item in proyeccion.get("conceptos",[]):
            concepto = item.get("concepto") or item.get("descripcion") or ""
            if any(k in concepto.lower() for k in ("transporte","terminal","intermunicipal","tiquete","peaje","vehículo propio")):
                form.campo(concepto,item.get("subtotal"))
    roles = [("Subdirector","FIRMA ORDENADOR DE GASTO"),("Supervisor","FIRMA SUPERVISOR DEL CONTRATO"),("Comisionado","FIRMA DEL CONTRATISTA")] if contratista else [("Comisionado","COMISIONADO"),("Subdirector","AUTORIZA LA COMISIÓN")]
    form.fila([texto(etiqueta,CENTER) for _,etiqueta in roles], fondo=None if contratista else colors.HexColor("#D9D9D9"), mantener=True)
    celdas = []
    for rol,etiqueta in roles:
        firma = registradas.get(rol,{})
        img = imagen_firma(firma.get("archivo_firma_url"),carpeta)
        bloque = [img or Spacer(1,42),texto("Nombres y apellidos: "+(firma.get("nombre") or ""))]
        if rol != "Comisionado":
            bloque.append(texto("Cargo: " + ("Subdirector del centro" if rol == "Subdirector" and firma else "")))
        celdas.append(bloque)
    form.fila(celdas, divisible=False)
    def pagina(c,_):
        if contratista:
            return
        x,y = margen+6,letter[1]-98
        c.rect(x,y,form.ancho,62)
        c.drawImage(str(ASSETS/"funcionario.png"),x+3,y+2,width=104,height=58, preserveAspectRatio=True,mask="auto")
        c.line(x+111,y,x+111,y+62)
        titulo = texto("AGENDA DE LABORES PARA COMISIÓN SERVIDORES PÚBLICOS",CENTER)
        _,alto = titulo.wrap(form.ancho-121,60)
        titulo.drawOn(c,x+116,y+(62-alto)/2)
        c.setFont("Helvetica",8)
        c.drawString(x,26,"GTH-F-188 V01")
        c.drawRightString(x+form.ancho,26,str(doc.page))
    doc.build(form.partes,onFirstPage=pagina,onLaterPages=pagina)
    buffer.seek(0)
    return buffer
