"""Pruebas del sistema de proyectos: agrupación, consolidado, creación y migración."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app import db, main


@pytest.fixture()
def cliente(tmp_path):
    con = db.conectar(tmp_path / "prueba.db")
    db.inicializar(con)
    main.app.dependency_overrides[main.get_con] = lambda: con
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()
    con.close()


def test_semilla_trae_dos_proyectos(cliente):
    lista = cliente.get("/api/proyectos").json()
    assert [p["codigo"] for p in lista] == ["PRY-001", "PRY-002"]
    assert lista[0]["actividades"] == [{"codigo": "COT-001", "nombre": lista[0]["actividades"][0]["nombre"]}]


def test_proyecto_del_caso_consolida_igual_que_su_cotizacion(cliente):
    p = cliente.get("/api/proyectos/PRY-001").json()
    assert p["total"] == 26_219_276.80
    assert p["costos_directos"] == 20_281_000
    assert p["ejecucion"]["real"] == 21_412_000
    assert p["ejecucion"]["sobrecosto"] == 1_131_000
    assert p["ejecucion"]["sobrecosto_pct"] == 5.58
    assert p["ejecucion"]["utilidad_real"] == 2_316_770
    assert sum(r["presupuestado"] for r in p["rubros"]) == 20_281_000


def test_proyecto_sin_ejecucion(cliente):
    p = cliente.get("/api/proyectos/PRY-002").json()
    assert p["ejecucion"] is None
    assert p["n_ejecutadas"] == 0
    assert p["total"] > 0


def test_filtro_de_cotizaciones_por_proyecto(cliente):
    cots = cliente.get("/api/cotizaciones", params={"proyecto": "PRY-002"}).json()
    assert [c["codigo"] for c in cots] == ["COT-002"]
    assert cliente.get("/api/cotizaciones/COT-001").json()["proyecto"] == "PRY-001"


def test_crear_proyecto_y_actividad_suman_al_consolidado(cliente):
    r = cliente.post("/api/proyectos", json={
        "nombre": "Pantalla anclada", "cliente": "Ficticio", "color": "amarillo",
        "actividad": {"nombre": "Fase 1", "metros": 120, "diametro_pulg": 4, "dias": 6,
                      "tipo_proyecto": "construccion_materiales", "plantilla": "COT-001"},
    })
    assert r.status_code == 201
    codigo = r.json()["codigo"]
    assert codigo == "PRY-003"
    # La fase 1 es idéntica a COT-001: mismo total.
    assert cliente.get(f"/api/proyectos/{codigo}").json()["total"] == 26_219_276.80

    r = cliente.post(f"/api/proyectos/{codigo}/actividades", json={
        "nombre": "Fase 2", "metros": 120, "diametro_pulg": 4, "dias": 6,
        "tipo_proyecto": "construccion_materiales", "plantilla": "COT-001"})
    assert r.status_code == 201
    p = cliente.get(f"/api/proyectos/{codigo}").json()
    assert p["n_actividades"] == 2
    assert p["total"] == 2 * 26_219_276.80


def test_duplicar_conserva_el_proyecto(cliente):
    nuevo = cliente.post("/api/cotizaciones/COT-002/duplicar").json()["codigo"]
    assert cliente.get(f"/api/cotizaciones/{nuevo}").json()["proyecto"] == "PRY-002"


def test_editar_y_borrar_proyecto(cliente):
    p = cliente.patch("/api/proyectos/PRY-002", json={"estado": "terminado", "nombre": "Muro B"}).json()
    assert (p["estado"], p["nombre"]) == ("terminado", "Muro B")
    assert cliente.patch("/api/proyectos/PRY-002", json={"estado": "otro"}).status_code == 422

    assert cliente.delete("/api/proyectos/PRY-002").status_code == 200
    assert cliente.get("/api/cotizaciones/COT-002").status_code == 404


def test_la_cartera_puede_quedar_vacia_y_volver_a_empezar(cliente):
    """Se puede borrar el último proyecto; el siguiente arranca desde la plantilla del caso."""
    for p in cliente.get("/api/proyectos").json():
        assert cliente.delete(f"/api/proyectos/{p['codigo']}").status_code == 200
    assert cliente.get("/api/proyectos").json() == []
    assert cliente.get("/api/cotizaciones").json() == []

    r = cliente.post("/api/proyectos", json={
        "nombre": "Obra nueva",
        "actividad": {"nombre": "Anclajes", "metros": 60, "diametro_pulg": 4, "dias": 3, "tipo_proyecto": "construccion_mano_obra"},
    })
    assert r.status_code == 201, r.text
    cot = cliente.get(f"/api/cotizaciones/{r.json()['actividad']}").json()
    assert cot["proyecto"] == r.json()["codigo"]
    assert len(cot["lineas"]) > 0 and cot["total"] > 0


def test_cada_proyecto_conserva_una_actividad(cliente):
    assert cliente.delete("/api/cotizaciones/COT-002").status_code == 409


def test_migracion_de_base_sin_proyectos(tmp_path):
    """Una base creada antes de los proyectos se actualiza sin perder datos."""
    con = db.conectar(tmp_path / "antigua.db")
    db.inicializar(con)
    # Simula el esquema antiguo: sin tabla de proyectos ni columna `proyecto`.
    con.execute("PRAGMA foreign_keys = OFF")
    con.executescript("""
        CREATE TABLE cot_vieja (
            codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL, cliente TEXT NOT NULL DEFAULT '',
            descripcion TEXT NOT NULL DEFAULT '', metros TEXT NOT NULL, diametro_pulg TEXT NOT NULL,
            dias TEXT NOT NULL, tipo_proyecto TEXT NOT NULL REFERENCES tipos_proyecto(codigo),
            creada_en TEXT NOT NULL DEFAULT (datetime('now')));
        INSERT INTO cot_vieja SELECT codigo, nombre, cliente, descripcion, metros, diametro_pulg,
                                     dias, tipo_proyecto, creada_en FROM cotizaciones;
        DROP TABLE cotizaciones;
        ALTER TABLE cot_vieja RENAME TO cotizaciones;
        DROP TABLE proyectos;
    """)
    con.execute("PRAGMA foreign_keys = ON")
    con.close()

    con = db.conectar(tmp_path / "antigua.db")
    db.inicializar(con)
    filas = {r["codigo"]: r["proyecto"] for r in con.execute("SELECT codigo, proyecto FROM cotizaciones")}
    assert set(filas.values()) == {"PRY-001"}
    assert con.execute("SELECT COUNT(*) FROM proyectos").fetchone()[0] == 1
    con.close()


def test_listado_trae_ejecucion_y_ultima_edicion(cliente):
    cots = {c["codigo"]: c for c in cliente.get("/api/cotizaciones").json()}
    assert cots["COT-001"]["ejecutada"] is True
    assert cots["COT-001"]["semaforo"] == "amarillo"
    assert cots["COT-001"]["sobrecosto_pct"] == 5.58
    assert cots["COT-002"]["ejecutada"] is False
    assert cots["COT-001"]["actualizada_en"]


def test_editar_actualiza_la_fecha(cliente):
    con = main.app.dependency_overrides[main.get_con]()
    con.execute("UPDATE cotizaciones SET actualizada_en = '2020-01-01 00:00:00'")
    cliente.patch("/api/cotizaciones/COT-002", json={"dias": 5})
    cots = {c["codigo"]: c for c in cliente.get("/api/cotizaciones").json()}
    assert cots["COT-002"]["actualizada_en"] > "2020-01-01 00:00:00"
    assert cots["COT-001"]["actualizada_en"] == "2020-01-01 00:00:00"
