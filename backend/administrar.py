"""Herramientas locales de instalación, migración y cuentas ficticias de SICAL."""
import argparse
import base64
import io
import json
import os
import secrets
import shutil
import subprocess
from datetime import datetime
from pathlib import Path

import bcrypt
from PIL import Image, ImageDraw
from app.database import get_connection
from app.config import Config
from app.utils import permisos

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "SICAL" / "privado"
CUENTAS = PRIVATE / "cuentas-locales.json"
ROLES = {
    "contratista": permisos.COMISIONADO_CONTRATISTA,
    "contratista2": permisos.COMISIONADO_CONTRATISTA,
    "funcionario": permisos.COMISIONADO_FUNCIONARIO,
    "supervisor": permisos.SUPERVISOR_DEL_CONTRATO,
    "coordinador": permisos.COORDINADOR_ACADEMICO,
    "viaticos": permisos.AREA_DE_VIATICOS,
    "subdirector": permisos.SUBDIRECTOR_DEL_CENTRO,
}


def pg_bin(name):
    path = shutil.which(name)
    if not path:
        programas = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "PostgreSQL"
        matches = sorted(programas.glob(f"*/bin/{name}.exe"), reverse=True)
        if not matches:
            raise SystemExit(f"Agregue {name} al PATH para realizar el respaldo.")
        path = str(matches[0])
    return path


def respaldar():
    carpeta = PRIVATE / "respaldos"
    carpeta.mkdir(mode=0o700, parents=True, exist_ok=True)
    target = carpeta / (datetime.now().strftime("%Y%m%d_%H%M%S_%f") + ".dump")
    subprocess.run([pg_bin("pg_dump"), "-Fc", "-h", Config.DB_HOST, "-p", str(Config.DB_PORT),
                    "-U", Config.DB_USER, "-d", Config.DB_NAME, "-f", str(target)],
                   env=dict(os.environ, PGPASSWORD=Config.DB_PASSWORD), check=True)
    subprocess.run([pg_bin("pg_restore"), "--list", str(target)], stdout=subprocess.DEVNULL, check=True)
    print(f"Respaldo comprobado: {target}")


def migrar():
    db = ROOT / "database"
    with get_connection() as c:
        c.autocommit = True
        c.execute("SELECT pg_advisory_lock(67202411)")
        if not c.execute("SELECT to_regclass('public.agendas') AS tabla").fetchone()["tabla"]:
            c.execute((ROOT / "init/01-esquema.sql").read_text(encoding="utf-8-sig"))
        for path in [db / "S1-T01_migracion.sql", db / "S1_dias_festivos_2026_2027.sql",
                     db / "S4_campos_agendas_perfil.sql", *sorted(db.glob("S[5-9]_*.sql"))]:
            c.execute(path.read_text(encoding="utf-8-sig"))
            print(path.name)
        with c.cursor() as cursor:
            cursor.executemany("INSERT INTO roles(nombre_rol) VALUES (%s) ON CONFLICT DO NOTHING",
                               [(r,) for r in set(ROLES.values())])
            cursor.executemany("INSERT INTO medios_transporte(nombre_medio) VALUES (%s) ON CONFLICT DO NOTHING",
                               [(m,) for m in ("terrestre", "aereo", "fluvial")])


def identificador(clave):
    return "QA-SICAL-" + clave.upper()


def firma_demo(clave):
    imagen = Image.new("RGB", (310, 56), "white")
    ImageDraw.Draw(imagen).text((12, 18), f"PRUEBA LOCAL / {clave}", fill="black")
    buffer = io.BytesIO()
    imagen.save(buffer, "PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def crear_cuentas():
    if Config.DB_HOST not in {"localhost", "127.0.0.1", "::1"}:
        raise SystemExit("Las cuentas ficticias requieren una conexión de desarrollo local.")
    PRIVATE.mkdir(parents=True, mode=0o700, exist_ok=True)
    if not CUENTAS.exists():
        with CUENTAS.open("x", encoding="utf-8") as archivo:
            json.dump([dict(clave=k, rol=r, documento=identificador(k), correo=f"qa.sical.{k}@sena.edu.co",
                            contrasena=secrets.token_urlsafe(24)) for k,r in ROLES.items()],
                      archivo, indent=2, ensure_ascii=False)
    cuentas = json.loads(CUENTAS.read_text(encoding="utf-8"))
    with get_connection() as c:
        for cuenta in cuentas:
            clave = cuenta["clave"]
            if cuenta["documento"] != identificador(clave) or cuenta["rol"] != ROLES[clave]:
                raise ValueError("El inventario local tiene una identidad inesperada.")
            existente = c.execute("SELECT correo,contrasena_hash FROM usuarios WHERE documento_usuario=%s",
                                  (cuenta["documento"],)).fetchone()
            if existente:
                if existente["correo"] != cuenta["correo"] or not bcrypt.checkpw(
                        cuenta["contrasena"].encode(), existente["contrasena_hash"].encode()):
                    raise ValueError("La cuenta existente no corresponde al inventario local.")
                continue
            c.execute("""INSERT INTO usuarios(documento_usuario,id_rol,tipo_documento,nombres,apellidos,
                         correo,contrasena_hash,firma_perfil)
                         SELECT %s,id_rol,'CC',%s,'Prueba SICAL',%s,%s,%s FROM roles WHERE nombre_rol=%s""",
                      (cuenta["documento"],clave.capitalize(),cuenta["correo"],
                       bcrypt.hashpw(cuenta["contrasena"].encode(),bcrypt.gensalt()).decode(),
                       firma_demo(clave),cuenta["rol"]))
        c.execute("UPDATE usuarios SET documento_coordinador=%s WHERE documento_usuario=ANY(%s) AND documento_coordinador IS NULL",
                  (identificador("coordinador"),[identificador(k) for k in ("funcionario","contratista","contratista2")]))
        for clave in ("contratista","contratista2"):
            doc = identificador(clave)
            numero = "QA-" + clave.upper()
            contrato = c.execute("""INSERT INTO contratos(documento_contratista,numero_contrato,anio,fecha_inicio,fecha_fin,
                                 objeto_contractual,documento_supervisor) VALUES (%s,%s,2026,'2026-01-01','2027-12-31',
                                 'Impartir formación técnica en los municipios del Valle del Cauca.',%s)
                                 ON CONFLICT(numero_contrato,anio) DO NOTHING RETURNING id_contrato""",
                                 (doc,numero,identificador("supervisor"))).fetchone()
            if contrato:
                c.execute("INSERT INTO obligaciones(id_contrato,descripcion) VALUES (%s,%s)",
                          (contrato["id_contrato"],"Impartir formación técnica a los aprendices asignados."))
        for municipio in ("Palmira","Cali","Candelaria","Buga"):
            c.execute("""INSERT INTO destinos(ciudad,departamento) SELECT %s,'Valle del Cauca'
                      WHERE NOT EXISTS (SELECT 1 FROM destinos WHERE lower(ciudad)=lower(%s))""",
                      (municipio,municipio))
    print(f"Cuentas disponibles en {CUENTAS}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("accion", choices=["respaldar","migrar","cuentas"])
    accion = parser.parse_args().accion
    if accion == "respaldar":
        respaldar()
    elif accion == "migrar":
        respaldar()
        migrar()
    else:
        crear_cuentas()

