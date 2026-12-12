"""Carga privada y repetible de las rutas del Excel regional de noviembre de 2026."""

import argparse
import hashlib
from pathlib import Path
import unicodedata
from xml.etree import ElementTree
from zipfile import ZipFile

from app.database import get_connection


HUELLA = "69862723a4c93173b29b3b16a7355b97d5e51290572f6828977a4ea57a21028b"
NS = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
NOMBRES = {"Buga": "Guadalajara de Buga", "Alcala": "Alcalá", "Riofrio": "Riofrío"}


def clave_localidad(nombre):
    descompuesto = unicodedata.normalize("NFKD", nombre.strip().lower())
    return "".join(letra for letra in descompuesto if not unicodedata.combining(letra))


def leer_rutas(archivo):
    if hashlib.sha256(archivo.read_bytes()).hexdigest() != HUELLA:
        raise ValueError("La versión del Excel difiere de la contrastada con la circular 221.")
    with ZipFile(archivo) as libro:
        cadenas = ElementTree.fromstring(libro.read("xl/sharedStrings.xml"))
        textos = ["".join(s.itertext()) for s in cadenas.findall("x:si", NS)]
        # Hoja2 es sheet3.xml en esta edición, verificada por la huella del archivo.
        hoja = ElementTree.fromstring(libro.read("xl/worksheets/sheet3.xml"))
        for fila in hoja.findall(".//x:row", NS):
            numero = int(fila.attrib["r"])
            if not 2 <= numero <= 43:
                continue
            valores = {}
            for celda in fila.findall("x:c", NS):
                valor = celda.findtext("x:v", namespaces=NS)
                if valor is not None:
                    valores[celda.attrib["r"][:-len(str(numero))]] = (
                        textos[int(valor)] if celda.get("t") == "s" else valor
                    )
            nombre = valores["A"].title()
            nombre = NOMBRES.get(nombre, nombre)
            categoria = {"0.6": "C", "0.68": "B", "0.8": "A"}[valores["B"]]
            if nombre == "Palmira":
                # Sede de origen del libro. La norma nacional clasifica Palmira como B.
                yield nombre, "B", None, None, numero
            else:
                yield nombre, categoria, int(valores["C"]), int(valores["D"]), numero


def importar(connection, archivo):
    rutas = list(leer_rutas(archivo))
    if len(rutas) != 42:
        raise ValueError("Se esperaban los 42 municipios del Valle del Cauca.")
    connection.execute("SELECT pg_advisory_xact_lock(2026000221)")
    destinos = connection.execute(
        "SELECT ciudad FROM destinos WHERE lower(trim(departamento)) = 'valle del cauca'"
    ).fetchall()
    existentes = {clave_localidad(row["ciudad"]) for row in destinos}
    for nombre, categoria, sencillo, regreso, numero in rutas:
        clave = clave_localidad(nombre)
        if clave not in existentes:
            connection.execute(
                "INSERT INTO destinos(ciudad,departamento) VALUES (%s, 'Valle del Cauca')",
                (nombre,),
            )
        connection.execute(
            """INSERT INTO rutas_gastos (origen,municipio,departamento,desde,hasta,
                       categoria,categoria_funcionario,sencillo,ida_regreso,fuente)
               VALUES ('palmira',%s,'valle del cauca','2026-11-06','2026-12-31',
                       %s,%s,%s,%s,%s)
               ON CONFLICT DO NOTHING""",
            (clave, categoria, categoria, sencillo, regreso,
             f"Calculadora regional edición 06/11/2026, Hoja2!A{numero}:D{numero}; "
             "categorías Valle, Resolución 092/2015 art. 5 y Circular 072/2023, tabla 31"),
        )
    return len(rutas)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("excel", type=Path)
    args = parser.parse_args()
    with get_connection() as conexion:
        print(f"{importar(conexion, args.excel)} rutas verificadas.")
