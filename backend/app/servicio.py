"""Lee la base de datos, arma los objetos del motor de cálculo y serializa resultados."""

from __future__ import annotations

import sqlite3
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from . import calculos as calc


class NoEncontrado(LookupError):
    pass


D = Decimal


# ---------------------------------------------------------------------------
# Lectura de datos maestros
# ---------------------------------------------------------------------------


def rubros(con: sqlite3.Connection) -> list[dict[str, Any]]:
    return [dict(r) for r in con.execute("SELECT codigo, nombre, orden FROM rubros ORDER BY orden")]


def parametros(con: sqlite3.Connection) -> dict[str, Decimal]:
    return {r["clave"]: D(r["valor"]) for r in con.execute("SELECT clave, valor FROM parametros")}


def consumo_combustible(con: sqlite3.Connection) -> dict[Decimal, Decimal]:
    return {
        D(r["diametro_pulg"]): D(r["galones_por_metro"])
        for r in con.execute("SELECT diametro_pulg, galones_por_metro FROM consumo_combustible")
    }


def umbrales(con: sqlite3.Connection) -> calc.Umbrales:
    p = parametros(con)
    return calc.Umbrales(verde=p["umbral_verde"], amarillo=p["umbral_amarillo"])


def _item(row: sqlite3.Row) -> calc.ItemPrecio:
    return calc.ItemPrecio(
        codigo=row["codigo"],
        nombre=row["nombre"],
        rubro=row["rubro"],
        unidad=row["unidad"],
        precio_unitario=D(row["precio_unitario"]),
        vida_util_m=D(row["vida_util_m"]) if row["vida_util_m"] else None,
    )


def fila_cotizacion(con: sqlite3.Connection, codigo: str) -> sqlite3.Row:
    row = con.execute(
        """SELECT c.*, t.nombre AS tipo_nombre, t.pct_utilidad, p.nombre AS proyecto_nombre
           FROM cotizaciones c JOIN tipos_proyecto t ON t.codigo = c.tipo_proyecto
           LEFT JOIN proyectos p ON p.codigo = c.proyecto
           WHERE c.codigo = ?""",
        (codigo,),
    ).fetchone()
    if row is None:
        raise NoEncontrado(f"No existe la cotización {codigo}.")
    return row


def actividad(row: sqlite3.Row) -> calc.Actividad:
    return calc.Actividad(metros=D(row["metros"]), diametro_pulg=D(row["diametro_pulg"]), dias=D(row["dias"]))


def lineas(con: sqlite3.Connection, codigo: str) -> list[calc.Linea]:
    filas = con.execute(
        """SELECT l.regla, l.factor, l.nota, i.*
           FROM lineas_cotizacion l JOIN items_catalogo i ON i.codigo = l.item
           WHERE l.cotizacion = ? ORDER BY l.orden""",
        (codigo,),
    ).fetchall()
    return [calc.Linea(item=_item(f), regla=calc.Regla(f["regla"]), factor=D(f["factor"]), nota=f["nota"]) for f in filas]


# ---------------------------------------------------------------------------
# Cálculo
# ---------------------------------------------------------------------------


def calcular(con: sqlite3.Connection, codigo: str) -> tuple[sqlite3.Row, calc.Cotizacion]:
    row = fila_cotizacion(con, codigo)
    p = parametros(con)
    pct = calc.PorcentajesAIU(
        administracion=p["pct_administracion"],
        imprevistos=p["pct_imprevistos"],
        utilidad=D(row["pct_utilidad"]),
        iva=p["pct_iva"],
    )
    cot = calc.calcular_cotizacion(
        lineas(con, codigo),
        actividad(row),
        pct,
        consumo_combustible(con),
        [r["codigo"] for r in rubros(con)],
    )
    return row, cot


def desgaste(con: sqlite3.Connection, codigo: str, cot: calc.Cotizacion) -> list[dict[str, Any]]:
    """Herramientas con vida útil de la cotización: lo presupuestado y, si se registró, el uso real."""
    registros = {r["item"]: r for r in con.execute("SELECT * FROM desgaste_real WHERE cotizacion = ?", (codigo,))}
    vidas = {r["codigo"]: r["vida_util_m"] for r in con.execute("SELECT codigo, vida_util_m FROM items_catalogo")}
    salida = []
    for l in cot.lineas:
        if l.regla != calc.Regla.DESGASTE or not vidas.get(l.codigo):
            continue
        vida = D(vidas[l.codigo])
        reg = registros.get(l.codigo)
        real = None
        if reg is not None:
            real = calc.desgaste_real(l.precio_unitario, l.factor, vida, D(reg["metros_usados"]), int(reg["bajas"]))
        salida.append({
            "item": l.codigo, "nombre": l.nombre, "rubro": l.rubro, "unidad": l.unidad,
            "precio_unitario": l.precio_unitario, "factor": l.factor, "vida_util_m": vida,
            "presupuestado": l.subtotal, "cantidad_presupuestada": l.cantidad,
            "registrado": reg is not None,
            "metros_usados": D(reg["metros_usados"]) if reg else None,
            "bajas": int(reg["bajas"]) if reg else 0,
            "real": real,
        })
    return salida


def calcular_control(con: sqlite3.Connection, codigo: str) -> tuple[sqlite3.Row, calc.Cotizacion, calc.Control | None]:
    row, cot = calcular(con, codigo)
    ej = con.execute("SELECT * FROM ejecuciones WHERE cotizacion = ?", (codigo,)).fetchone()
    if ej is None:
        return row, cot, None
    gastos = {
        r["rubro"]: D(r["valor"])
        for r in con.execute("SELECT rubro, valor FROM gastos_reales WHERE cotizacion = ?", (codigo,))
    }
    # El desgaste registrado de las herramientas se suma solo al gasto real de su rubro.
    for d in desgaste(con, codigo, cot):
        if d["real"] is not None:
            gastos[d["rubro"]] = gastos.get(d["rubro"], D(0)) + d["real"]
    ctrl = calc.calcular_control(
        cot, gastos, actividad(row), D(ej["metros_reales"]), D(ej["dias_reales"]), umbrales(con)
    )
    return row, cot, ctrl


# ---------------------------------------------------------------------------
# Serialización (redondeo solo al presentar)
# ---------------------------------------------------------------------------


def dinero(x: Decimal) -> float:
    return float(x.quantize(D("0.01"), rounding=ROUND_HALF_UP))


def num(x: Decimal, decimales: int = 4) -> float:
    return float(x.quantize(D(1).scaleb(-decimales), rounding=ROUND_HALF_UP))


def serializar_cotizacion(con: sqlite3.Connection, row: sqlite3.Row, cot: calc.Cotizacion) -> dict[str, Any]:
    nombres = {r["codigo"]: r["nombre"] for r in rubros(con)}
    return {
        "codigo": row["codigo"],
        "nombre": row["nombre"],
        "cliente": row["cliente"],
        "descripcion": row["descripcion"],
        "proyecto": row["proyecto"],
        "proyecto_nombre": row["proyecto_nombre"],
        "actividad": {
            "metros": num(D(row["metros"])),
            "diametro_pulg": num(D(row["diametro_pulg"])),
            "dias": num(D(row["dias"])),
            "tipo_proyecto": row["tipo_proyecto"],
            "tipo_proyecto_nombre": row["tipo_nombre"],
            "galones_por_metro": num(cot.galones_por_metro) if cot.galones_por_metro is not None else None,
        },
        "lineas": [
            {
                "codigo": l.codigo,
                "nombre": l.nombre,
                "rubro": l.rubro,
                "unidad": l.unidad,
                "regla": l.regla.value,
                "factor": num(l.factor),
                "cantidad": num(l.cantidad),
                "precio_unitario": dinero(l.precio_unitario),
                "subtotal": dinero(l.subtotal),
                "detalle": l.detalle,
                "nota": l.nota,
            }
            for l in cot.lineas
        ],
        "rubros": [
            {"codigo": r, "nombre": nombres.get(r, r), "subtotal": dinero(v),
             "participacion_pct": num(v / cot.costos_directos * 100, 2) if cot.costos_directos else 0.0}
            for r, v in cot.subtotales_rubro.items()
        ],
        "porcentajes": {
            "administracion": num(cot.porcentajes.administracion),
            "imprevistos": num(cot.porcentajes.imprevistos),
            "utilidad": num(cot.porcentajes.utilidad),
            "iva": num(cot.porcentajes.iva),
        },
        "costos_directos": dinero(cot.costos_directos),
        "administracion": dinero(cot.administracion),
        "imprevistos": dinero(cot.imprevistos),
        "utilidad": dinero(cot.utilidad),
        "iva": dinero(cot.iva),
        "total": dinero(cot.total),
        "precio_por_metro": dinero(cot.total / D(row["metros"])) if D(row["metros"]) else 0.0,
    }


def serializar_control(con: sqlite3.Connection, codigo: str) -> dict[str, Any]:
    row, cot, ctrl = calcular_control(con, codigo)
    ej = con.execute("SELECT * FROM ejecuciones WHERE cotizacion = ?", (codigo,)).fetchone()
    manual = {r["rubro"]: dinero(D(r["valor"])) for r in con.execute(
        "SELECT rubro, valor FROM gastos_reales WHERE cotizacion = ?", (codigo,))}
    base = {
        "cotizacion": serializar_cotizacion(con, row, cot),
        "gastos_manuales": manual,
        "desgaste": [
            {
                **{k: v for k, v in d.items() if k not in ("precio_unitario", "factor", "vida_util_m", "presupuestado",
                                                         "cantidad_presupuestada", "metros_usados", "real")},
                "precio_unitario": dinero(d["precio_unitario"]),
                "factor": num(d["factor"]),
                "vida_util_m": num(d["vida_util_m"]),
                "presupuestado": dinero(d["presupuestado"]),
                "metros_presupuestados": num(d["cantidad_presupuestada"] * d["vida_util_m"] / d["factor"]) if d["factor"] else 0.0,
                "metros_usados": num(d["metros_usados"]) if d["metros_usados"] is not None else None,
                "real": dinero(d["real"]) if d["real"] is not None else None,
                "vida_consumida_pct": num(d["factor"] * d["metros_usados"] / d["vida_util_m"] * 100, 1)
                if d["metros_usados"] is not None else None,
            }
            for d in desgaste(con, codigo, cot)
        ],
    }
    if ctrl is None:
        return {**base, "control": None, "ejecucion": None}
    nombres = {r["codigo"]: r["nombre"] for r in rubros(con)}
    r = ctrl.rendimiento
    return {
        **base,
        "ejecucion": {"metros_reales": num(D(ej["metros_reales"])), "dias_reales": num(D(ej["dias_reales"]))},
        "control": {
            "rubros": [
                {
                    "codigo": c.rubro,
                    "nombre": nombres.get(c.rubro, c.rubro),
                    "presupuestado": dinero(c.presupuestado),
                    "real": dinero(c.real),
                    "diferencia": dinero(c.diferencia),
                    "desviacion_pct": num(c.desviacion_pct, 2),
                    "semaforo": c.semaforo.value,
                }
                for c in ctrl.rubros
            ],
            "presupuestado_total": dinero(ctrl.presupuestado_total),
            "real_total": dinero(ctrl.real_total),
            "sobrecosto": dinero(ctrl.sobrecosto),
            "sobrecosto_pct": num(ctrl.sobrecosto_pct, 2),
            "semaforo_total": ctrl.semaforo_total.value,
            "imprevistos": dinero(ctrl.imprevistos),
            "imprevistos_usados": dinero(ctrl.imprevistos_usados),
            "imprevistos_sobrantes": dinero(ctrl.imprevistos_sobrantes),
            "exceso_sobre_imprevistos": dinero(ctrl.exceso_sobre_imprevistos),
            "utilidad_presupuestada": dinero(ctrl.utilidad_presupuestada),
            "utilidad_real": dinero(ctrl.utilidad_real),
            "utilidad_perdida": dinero(ctrl.utilidad_perdida),
            "utilidad_perdida_pct": num(ctrl.utilidad_perdida_pct, 2),
            "conteo_semaforos": ctrl.conteo_semaforos,
            "rendimiento": {
                "planeado": num(r.planeado, 2),
                "real": num(r.real, 2),
                "diferencia": num(r.diferencia, 2),
                "desviacion_pct": num(r.desviacion_pct, 2),
                "semaforo": r.semaforo.value,
            },
        },
    }


# ---------------------------------------------------------------------------
# Proyectos: agrupan varias actividades (cotizaciones) y consolidan su presupuesto
# ---------------------------------------------------------------------------


def fila_proyecto(con: sqlite3.Connection, codigo: str) -> sqlite3.Row:
    row = con.execute("SELECT * FROM proyectos WHERE codigo = ?", (codigo,)).fetchone()
    if row is None:
        raise NoEncontrado(f"No existe el proyecto {codigo}.")
    return row


def resumen_proyecto(con: sqlite3.Connection, row: sqlite3.Row, detalle: bool = False) -> dict[str, Any]:
    """Suma el presupuesto de todas las actividades del proyecto y, de las que ya
    tienen ejecución registrada, el gasto real, el sobrecosto y los semáforos en rojo."""
    nombres = {r["codigo"]: r["nombre"] for r in rubros(con)}
    por_rubro: dict[str, Decimal] = {r: D(0) for r in nombres}
    real_rubro: dict[str, Decimal] = {r: D(0) for r in nombres}
    total = cd = utilidad = D(0)
    presup_ej = real = util_real = util_pres = D(0)
    rojos = ejecutadas = 0
    actividades = []
    for f in con.execute("SELECT codigo FROM cotizaciones WHERE proyecto = ? ORDER BY creada_en, codigo",
                         (row["codigo"],)).fetchall():
        try:
            fila, cot, ctrl = calcular_control(con, f["codigo"])
        except calc.ErrorCalculo as e:
            actividades.append({"codigo": f["codigo"], "nombre": f["codigo"], "error": str(e)})
            continue
        total += cot.total
        cd += cot.costos_directos
        utilidad += cot.utilidad
        for r, v in cot.subtotales_rubro.items():
            por_rubro[r] = por_rubro.get(r, D(0)) + v
        act = {
            "codigo": fila["codigo"], "nombre": fila["nombre"], "error": None,
            "metros": num(D(fila["metros"])), "diametro_pulg": num(D(fila["diametro_pulg"])),
            "dias": num(D(fila["dias"])), "tipo_proyecto_nombre": fila["tipo_nombre"],
            "costos_directos": dinero(cot.costos_directos), "total": dinero(cot.total),
            "ejecutada": ctrl is not None, "semaforo": None, "sobrecosto_pct": None, "rojos": 0,
        }
        if ctrl is not None:
            ejecutadas += 1
            presup_ej += ctrl.presupuestado_total
            real += ctrl.real_total
            util_pres += ctrl.utilidad_presupuestada
            util_real += ctrl.utilidad_real
            rojos += ctrl.conteo_semaforos.get("rojo", 0)
            for c in ctrl.rubros:
                real_rubro[c.rubro] = real_rubro.get(c.rubro, D(0)) + c.real
            act.update(semaforo=ctrl.semaforo_total.value, sobrecosto_pct=num(ctrl.sobrecosto_pct, 2),
                       rojos=ctrl.conteo_semaforos.get("rojo", 0))
        actividades.append(act)

    sobrecosto = real - presup_ej
    salida: dict[str, Any] = {
        "codigo": row["codigo"], "nombre": row["nombre"], "cliente": row["cliente"],
        "ubicacion": row["ubicacion"], "descripcion": row["descripcion"],
        "estado": row["estado"], "color": row["color"], "creado_en": row["creado_en"],
        "n_actividades": len(actividades), "n_ejecutadas": ejecutadas,
        "total": dinero(total), "costos_directos": dinero(cd), "utilidad": dinero(utilidad),
        "rojos": rojos,
        "ejecucion": None if ejecutadas == 0 else {
            "presupuestado": dinero(presup_ej), "real": dinero(real),
            "sobrecosto": dinero(sobrecosto),
            "sobrecosto_pct": num(sobrecosto / presup_ej * 100, 2) if presup_ej else 0.0,
            "semaforo": calc.semaforo(sobrecosto / presup_ej * 100 if presup_ej else D(0), umbrales(con)).value,
            "utilidad_presupuestada": dinero(util_pres), "utilidad_real": dinero(util_real),
        },
        "actividades": [{"codigo": a["codigo"], "nombre": a["nombre"]} for a in actividades],
    }
    if detalle:
        salida["actividades"] = actividades
        salida["rubros"] = [
            {"codigo": r, "nombre": nombres[r], "presupuestado": dinero(por_rubro[r]),
             "real": dinero(real_rubro[r]) if ejecutadas else None,
             "participacion_pct": num(por_rubro[r] / cd * 100, 2) if cd else 0.0}
            for r in nombres
        ]
    return salida
