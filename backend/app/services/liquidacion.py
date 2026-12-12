"""Proyección de gastos. La aprobación de la agenda no ordena el pago."""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
import unicodedata

from flask import request
from flask_jwt_extended import get_jwt
from psycopg.types.json import Jsonb

from ..database import get_connection
from ..utils.permisos import COMISIONADO_CONTRATISTA


CERO = Decimal(0)
CENTAVO = Decimal("0.01")
COLOMBIA = timezone(timedelta(hours=-5))


class DatosGastosInvalidos(ValueError):
    pass


def numero(valor, etiqueta, *, entero=False, maximo=Decimal("999999999999.99")):
    if valor is None or valor == "":
        return None
    if isinstance(valor, bool) or len(str(valor)) > 24:
        raise DatosGastosInvalidos(f"Revisa el valor de {etiqueta}.")
    try:
        cantidad = Decimal(str(valor))
    except (ValueError, InvalidOperation):
        raise DatosGastosInvalidos(f"Revisa el valor de {etiqueta}.") from None
    if (not cantidad.is_finite() or not 0 <= cantidad <= maximo
            or cantidad.as_tuple().exponent < -2
            or entero and cantidad != cantidad.to_integral_value()):
        raise DatosGastosInvalidos(f"Revisa el rango y la precisión de {etiqueta}.")
    return cantidad


def fechas(payload):
    try:
        inicio = date.fromisoformat(payload["fechaInicio"])
        fin = date.fromisoformat(payload["fechaFin"])
    except (TypeError, ValueError, KeyError):
        raise DatosGastosInvalidos("Indica fechas de inicio y fin válidas.") from None
    dias = (fin - inicio).days + 1
    if not 1 <= dias <= 366:
        raise DatosGastosInvalidos("Revisa el rango de fechas del desplazamiento.")
    return inicio, fin, dias


def clave(texto):
    normal = unicodedata.normalize("NFKD", (texto or "").strip().lower())
    valor = "".join(c for c in normal if not unicodedata.combining(c))
    return {"buga": "guadalajara de buga", "santiago de cali": "cali"}.get(valor, valor)


def localidad(connection, id_destino):
    if not str(id_destino).isascii() or not str(id_destino).isdigit() or len(str(id_destino)) > 18:
        raise DatosGastosInvalidos("Selecciona un municipio del catálogo.")
    fila = connection.execute(
        "SELECT ciudad,departamento FROM destinos WHERE id_destino=%s", (int(id_destino),)
    ).fetchone()
    if not fila:
        raise DatosGastosInvalidos("El municipio seleccionado no está registrado.")
    return clave(fila["ciudad"]), clave(fila["departamento"])


def agregar(resultado, titulo, cantidad, unitario, fuente):
    if cantidad and unitario is not None:
        importe = (cantidad * unitario).quantize(CENTAVO)
        resultado["conceptos"].append({
            "fecha": resultado["fechaInicio"], "concepto": titulo,
            "cantidad": str(cantidad), "valorUnitario": str(unitario),
            "subtotal": str(importe), "fuente": fuente,
        })


def resultado_base(tipo, inicio, fin, referencia):
    return {
        "moneda": "COP", "tipoAgenda": tipo, "estado": "incompleta",
        "fechaInicio": inicio.isoformat(), "fechaFin": fin.isoformat(),
        "fechaNormativa": referencia.isoformat(), "fuente": None, "nivel": None,
        "categoria": None, "conceptos": [], "pendientes": [],
        "totalBruto": "0.00", "aporteTerceroAplicado": "0.00", "total": "0.00",
        "ordenDePago": False,
    }


def parametros_gastos(payload, tipo, dias):
    gastos = payload.get("gastos", {})
    if not isinstance(gastos, dict):
        raise DatosGastosInvalidos("Los gastos deben ser un objeto.")
    base = "valorMensualizado" if tipo == "contratista" else "baseSalarial"
    medio = gastos.get("medio")
    financiacion = gastos.get("financiacionTerceros")
    if medio not in (None, "", "terrestre", "aereo", "fluvial", "propio"):
        raise DatosGastosInvalidos("Selecciona un medio de transporte válido.")
    if financiacion not in (None, "", "ninguna", "parcial", "total"):
        raise DatosGastosInvalidos("Selecciona el tipo de financiación de terceros.")
    for flag in (payload.get("usaVehiculoSena", False), gastos.get("tiquetesCubiertos", False)):
        if not isinstance(flag, bool):
            raise DatosGastosInvalidos("Los indicadores de vehículo y tiquetes deben ser booleanos.")
    justificacion = gastos.get("justificacionTerceros") or ""
    if not isinstance(justificacion, str) or len(justificacion) > 2000:
        raise DatosGastosInvalidos("La justificación debe ser un texto de hasta 2000 caracteres.")
    return {
        "base": numero(gastos.get(base), "la base de liquidación"),
        "noches": numero(gastos.get("noches"), "noches", entero=True, maximo=dias - 1),
        "dobles": numero(gastos.get("viajesIdaRegreso"), "viajes de ida y regreso", entero=True, maximo=10000),
        "sencillos": numero(gastos.get("viajesUnSentido"), "viajes de un sentido", entero=True, maximo=10000),
        "km": numero(gastos.get("kilometrosPorViaje"), "kilómetros", maximo=10000),
        "aporte": numero(gastos.get("aporteTercero"), "el aporte de terceros"),
        "medio": medio, "financiacion": financiacion, "justificacion": justificacion.strip(),
        "institucional": payload.get("usaVehiculoSena", False),
        "cubiertos": gastos.get("tiquetesCubiertos", False),
    }


def calcular_transporte(resultado, p, ruta, tarifas):
    pendientes = resultado["pendientes"]
    dobles, sencillos = p["dobles"], p["sencillos"]
    if dobles is None or sencillos is None or dobles + sencillos == 0:
        pendientes.append("Indica cuántos viajes de ida y regreso y cuántos de un solo sentido se realizarán.")
        return
    tramos = dobles * 2 + sencillos
    fuente = resultado["fuente"]
    if p["institucional"]:
        if ruta.get("peaje_sencillo") is None:
            pendientes.append("Falta la tarifa de peajes verificada para esta ruta en vehículo del SENA.")
        else:
            agregar(resultado, "Peajes por recorrido", tramos, ruta["peaje_sencillo"], ruta["fuente_peaje"])
        return
    medio = p["medio"]
    if medio == "propio":
        if not p["km"] or any(k not in tarifas for k in ("kilometro", "tope_desplazamiento", "tope_mensual")):
            pendientes.append("Faltan la distancia sede–destino o los topes del vehículo propio.")
            return
        por_viaje = min(p["km"] * tarifas["kilometro"], tarifas["tope_desplazamiento"])
        techo = min((dobles + sencillos) * por_viaje, tarifas["tope_mensual"])
        agregar(resultado, "Vehículo propio · máximo sujeto al saldo mensual", Decimal(1), techo, fuente)
        pendientes.append("Verificar desplazamientos autorizados, fechas y consumo del tope mensual antes del reconocimiento.")
        return
    if medio not in ("terrestre", "aereo"):
        pendientes.append("Falta la tarifa para el medio de transporte seleccionado." if medio else "Selecciona el medio de transporte.")
        return
    for sufijo, cantidad, etiqueta in (("doble", dobles, "ida y regreso"), ("sencillo", sencillos, "un sentido")):
        if not cantidad:
            continue
        valor = tarifas.get(f"{medio}_{sufijo}")
        if valor is None:
            pendientes.append(f"Falta el auxilio entre terminales para {etiqueta}.")
        else:
            agregar(resultado, f"Terminales · {etiqueta}", cantidad, valor, fuente)
        if not p["cubiertos"]:
            tiquete = ruta.get("ida_regreso" if sufijo == "doble" else "sencillo") if medio == "terrestre" else None
            if tiquete is None:
                pendientes.append(f"Falta la tarifa del tiquete {etiqueta} para la ruta y el medio indicados.")
            else:
                agregar(resultado, f"Tiquete · {etiqueta}", cantidad, tiquete, ruta["fuente"])


def proyectar(connection, payload, tipo, referencia):
    inicio, fin, dias = fechas(payload)
    p = parametros_gastos(payload, tipo, dias)
    destino, departamento = localidad(connection, payload.get("destinoId"))
    origen, depto_origen = ("palmira", "valle del cauca")
    if payload.get("origenId"):
        origen, depto_origen = localidad(connection, payload["origenId"])
    resultado = resultado_base(tipo, inicio, fin, referencia)
    pendientes = resultado["pendientes"]
    normas = connection.execute(
        "SELECT * FROM normas_gastos WHERE tipo=%s AND %s BETWEEN desde AND hasta", (tipo, referencia)
    ).fetchall()
    if len(normas) != 1:
        pendientes.append("No hay una norma vigente inequívoca para la fecha de este trámite.")
        return resultado
    norma = normas[0]
    resultado.update(fuente=norma["fuente"], norma=norma["codigo"])
    if fin > norma["hasta"]:
        pendientes.append("Verificar la vigencia presupuestal de las fechas del desplazamiento.")
    if p["financiacion"] == "total":
        resultado.update(estado="incompleta" if pendientes else "estimada", financiacionTerceros="total")
        return resultado
    if not p["financiacion"]:
        pendientes.append("Indica si otra entidad asume gastos.")
    if origen == destino and depto_origen == departamento:
        pendientes.append("El destino coincide con la sede; verifica el lugar efectivo y su elegibilidad.")
        return resultado
    rutas = connection.execute(
        """SELECT * FROM rutas_gastos WHERE municipio=%s AND departamento=%s AND origen=%s
           AND %s BETWEEN desde AND hasta""", (destino, departamento, origen, referencia),
    ).fetchall() if depto_origen == "valle del cauca" else []
    ruta = rutas[0] if len(rutas) == 1 else {}
    categoria = ruta.get("categoria" if tipo == "contratista" else "categoria_funcionario")
    resultado["categoria"] = categoria
    if not categoria:
        pendientes.append("Falta una categoría de destino verificada para la ruta y la vigencia.")
    base = p["base"]
    if base is None:
        pendientes.append("Indica el valor mensualizado del contrato." if tipo == "contratista" else "Indica la base salarial mensual de liquidación.")
    if p["noches"] is None:
        pendientes.append("Indica las noches de pernoctación.")
    if base is not None:
        escalas = connection.execute(
            """SELECT * FROM escalas_gastos WHERE norma=%s AND minimo<=%s
               AND (maximo IS NULL OR maximo>=%s)""", (norma["codigo"], base, base),
        ).fetchall()
        if len(escalas) != 1:
            pendientes.append("La base no coincide con un solo nivel de la tabla oficial.")
        else:
            escala = escalas[0]
            resultado.update(nivel=escala["nivel"], baseLiquidacion=str(base))
            if categoria and p["noches"] is not None:
                valor = escala[categoria.lower()]
                resultado["tarifaDiaria"] = str(valor)
                nombre = "Gasto de viaje" if tipo == "contratista" else "Tope de viáticos"
                agregar(resultado, f"{nombre} con pernoctación", p["noches"], valor * norma["fraccion_con_noche"], norma["fuente"])
                agregar(resultado, f"{nombre} sin pernoctación", dias - p["noches"], valor * norma["fraccion_sin_noche"], norma["fuente"])
    tarifas = {row["concepto"]: row["importe"] for row in connection.execute(
        "SELECT concepto,importe FROM tarifas_transporte WHERE norma=%s", (norma["codigo"],)
    ).fetchall()}
    calcular_transporte(resultado, p, ruta, tarifas)
    bruto = sum((Decimal(i["subtotal"]) for i in resultado["conceptos"]), CERO)
    aporte = CERO
    if p["financiacion"] == "parcial":
        if not p["aporte"] or not p["justificacion"]:
            pendientes.append("Especifica el aporte de terceros y justifica el gasto adicional.")
        if p["aporte"]:
            if p["aporte"] > bruto:
                pendientes.append("El aporte de terceros excede el subtotal conocido; revisa sus soportes.")
            aporte = min(bruto, p["aporte"])
        pendientes.append("Verificar el soporte, la proporcionalidad y la autorización de la financiación parcial.")
    resultado.update(
        totalBruto=str(bruto.quantize(CENTAVO)), aporteTerceroAplicado=str(aporte.quantize(CENTAVO)),
        financiacionTerceros=p["financiacion"], total=str((bruto - aporte).quantize(CENTAVO)),
        estado="incompleta" if pendientes else "estimada",
    )
    return resultado


def vista_previa():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return {"mensaje": "Envía un objeto JSON con la agenda."}, 400
    tipo = "contratista" if get_jwt()["rol"] == COMISIONADO_CONTRATISTA else "funcionario"
    if payload.get("tipoAgenda", tipo) != tipo:
        return {"mensaje": "El tipo de agenda no corresponde a la cuenta."}, 403
    try:
        fechas(payload)
        with get_connection() as connection:
            return proyectar(connection, payload, tipo, datetime.now(COLOMBIA).date()), 200
    except DatosGastosInvalidos as error:
        return {"mensaje": str(error)}, 400


def cargar_proyeccion(connection, id_agenda):
    agenda = connection.execute(
        """SELECT a.tipo_agenda,a.fecha_inicio,a.fecha_fin,a.fecha_creacion,a.datos_formulario,
                  (SELECT ad.id_destino FROM agenda_destinos ad WHERE ad.id_agenda=a.id_agenda
                   ORDER BY ad.orden,ad.id_agenda_destino LIMIT 1) AS destino
           FROM agendas a WHERE a.id_agenda=%s""", (id_agenda,)
    ).fetchone()
    if not agenda:
        raise DatosGastosInvalidos("Agenda no encontrada.")
    payload = {
        **agenda["datos_formulario"], "destinoId": agenda["destino"],
        "fechaInicio": str(agenda["fecha_inicio"]), "fechaFin": str(agenda["fecha_fin"]),
    }
    referencia = (agenda["fecha_creacion"].date() if agenda["tipo_agenda"] == "funcionario"
                  else datetime.now(COLOMBIA).date())
    try:
        resultado = proyectar(connection, payload, agenda["tipo_agenda"], referencia)
    except DatosGastosInvalidos as error:
        resultado = resultado_base(agenda["tipo_agenda"], agenda["fecha_inicio"], agenda["fecha_fin"], referencia)
        resultado["pendientes"].append(str(error))
    return referencia, payload, resultado


def registrar_proyeccion(connection, id_agenda):
    referencia, datos, resultado = cargar_proyeccion(connection, id_agenda)
    entrada = {k: datos[k] for k in ("gastos", "fechaInicio", "fechaFin", "destinoId", "origenId", "usaVehiculoSena") if k in datos}
    connection.execute(
        """INSERT INTO proyecciones_agenda(id_agenda,fecha_norma,datos,resultado)
           VALUES (%s,%s,%s,%s)""", (id_agenda, referencia, Jsonb(entrada), Jsonb(resultado)),
    )
    return resultado


def proyeccion_de_agenda(connection, id_agenda):
    guardada = connection.execute(
        """SELECT resultado FROM proyecciones_agenda WHERE id_agenda=%s
           ORDER BY id_proyeccion DESC LIMIT 1""", (id_agenda,)
    ).fetchone()
    return guardada["resultado"] if guardada else cargar_proyeccion(connection, id_agenda)[2]
