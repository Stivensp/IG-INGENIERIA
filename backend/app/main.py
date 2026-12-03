"""API HTTP del cotizador y control de obra (FastAPI)."""

from __future__ import annotations

import json
import re
import sqlite3
import unicodedata
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import calculos as calc
from . import db, servicio

app = FastAPI(title="Ethos IA · Cotizador y control de obra", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_conexion: sqlite3.Connection | None = None


def get_con() -> sqlite3.Connection:
    global _conexion
    if _conexion is None:
        _conexion = db.conectar()
        db.inicializar(_conexion)
    return _conexion


Con = Annotated[sqlite3.Connection, Depends(get_con)]

NoNegativo = Annotated[Decimal, Field(ge=0)]
Positivo = Annotated[Decimal, Field(gt=0)]
Porcentaje = Annotated[Decimal, Field(ge=0, le=100)]


@app.exception_handler(servicio.NoEncontrado)
async def _no_encontrado(_: Request, exc: servicio.NoEncontrado) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(calc.ErrorCalculo)
async def _error_calculo(_: Request, exc: calc.ErrorCalculo) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc)})


def _existe(con: sqlite3.Connection, tabla: str, columna: str, valor: str, mensaje: str) -> None:
    if con.execute(f"SELECT 1 FROM {tabla} WHERE {columna} = ?", (valor,)).fetchone() is None:
        raise HTTPException(404, mensaje)


# ---------------------------------------------------------------------------
# Datos maestros
# ---------------------------------------------------------------------------


@app.get("/api/rubros")
def listar_rubros(con: Con):
    usos = {r["rubro"]: r["n"] for r in con.execute("SELECT rubro, COUNT(*) AS n FROM items_catalogo GROUP BY rubro")}
    return [{**r, "items": usos.get(r["codigo"], 0)} for r in servicio.rubros(con)]


def _codigo_desde(con: sqlite3.Connection, tabla: str, nombre: str) -> str:
    """Código legible y único a partir del nombre: "Mano de obra" -> "mano_de_obra"."""
    base = unicodedata.normalize("NFKD", nombre).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "_", base).strip("_")[:40] or "nuevo"
    codigo, n = base, 2
    while con.execute(f"SELECT 1 FROM {tabla} WHERE codigo = ?", (codigo,)).fetchone():
        codigo, n = f"{base}_{n}", n + 1
    return codigo


def _nombre_libre(con: sqlite3.Connection, tabla: str, nombre: str, excepto: str | None = None) -> None:
    fila = con.execute(f"SELECT codigo FROM {tabla} WHERE lower(nombre) = lower(?)", (nombre.strip(),)).fetchone()
    if fila and fila["codigo"] != excepto:
        raise HTTPException(409, f"Ya existe uno llamado «{nombre.strip()}».")


Nombre = Annotated[str, Field(min_length=2, max_length=80)]


class NuevoRubro(BaseModel):
    nombre: Nombre


class CambioRubro(BaseModel):
    nombre: Nombre


class OrdenRubros(BaseModel):
    codigos: list[str]


@app.post("/api/rubros", status_code=201)
def crear_rubro(r: NuevoRubro, con: Con):
    _nombre_libre(con, "rubros", r.nombre)
    codigo = _codigo_desde(con, "rubros", r.nombre)
    orden = con.execute("SELECT COALESCE(MAX(orden), 0) + 1 FROM rubros").fetchone()[0]
    with db.transaccion(con):
        con.execute("INSERT INTO rubros (codigo, nombre, orden) VALUES (?, ?, ?)", (codigo, r.nombre.strip(), orden))
    return {"codigo": codigo}


@app.patch("/api/rubros/{codigo}")
def actualizar_rubro(codigo: str, cambio: CambioRubro, con: Con):
    _existe(con, "rubros", "codigo", codigo, f"No existe el rubro {codigo}.")
    _nombre_libre(con, "rubros", cambio.nombre, excepto=codigo)
    with db.transaccion(con):
        con.execute("UPDATE rubros SET nombre = ? WHERE codigo = ?", (cambio.nombre.strip(), codigo))
    return {"ok": True}


@app.put("/api/rubros/orden")
def ordenar_rubros(o: OrdenRubros, con: Con):
    actuales = {r["codigo"] for r in servicio.rubros(con)}
    if set(o.codigos) != actuales or len(o.codigos) != len(actuales):
        raise HTTPException(422, "El nuevo orden debe incluir todos los rubros una sola vez.")
    with db.transaccion(con):
        con.executemany("UPDATE rubros SET orden = ? WHERE codigo = ?", [(n + 1, c) for n, c in enumerate(o.codigos)])
    return {"ok": True}


@app.delete("/api/rubros/{codigo}")
def borrar_rubro(codigo: str, con: Con):
    _existe(con, "rubros", "codigo", codigo, f"No existe el rubro {codigo}.")
    items = con.execute("SELECT COUNT(*) FROM items_catalogo WHERE rubro = ?", (codigo,)).fetchone()[0]
    if items:
        raise HTTPException(409, f"El rubro tiene {items} ítem(s) en el catálogo: muévelos a otro rubro o bórralos primero.")
    con_gasto = con.execute(
        "SELECT COUNT(*) FROM gastos_reales WHERE rubro = ? AND CAST(valor AS REAL) <> 0", (codigo,)).fetchone()[0]
    if con_gasto:
        raise HTTPException(409, f"El rubro tiene gasto real registrado en {con_gasto} cotización(es); no se puede borrar.")
    if con.execute("SELECT COUNT(*) FROM rubros").fetchone()[0] <= 1:
        raise HTTPException(409, "Debe quedar al menos un rubro.")
    with db.transaccion(con):
        con.execute("DELETE FROM gastos_reales WHERE rubro = ?", (codigo,))
        con.execute("DELETE FROM rubros WHERE codigo = ?", (codigo,))
    return {"ok": True}


@app.get("/api/catalogo")
def listar_catalogo(con: Con):
    filas = con.execute(
        """SELECT i.*, r.nombre AS rubro_nombre,
                  (SELECT COUNT(*) FROM lineas_cotizacion l WHERE l.item = i.codigo) AS usos
           FROM items_catalogo i JOIN rubros r ON r.codigo = i.rubro
           ORDER BY r.orden, i.nombre"""
    ).fetchall()
    return [
        {**dict(f), "precio_unitario": float(f["precio_unitario"]),
         "vida_util_m": float(f["vida_util_m"]) if f["vida_util_m"] else None}
        for f in filas
    ]


class CambioItem(BaseModel):
    precio_unitario: Positivo
    vida_util_m: Positivo | None = None


@app.put("/api/catalogo/{codigo}")
def actualizar_item(codigo: str, cambio: CambioItem, con: Con):
    _existe(con, "items_catalogo", "codigo", codigo, f"No existe el ítem {codigo}.")
    with db.transaccion(con):
        con.execute(
            """UPDATE items_catalogo SET precio_unitario = ?, vida_util_m = COALESCE(?, vida_util_m),
               actualizado_en = datetime('now') WHERE codigo = ?""",
            (str(cambio.precio_unitario), str(cambio.vida_util_m) if cambio.vida_util_m else None, codigo),
        )
    return {"ok": True}


class DatosItem(BaseModel):
    nombre: Annotated[str, Field(min_length=2, max_length=80)] | None = None
    unidad: Annotated[str, Field(min_length=1, max_length=30)] | None = None
    rubro: str | None = None


@app.patch("/api/catalogo/{codigo}")
def editar_item(codigo: str, cambio: DatosItem, con: Con):
    """Renombra el ítem, cambia su unidad o lo mueve a otro rubro."""
    _existe(con, "items_catalogo", "codigo", codigo, f"No existe el ítem {codigo}.")
    if cambio.rubro is not None:
        _existe(con, "rubros", "codigo", cambio.rubro, f"No existe el rubro {cambio.rubro}.")
    campos = {k: v.strip() for k, v in cambio.model_dump(exclude_none=True).items()}
    if campos:
        sets = ", ".join(f"{k} = ?" for k in campos)
        with db.transaccion(con):
            con.execute(f"UPDATE items_catalogo SET {sets}, actualizado_en = datetime('now') WHERE codigo = ?",
                        [*campos.values(), codigo])
    return {"ok": True}


@app.delete("/api/catalogo/{codigo}")
def borrar_item(codigo: str, con: Con):
    _existe(con, "items_catalogo", "codigo", codigo, f"No existe el ítem {codigo}.")
    usos = con.execute("SELECT COUNT(DISTINCT cotizacion) FROM lineas_cotizacion WHERE item = ?", (codigo,)).fetchone()[0]
    if usos:
        raise HTTPException(409, f"El ítem se usa en {usos} cotización(es): quítalo de ellas antes de borrarlo.")
    with db.transaccion(con):
        con.execute("DELETE FROM items_catalogo WHERE codigo = ?", (codigo,))
    return {"ok": True}


class NuevoItem(BaseModel):
    codigo: Annotated[str, Field(pattern=r"^[a-z0-9_]+$", min_length=2, max_length=40)]
    nombre: Annotated[str, Field(min_length=2, max_length=80)]
    rubro: str
    unidad: Annotated[str, Field(min_length=1, max_length=30)]
    precio_unitario: Positivo
    vida_util_m: Positivo | None = None


@app.post("/api/catalogo", status_code=201)
def crear_item(item: NuevoItem, con: Con):
    _existe(con, "rubros", "codigo", item.rubro, f"No existe el rubro {item.rubro}.")
    try:
        with db.transaccion(con):
            con.execute(
                """INSERT INTO items_catalogo (codigo, nombre, rubro, unidad, precio_unitario, vida_util_m)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (item.codigo, item.nombre, item.rubro, item.unidad, str(item.precio_unitario),
                 str(item.vida_util_m) if item.vida_util_m else None),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(409, f"Ya existe un ítem con el código {item.codigo}.")
    return {"ok": True}


@app.get("/api/parametros")
def listar_parametros(con: Con):
    return [
        {**dict(f), "valor": float(f["valor"])}
        for f in con.execute("SELECT clave, valor, nombre, descripcion FROM parametros ORDER BY rowid")
    ]


class CambioValor(BaseModel):
    valor: Porcentaje


@app.put("/api/parametros/{clave}")
def actualizar_parametro(clave: str, cambio: CambioValor, con: Con):
    _existe(con, "parametros", "clave", clave, f"No existe el parámetro {clave}.")
    p = servicio.parametros(con)
    nuevo = {**p, clave: cambio.valor}
    if nuevo["umbral_verde"] > nuevo["umbral_amarillo"]:
        raise HTTPException(422, "El límite verde del semáforo no puede ser mayor que el límite amarillo.")
    with db.transaccion(con):
        con.execute("UPDATE parametros SET valor = ? WHERE clave = ?", (str(cambio.valor), clave))
    return {"ok": True}


@app.get("/api/tipos-proyecto")
def listar_tipos(con: Con):
    usos = {r["tipo_proyecto"]: r["n"] for r in con.execute(
        "SELECT tipo_proyecto, COUNT(*) AS n FROM cotizaciones GROUP BY tipo_proyecto")}
    return [
        {**dict(f), "pct_utilidad": float(f["pct_utilidad"]), "cotizaciones": usos.get(f["codigo"], 0)}
        for f in con.execute("SELECT * FROM tipos_proyecto ORDER BY rowid")
    ]


class CambioUtilidad(BaseModel):
    pct_utilidad: Porcentaje


@app.put("/api/tipos-proyecto/{codigo}")
def actualizar_tipo(codigo: str, cambio: CambioUtilidad, con: Con):
    _existe(con, "tipos_proyecto", "codigo", codigo, f"No existe el tipo de proyecto {codigo}.")
    with db.transaccion(con):
        con.execute("UPDATE tipos_proyecto SET pct_utilidad = ? WHERE codigo = ?", (str(cambio.pct_utilidad), codigo))
    return {"ok": True}


class NuevoTipo(BaseModel):
    nombre: Nombre
    pct_utilidad: Porcentaje


class CambioTipo(BaseModel):
    nombre: Nombre | None = None
    pct_utilidad: Porcentaje | None = None


@app.post("/api/tipos-proyecto", status_code=201)
def crear_tipo(t: NuevoTipo, con: Con):
    _nombre_libre(con, "tipos_proyecto", t.nombre)
    codigo = _codigo_desde(con, "tipos_proyecto", t.nombre)
    with db.transaccion(con):
        con.execute("INSERT INTO tipos_proyecto (codigo, nombre, pct_utilidad) VALUES (?, ?, ?)",
                    (codigo, t.nombre.strip(), str(t.pct_utilidad)))
    return {"codigo": codigo}


@app.patch("/api/tipos-proyecto/{codigo}")
def editar_tipo(codigo: str, cambio: CambioTipo, con: Con):
    _existe(con, "tipos_proyecto", "codigo", codigo, f"No existe el tipo de proyecto {codigo}.")
    with db.transaccion(con):
        if cambio.nombre is not None:
            _nombre_libre(con, "tipos_proyecto", cambio.nombre, excepto=codigo)
            con.execute("UPDATE tipos_proyecto SET nombre = ? WHERE codigo = ?", (cambio.nombre.strip(), codigo))
        if cambio.pct_utilidad is not None:
            con.execute("UPDATE tipos_proyecto SET pct_utilidad = ? WHERE codigo = ?", (str(cambio.pct_utilidad), codigo))
    return {"ok": True}


@app.delete("/api/tipos-proyecto/{codigo}")
def borrar_tipo(codigo: str, con: Con):
    _existe(con, "tipos_proyecto", "codigo", codigo, f"No existe el tipo de proyecto {codigo}.")
    usos = con.execute("SELECT COUNT(*) FROM cotizaciones WHERE tipo_proyecto = ?", (codigo,)).fetchone()[0]
    if usos:
        raise HTTPException(409, f"Lo usan {usos} cotización(es): cámbiales el tipo antes de borrarlo.")
    if con.execute("SELECT COUNT(*) FROM tipos_proyecto").fetchone()[0] <= 1:
        raise HTTPException(409, "Debe quedar al menos un tipo de proyecto para poder cotizar.")
    with db.transaccion(con):
        con.execute("DELETE FROM tipos_proyecto WHERE codigo = ?", (codigo,))
    return {"ok": True}


@app.get("/api/combustible")
def listar_combustible(con: Con):
    return [
        {"diametro_pulg": float(k), "galones_por_metro": float(v)}
        for k, v in sorted(servicio.consumo_combustible(con).items())
    ]


class Consumo(BaseModel):
    diametro_pulg: Positivo
    galones_por_metro: Positivo


def _clave_diametro(con: sqlite3.Connection, diametro: Decimal) -> str | None:
    for r in con.execute("SELECT diametro_pulg FROM consumo_combustible"):
        if Decimal(r["diametro_pulg"]) == diametro:
            return r["diametro_pulg"]
    return None


@app.put("/api/combustible")
def guardar_consumo(c: Consumo, con: Con):
    """Crea o actualiza el consumo de un diámetro."""
    clave = _clave_diametro(con, c.diametro_pulg)
    with db.transaccion(con):
        if clave:
            con.execute("UPDATE consumo_combustible SET galones_por_metro = ? WHERE diametro_pulg = ?",
                        (str(c.galones_por_metro), clave))
        else:
            con.execute("INSERT INTO consumo_combustible VALUES (?, ?)",
                        (str(c.diametro_pulg.normalize()), str(c.galones_por_metro)))
    return {"ok": True}


@app.delete("/api/combustible/{diametro}")
def borrar_consumo(diametro: Decimal, con: Con):
    clave = _clave_diametro(con, diametro)
    if clave is None:
        raise HTTPException(404, "Diámetro no registrado.")
    en_uso = [r["codigo"] for r in con.execute("SELECT codigo, diametro_pulg FROM cotizaciones")
              if Decimal(r["diametro_pulg"]) == diametro]
    if en_uso:
        raise HTTPException(409, f"El diámetro está en uso en: {', '.join(en_uso)}.")
    with db.transaccion(con):
        con.execute("DELETE FROM consumo_combustible WHERE diametro_pulg = ?", (clave,))
    return {"ok": True}


# ---------------------------------------------------------------------------
# Cotizaciones (Nivel 1)
# ---------------------------------------------------------------------------


@app.get("/api/cotizaciones")
def listar_cotizaciones(con: Con, proyecto: str | None = None):
    salida = []
    sql = "SELECT codigo, proyecto FROM cotizaciones"
    args: tuple = ()
    if proyecto:
        sql += " WHERE proyecto = ?"
        args = (proyecto,)
    for f in con.execute(sql + " ORDER BY creada_en, codigo", args).fetchall():
        try:
            row, cot, ctrl = servicio.calcular_control(con, f["codigo"])
            salida.append({
                "codigo": row["codigo"], "nombre": row["nombre"], "cliente": row["cliente"],
                "proyecto": row["proyecto"],
                "creada_en": row["creada_en"],
                "actualizada_en": row["actualizada_en"] or row["creada_en"],
                "metros": servicio.num(Decimal(row["metros"])), "dias": servicio.num(Decimal(row["dias"])),
                "diametro_pulg": servicio.num(Decimal(row["diametro_pulg"])),
                "ejecutada": ctrl is not None,
                "semaforo": ctrl.semaforo_total.value if ctrl else None,
                "sobrecosto_pct": servicio.num(ctrl.sobrecosto_pct, 2) if ctrl else None,
                "tipo_proyecto_nombre": row["tipo_nombre"], "total": servicio.dinero(cot.total),
                "costos_directos": servicio.dinero(cot.costos_directos), "error": None,
            })
        except calc.ErrorCalculo as e:
            salida.append({"codigo": f["codigo"], "nombre": f["codigo"], "proyecto": f["proyecto"], "error": str(e)})
    return salida


@app.get("/api/cotizaciones/{codigo}")
def obtener_cotizacion(codigo: str, con: Con):
    row, cot = servicio.calcular(con, codigo)
    return servicio.serializar_cotizacion(con, row, cot)


class CambioActividad(BaseModel):
    metros: Positivo | None = None
    diametro_pulg: Positivo | None = None
    dias: Positivo | None = None
    tipo_proyecto: str | None = None
    nombre: Annotated[str, Field(min_length=2, max_length=120)] | None = None
    cliente: Annotated[str, Field(max_length=120)] | None = None


@app.patch("/api/cotizaciones/{codigo}")
def actualizar_cotizacion(codigo: str, cambio: CambioActividad, con: Con):
    servicio.fila_cotizacion(con, codigo)
    datos = cambio.model_dump(exclude_none=True)
    if "tipo_proyecto" in datos:
        _existe(con, "tipos_proyecto", "codigo", datos["tipo_proyecto"], "Tipo de proyecto no válido.")
    if "diametro_pulg" in datos:
        clave = _clave_diametro(con, datos["diametro_pulg"])
        if clave is None:
            raise HTTPException(422, "Ese diámetro no tiene consumo de combustible registrado en Parámetros.")
        datos["diametro_pulg"] = clave
    if datos:
        sets = ", ".join(f"{k} = ?" for k in datos)
        with db.transaccion(con):
            con.execute(f"UPDATE cotizaciones SET {sets} WHERE codigo = ?",
                        [str(v) if isinstance(v, Decimal) else v for v in datos.values()] + [codigo])
            db.tocar(con, codigo)
    return obtener_cotizacion(codigo, con)


class LineaEntrada(BaseModel):
    item: str
    regla: Literal["fija", "por_dia", "por_metro", "desgaste", "combustible"]
    factor: NoNegativo
    nota: Annotated[str, Field(max_length=200)] = ""


@app.put("/api/cotizaciones/{codigo}/lineas")
def reemplazar_lineas(codigo: str, lineas: list[LineaEntrada], con: Con):
    servicio.fila_cotizacion(con, codigo)
    for l in lineas:
        _existe(con, "items_catalogo", "codigo", l.item, f"No existe el ítem {l.item}.")
    with db.transaccion(con):
        con.execute("DELETE FROM lineas_cotizacion WHERE cotizacion = ?", (codigo,))
        con.executemany(
            "INSERT INTO lineas_cotizacion (cotizacion, item, regla, factor, nota, orden) VALUES (?, ?, ?, ?, ?, ?)",
            [(codigo, l.item, l.regla, str(l.factor), l.nota, n) for n, l in enumerate(lineas)],
        )
        db.tocar(con, codigo)
    return obtener_cotizacion(codigo, con)


def _siguiente(con: sqlite3.Connection, tabla: str, prefijo: str) -> str:
    numeros = [int(r["codigo"].split("-")[-1]) for r in con.execute(f"SELECT codigo FROM {tabla}")
               if r["codigo"].split("-")[-1].isdigit()]
    return f"{prefijo}-{(max(numeros, default=0) + 1):03d}"


def _copiar_cotizacion(con: sqlite3.Connection, origen: sqlite3.Row, proyecto: str, nombre: str,
                       cliente: str, metros: str, diametro: str, dias: str, tipo: str) -> str:
    """Crea una actividad nueva copiando las lineas (items, reglas y factores) de otra."""
    nuevo = _siguiente(con, "cotizaciones", "COT")
    con.execute(
        """INSERT INTO cotizaciones (codigo, proyecto, nombre, cliente, descripcion, metros, diametro_pulg, dias, tipo_proyecto)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (nuevo, proyecto, nombre, cliente, origen["descripcion"], metros, diametro, dias, tipo),
    )
    con.execute(
        """INSERT INTO lineas_cotizacion (cotizacion, item, regla, factor, nota, orden)
           SELECT ?, item, regla, factor, nota, orden FROM lineas_cotizacion WHERE cotizacion = ?""",
        (nuevo, origen["codigo"]),
    )
    db.tocar(con, nuevo)
    return nuevo


@app.post("/api/cotizaciones/{codigo}/duplicar", status_code=201)
def duplicar_cotizacion(codigo: str, con: Con):
    row = servicio.fila_cotizacion(con, codigo)
    with db.transaccion(con):
        nuevo = _copiar_cotizacion(con, row, row["proyecto"], f"{row['nombre']} (copia)", row["cliente"],
                                   row["metros"], row["diametro_pulg"], row["dias"], row["tipo_proyecto"])
    return {"codigo": nuevo}


@app.delete("/api/cotizaciones/{codigo}")
def borrar_cotizacion(codigo: str, con: Con):
    row = servicio.fila_cotizacion(con, codigo)
    if con.execute("SELECT COUNT(*) FROM cotizaciones WHERE proyecto = ?", (row["proyecto"],)).fetchone()[0] <= 1:
        raise HTTPException(409, "Cada proyecto debe conservar al menos una actividad.")
    with db.transaccion(con):
        con.execute("DELETE FROM cotizaciones WHERE codigo = ?", (codigo,))
    return {"ok": True}


# ---------------------------------------------------------------------------
# Proyectos: agrupan actividades (cotizaciones) de una misma obra
# ---------------------------------------------------------------------------

Estado = Literal["cotizacion", "en_ejecucion", "terminado"]
Color = Literal["rosa", "lavanda", "amarillo", "gris"]


@app.get("/api/proyectos")
def listar_proyectos(con: Con):
    return [servicio.resumen_proyecto(con, r)
            for r in con.execute("SELECT * FROM proyectos ORDER BY creado_en, codigo").fetchall()]


@app.get("/api/proyectos/{codigo}")
def obtener_proyecto(codigo: str, con: Con):
    return servicio.resumen_proyecto(con, servicio.fila_proyecto(con, codigo), detalle=True)


class NuevaActividad(BaseModel):
    nombre: Annotated[str, Field(min_length=2, max_length=120)]
    metros: Positivo
    diametro_pulg: Positivo
    dias: Positivo
    tipo_proyecto: str
    plantilla: str | None = None  # cotizacion de la que se copian las lineas


class NuevoProyecto(BaseModel):
    nombre: Annotated[str, Field(min_length=2, max_length=120)]
    cliente: Annotated[str, Field(max_length=120)] = ""
    ubicacion: Annotated[str, Field(max_length=120)] = ""
    descripcion: Annotated[str, Field(max_length=400)] = ""
    estado: Estado = "cotizacion"
    color: Color = "lavanda"
    actividad: NuevaActividad


def _crear_actividad(con: sqlite3.Connection, proyecto: str, cliente: str, a: NuevaActividad) -> str:
    _existe(con, "tipos_proyecto", "codigo", a.tipo_proyecto, "Tipo de proyecto no válido.")
    diametro = _clave_diametro(con, a.diametro_pulg)
    if diametro is None:
        raise HTTPException(422, "Ese diámetro no tiene consumo de combustible registrado en Parámetros.")
    primera = con.execute("SELECT codigo FROM cotizaciones ORDER BY creada_en, codigo LIMIT 1").fetchone()
    plantilla = a.plantilla or (primera["codigo"] if primera else None)
    if plantilla is None:
        return _crear_desde_semilla(con, proyecto, a.nombre, cliente, str(a.metros), diametro, str(a.dias), a.tipo_proyecto)
    origen = servicio.fila_cotizacion(con, plantilla)
    return _copiar_cotizacion(con, origen, proyecto, a.nombre, cliente,
                              str(a.metros), diametro, str(a.dias), a.tipo_proyecto)


def _crear_desde_semilla(con: sqlite3.Connection, proyecto: str, nombre: str, cliente: str,
                         metros: str, diametro: str, dias: str, tipo: str) -> str:
    """Cartera vacía: crea la actividad con las líneas de la cotización base del caso
    (solo los ítems que siguen en el catálogo)."""
    base = json.loads(db.RUTA_SEMILLA.read_text(encoding="utf-8"))["cotizaciones"][0]
    existentes = {r["codigo"] for r in con.execute("SELECT codigo FROM items_catalogo")}
    nuevo = _siguiente(con, "cotizaciones", "COT")
    con.execute(
        """INSERT INTO cotizaciones (codigo, proyecto, nombre, cliente, descripcion, metros, diametro_pulg, dias, tipo_proyecto)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (nuevo, proyecto, nombre, cliente, base.get("descripcion", ""), metros, diametro, dias, tipo),
    )
    con.executemany(
        """INSERT INTO lineas_cotizacion (cotizacion, item, regla, factor, nota, orden)
           VALUES (?, ?, ?, ?, ?, ?)""",
        [(nuevo, l["item"], l["regla"], l["factor"], l.get("nota", ""), n)
         for n, l in enumerate(base["lineas"]) if l["item"] in existentes],
    )
    db.tocar(con, nuevo)
    return nuevo


@app.post("/api/proyectos", status_code=201)
def crear_proyecto(p: NuevoProyecto, con: Con):
    codigo = _siguiente(con, "proyectos", "PRY")
    with db.transaccion(con):
        con.execute(
            """INSERT INTO proyectos (codigo, nombre, cliente, ubicacion, descripcion, estado, color)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (codigo, p.nombre, p.cliente, p.ubicacion, p.descripcion, p.estado, p.color),
        )
        actividad = _crear_actividad(con, codigo, p.cliente, p.actividad)
    return {"codigo": codigo, "actividad": actividad}


@app.post("/api/proyectos/{codigo}/actividades", status_code=201)
def crear_actividad(codigo: str, a: NuevaActividad, con: Con):
    row = servicio.fila_proyecto(con, codigo)
    with db.transaccion(con):
        nuevo = _crear_actividad(con, codigo, row["cliente"], a)
    return {"codigo": nuevo}


class CambioProyecto(BaseModel):
    nombre: Annotated[str, Field(min_length=2, max_length=120)] | None = None
    cliente: Annotated[str, Field(max_length=120)] | None = None
    ubicacion: Annotated[str, Field(max_length=120)] | None = None
    descripcion: Annotated[str, Field(max_length=400)] | None = None
    estado: Estado | None = None
    color: Color | None = None


@app.patch("/api/proyectos/{codigo}")
def actualizar_proyecto(codigo: str, cambio: CambioProyecto, con: Con):
    servicio.fila_proyecto(con, codigo)
    datos = cambio.model_dump(exclude_none=True)
    if datos:
        sets = ", ".join(f"{k} = ?" for k in datos)
        with db.transaccion(con):
            con.execute(f"UPDATE proyectos SET {sets} WHERE codigo = ?", [*datos.values(), codigo])
    return obtener_proyecto(codigo, con)


@app.delete("/api/proyectos/{codigo}")
def borrar_proyecto(codigo: str, con: Con):
    servicio.fila_proyecto(con, codigo)
    with db.transaccion(con):
        con.execute("DELETE FROM cotizaciones WHERE proyecto = ?", (codigo,))
        con.execute("DELETE FROM proyectos WHERE codigo = ?", (codigo,))
    return {"ok": True}


# ---------------------------------------------------------------------------
# Control de obra (Nivel 2)
# ---------------------------------------------------------------------------


@app.get("/api/cotizaciones/{codigo}/control")
def obtener_control(codigo: str, con: Con):
    return servicio.serializar_control(con, codigo)


class Ejecucion(BaseModel):
    metros_reales: Positivo
    dias_reales: Positivo
    gastos: dict[str, NoNegativo]


@app.put("/api/cotizaciones/{codigo}/control")
def guardar_ejecucion(codigo: str, ej: Ejecucion, con: Con):
    servicio.fila_cotizacion(con, codigo)
    validos = {r["codigo"] for r in servicio.rubros(con)}
    invalidos = set(ej.gastos) - validos
    if invalidos:
        raise HTTPException(422, f"Rubros no válidos: {', '.join(sorted(invalidos))}.")
    with db.transaccion(con):
        con.execute(
            """INSERT INTO ejecuciones (cotizacion, metros_reales, dias_reales) VALUES (?, ?, ?)
               ON CONFLICT(cotizacion) DO UPDATE SET metros_reales = excluded.metros_reales,
                                                     dias_reales = excluded.dias_reales""",
            (codigo, str(ej.metros_reales), str(ej.dias_reales)),
        )
        con.execute("DELETE FROM gastos_reales WHERE cotizacion = ?", (codigo,))
        con.executemany(
            "INSERT INTO gastos_reales (cotizacion, rubro, valor) VALUES (?, ?, ?)",
            [(codigo, r, str(v)) for r, v in ej.gastos.items()],
        )
        db.tocar(con, codigo)
    return servicio.serializar_control(con, codigo)


class UsoHerramienta(BaseModel):
    metros_usados: Annotated[Decimal, Field(ge=0)]
    bajas: Annotated[int, Field(ge=0, le=1000)] = 0


def _linea_desgaste(con: sqlite3.Connection, codigo: str, item: str) -> None:
    servicio.fila_cotizacion(con, codigo)
    if con.execute("SELECT 1 FROM lineas_cotizacion WHERE cotizacion = ? AND item = ? AND regla = 'desgaste'",
                   (codigo, item)).fetchone() is None:
        raise HTTPException(404, "Ese ítem no es una herramienta con vida útil en esta cotización.")


@app.put("/api/cotizaciones/{codigo}/desgaste/{item}")
def registrar_desgaste(codigo: str, item: str, uso: UsoHerramienta, con: Con):
    """Registra cuánto se usó una herramienta con vida útil; su costo se suma al gasto real del rubro."""
    _linea_desgaste(con, codigo, item)
    with db.transaccion(con):
        con.execute(
            """INSERT INTO desgaste_real (cotizacion, item, metros_usados, bajas) VALUES (?, ?, ?, ?)
               ON CONFLICT(cotizacion, item) DO UPDATE SET metros_usados = excluded.metros_usados, bajas = excluded.bajas""",
            (codigo, item, str(uso.metros_usados), uso.bajas),
        )
        db.tocar(con, codigo)
    return servicio.serializar_control(con, codigo)


@app.delete("/api/cotizaciones/{codigo}/desgaste/{item}")
def quitar_desgaste(codigo: str, item: str, con: Con):
    _linea_desgaste(con, codigo, item)
    with db.transaccion(con):
        con.execute("DELETE FROM desgaste_real WHERE cotizacion = ? AND item = ?", (codigo, item))
        db.tocar(con, codigo)
    return servicio.serializar_control(con, codigo)


# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------


@app.post("/api/restaurar")
def restaurar(con: Con):
    """Vuelve a los datos originales del caso (útil antes de una demostración)."""
    db.cargar_semilla(con)
    return {"ok": True}


@app.get("/api/salud")
def salud():
    return {"estado": "ok"}


# Sirve el frontend compilado (frontend/dist) si existe: una sola URL para todo.
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{ruta:path}", include_in_schema=False)
    def spa(ruta: str):
        if ruta.startswith("api/"):
            raise HTTPException(404, "Ruta de la API inexistente.")
        archivo = DIST / ruta
        if ruta and archivo.is_file() and DIST in archivo.resolve().parents:
            return FileResponse(archivo)
        # index.html nunca se guarda en caché: así cada compilación nueva se ve al recargar.
        # (Los archivos de /assets llevan un hash en el nombre y pueden cachearse sin riesgo.)
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache, no-store, must-revalidate"})
