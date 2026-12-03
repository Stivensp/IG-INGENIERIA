"""Persistencia en SQLite.

Las cotizaciones guardan REFERENCIAS al catálogo (no copias de precios): al
cambiar un precio en el catálogo, todas las cotizaciones se recalculan.
Los valores numéricos se guardan como TEXT y se leen como Decimal.
"""

from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

RUTA_SEMILLA = Path(__file__).with_name("datos_semilla.json")
RUTA_DB = Path(os.environ.get("ETHOS_DB", Path(__file__).resolve().parent.parent / "ethos.db"))

ESQUEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS rubros (
    codigo TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    orden  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS items_catalogo (
    codigo          TEXT PRIMARY KEY,
    nombre          TEXT NOT NULL,
    rubro           TEXT NOT NULL REFERENCES rubros(codigo),
    unidad          TEXT NOT NULL,
    precio_unitario TEXT NOT NULL,
    vida_util_m     TEXT,
    actualizado_en  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS parametros (
    clave       TEXT PRIMARY KEY,
    valor       TEXT NOT NULL,
    nombre      TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS tipos_proyecto (
    codigo       TEXT PRIMARY KEY,
    nombre       TEXT NOT NULL,
    pct_utilidad TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS consumo_combustible (
    diametro_pulg     TEXT PRIMARY KEY,
    galones_por_metro TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS proyectos (
    codigo      TEXT PRIMARY KEY,
    nombre      TEXT NOT NULL,
    cliente     TEXT NOT NULL DEFAULT '',
    ubicacion   TEXT NOT NULL DEFAULT '',
    descripcion TEXT NOT NULL DEFAULT '',
    estado      TEXT NOT NULL DEFAULT 'cotizacion' CHECK (estado IN ('cotizacion','en_ejecucion','terminado')),
    color       TEXT NOT NULL DEFAULT 'lavanda' CHECK (color IN ('rosa','lavanda','amarillo','gris')),
    creado_en   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cotizaciones (
    codigo        TEXT PRIMARY KEY,
    proyecto      TEXT REFERENCES proyectos(codigo) ON DELETE CASCADE,
    nombre        TEXT NOT NULL,
    cliente       TEXT NOT NULL DEFAULT '',
    descripcion   TEXT NOT NULL DEFAULT '',
    metros        TEXT NOT NULL,
    diametro_pulg TEXT NOT NULL,
    dias          TEXT NOT NULL,
    tipo_proyecto TEXT NOT NULL REFERENCES tipos_proyecto(codigo),
    creada_en     TEXT NOT NULL DEFAULT (datetime('now')),
    actualizada_en TEXT
);

CREATE TABLE IF NOT EXISTS lineas_cotizacion (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    cotizacion TEXT NOT NULL REFERENCES cotizaciones(codigo) ON DELETE CASCADE,
    item       TEXT NOT NULL REFERENCES items_catalogo(codigo),
    regla      TEXT NOT NULL CHECK (regla IN ('fija','por_dia','por_metro','desgaste','combustible')),
    factor     TEXT NOT NULL,
    nota       TEXT NOT NULL DEFAULT '',
    orden      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ejecuciones (
    cotizacion    TEXT PRIMARY KEY REFERENCES cotizaciones(codigo) ON DELETE CASCADE,
    metros_reales TEXT NOT NULL,
    dias_reales   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS desgaste_real (
    cotizacion    TEXT NOT NULL REFERENCES cotizaciones(codigo) ON DELETE CASCADE,
    item          TEXT NOT NULL REFERENCES items_catalogo(codigo) ON DELETE CASCADE,
    metros_usados TEXT NOT NULL,
    bajas         INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (cotizacion, item)
);

CREATE TABLE IF NOT EXISTS gastos_reales (
    cotizacion TEXT NOT NULL REFERENCES cotizaciones(codigo) ON DELETE CASCADE,
    rubro      TEXT NOT NULL REFERENCES rubros(codigo),
    valor      TEXT NOT NULL,
    PRIMARY KEY (cotizacion, rubro)
);
"""

TABLAS = [
    "desgaste_real", "gastos_reales", "ejecuciones", "lineas_cotizacion", "cotizaciones", "proyectos",
    "consumo_combustible", "tipos_proyecto", "parametros", "items_catalogo", "rubros",
]


def conectar(ruta: Path | str | None = None) -> sqlite3.Connection:
    con = sqlite3.connect(str(ruta or RUTA_DB), check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


@contextmanager
def transaccion(con: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    try:
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise


def crear_esquema(con: sqlite3.Connection) -> None:
    con.executescript(ESQUEMA)


def cargar_semilla(con: sqlite3.Connection, ruta: Path = RUTA_SEMILLA) -> None:
    """Borra todo y carga los datos del caso desde el JSON semilla."""
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    with transaccion(con):
        for t in TABLAS:
            con.execute(f"DELETE FROM {t}")
        con.executemany(
            "INSERT INTO rubros (codigo, nombre, orden) VALUES (:codigo, :nombre, :orden)",
            datos["rubros"],
        )
        con.executemany(
            """INSERT INTO items_catalogo (codigo, nombre, rubro, unidad, precio_unitario, vida_util_m)
               VALUES (:codigo, :nombre, :rubro, :unidad, :precio_unitario, :vida_util_m)""",
            [{"vida_util_m": None, **i} for i in datos["catalogo"]],
        )
        con.executemany(
            "INSERT INTO parametros (clave, valor, nombre, descripcion) VALUES (:clave, :valor, :nombre, :descripcion)",
            datos["parametros"],
        )
        con.executemany(
            "INSERT INTO tipos_proyecto (codigo, nombre, pct_utilidad) VALUES (:codigo, :nombre, :pct_utilidad)",
            datos["tipos_proyecto"],
        )
        con.executemany(
            "INSERT INTO consumo_combustible (diametro_pulg, galones_por_metro) VALUES (:diametro_pulg, :galones_por_metro)",
            datos["consumo_combustible"],
        )
        con.executemany(
            """INSERT INTO proyectos (codigo, nombre, cliente, ubicacion, descripcion, estado, color)
               VALUES (:codigo, :nombre, :cliente, :ubicacion, :descripcion, :estado, :color)""",
            datos["proyectos"],
        )
        for c in datos["cotizaciones"]:
            con.execute(
                """INSERT INTO cotizaciones (codigo, proyecto, nombre, cliente, descripcion, metros, diametro_pulg, dias, tipo_proyecto)
                   VALUES (:codigo, :proyecto, :nombre, :cliente, :descripcion, :metros, :diametro_pulg, :dias, :tipo_proyecto)""",
                c,
            )
            con.executemany(
                """INSERT INTO lineas_cotizacion (cotizacion, item, regla, factor, nota, orden)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                [(c["codigo"], l["item"], l["regla"], l["factor"], l.get("nota", ""), n)
                 for n, l in enumerate(c["lineas"])],
            )
            ej = c.get("ejecucion")
            if ej:
                con.execute(
                    "INSERT INTO ejecuciones (cotizacion, metros_reales, dias_reales) VALUES (?, ?, ?)",
                    (c["codigo"], ej["metros_reales"], ej["dias_reales"]),
                )
                con.executemany(
                    "INSERT INTO gastos_reales (cotizacion, rubro, valor) VALUES (?, ?, ?)",
                    [(c["codigo"], r, v) for r, v in ej["gastos"].items()],
                )


def migrar(con: sqlite3.Connection) -> None:
    """Actualiza bases creadas antes de existir los proyectos, sin perder datos:
    agrega la columna `proyecto` y asigna las cotizaciones sueltas a un proyecto."""
    columnas = {r["name"] for r in con.execute("PRAGMA table_info(cotizaciones)")}
    if "proyecto" in columnas:
        return
    datos = json.loads(RUTA_SEMILLA.read_text(encoding="utf-8"))
    base = datos["proyectos"][0]
    with transaccion(con):
        con.execute("ALTER TABLE cotizaciones ADD COLUMN proyecto TEXT REFERENCES proyectos(codigo) ON DELETE CASCADE")
        con.execute(
            """INSERT OR IGNORE INTO proyectos (codigo, nombre, cliente, ubicacion, descripcion, estado, color)
               VALUES (:codigo, :nombre, :cliente, :ubicacion, :descripcion, :estado, :color)""",
            base,
        )
        con.execute("UPDATE cotizaciones SET proyecto = ? WHERE proyecto IS NULL", (base["codigo"],))


def migrar_actualizacion(con: sqlite3.Connection) -> None:
    """Agrega `actualizada_en` (última edición de cada cotización) a bases antiguas."""
    columnas = {r["name"] for r in con.execute("PRAGMA table_info(cotizaciones)")}
    if "actualizada_en" not in columnas:
        with transaccion(con):
            con.execute("ALTER TABLE cotizaciones ADD COLUMN actualizada_en TEXT")
            con.execute("UPDATE cotizaciones SET actualizada_en = creada_en")


def tocar(con: sqlite3.Connection, codigo: str) -> None:
    """Marca la cotización como editada ahora (dentro de la transacción en curso)."""
    con.execute("UPDATE cotizaciones SET actualizada_en = datetime('now') WHERE codigo = ?", (codigo,))


def inicializar(con: sqlite3.Connection) -> None:
    """Crea el esquema, migra bases antiguas y, si la base está vacía, carga la semilla."""
    if con.execute("SELECT 1 FROM sqlite_master WHERE name = 'cotizaciones'").fetchone():
        con.execute("""CREATE TABLE IF NOT EXISTS proyectos (
            codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL, cliente TEXT NOT NULL DEFAULT '',
            ubicacion TEXT NOT NULL DEFAULT '', descripcion TEXT NOT NULL DEFAULT '',
            estado TEXT NOT NULL DEFAULT 'cotizacion' CHECK (estado IN ('cotizacion','en_ejecucion','terminado')),
            color TEXT NOT NULL DEFAULT 'lavanda' CHECK (color IN ('rosa','lavanda','amarillo','gris')),
            creado_en TEXT NOT NULL DEFAULT (datetime('now')))""")
        migrar(con)
    crear_esquema(con)
    migrar_actualizacion(con)
    if con.execute("SELECT COUNT(*) FROM rubros").fetchone()[0] == 0:
        cargar_semilla(con)
