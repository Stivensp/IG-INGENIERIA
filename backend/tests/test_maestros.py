"""Rubros y tipos de proyecto: crear, editar, ordenar y borrar con protecciones."""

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


def test_crear_editar_y_borrar_rubro(cliente):
    r = cliente.post("/api/rubros", json={"nombre": "Señalización vial"})
    assert r.status_code == 201
    codigo = r.json()["codigo"]
    assert codigo == "senalizacion_vial"
    assert cliente.post("/api/rubros", json={"nombre": "señalización vial"}).status_code == 409  # nombre repetido

    assert cliente.patch(f"/api/rubros/{codigo}", json={"nombre": "Señalización"}).status_code == 200
    rubros = cliente.get("/api/rubros").json()
    nuevo = next(x for x in rubros if x["codigo"] == codigo)
    assert nuevo["nombre"] == "Señalización" and nuevo["items"] == 0 and nuevo["orden"] == len(rubros)

    # Un rubro vacío aparece en la cotización con subtotal cero
    cot = cliente.get("/api/cotizaciones/COT-001").json()
    assert any(x["codigo"] == codigo and x["subtotal"] == 0 for x in cot["rubros"])

    assert cliente.delete(f"/api/rubros/{codigo}").status_code == 200
    assert all(x["codigo"] != codigo for x in cliente.get("/api/rubros").json())


def test_no_se_borra_un_rubro_con_items(cliente):
    r = cliente.delete("/api/rubros/equipos")
    assert r.status_code == 409 and "ítem" in r.json()["detail"]


def test_reordenar_rubros(cliente):
    codigos = [x["codigo"] for x in cliente.get("/api/rubros").json()]
    invertido = list(reversed(codigos))
    assert cliente.put("/api/rubros/orden", json={"codigos": invertido}).status_code == 200
    assert [x["codigo"] for x in cliente.get("/api/rubros").json()] == invertido
    assert cliente.put("/api/rubros/orden", json={"codigos": invertido[1:]}).status_code == 422


def test_crear_editar_y_borrar_tipo(cliente):
    r = cliente.post("/api/tipos-proyecto", json={"nombre": "Interventoría", "pct_utilidad": 18})
    assert r.status_code == 201
    codigo = r.json()["codigo"]
    assert cliente.patch(f"/api/tipos-proyecto/{codigo}", json={"nombre": "Interventoría técnica", "pct_utilidad": 22}).status_code == 200
    t = next(x for x in cliente.get("/api/tipos-proyecto").json() if x["codigo"] == codigo)
    assert (t["nombre"], t["pct_utilidad"], t["cotizaciones"]) == ("Interventoría técnica", 22.0, 0)
    assert cliente.delete(f"/api/tipos-proyecto/{codigo}").status_code == 200


def test_no_se_borra_un_tipo_en_uso(cliente):
    tipo = cliente.get("/api/cotizaciones/COT-001").json()["actividad"]["tipo_proyecto"]
    r = cliente.delete(f"/api/tipos-proyecto/{tipo}")
    assert r.status_code == 409 and "cotización" in r.json()["detail"]


def test_editar_mover_y_borrar_item(cliente):
    assert cliente.post("/api/rubros", json={"nombre": "Señalización"}).status_code == 201
    nuevo = {"codigo": "cono_vial", "nombre": "Cono vial", "rubro": "diversos", "unidad": "unidad", "precio_unitario": 15000}
    assert cliente.post("/api/catalogo", json=nuevo).status_code == 201

    r = cliente.patch("/api/catalogo/cono_vial", json={"nombre": "Cono reflectivo", "unidad": "und", "rubro": "senalizacion"})
    assert r.status_code == 200
    item = next(i for i in cliente.get("/api/catalogo").json() if i["codigo"] == "cono_vial")
    assert (item["nombre"], item["unidad"], item["rubro"]) == ("Cono reflectivo", "und", "senalizacion")
    assert cliente.patch("/api/catalogo/cono_vial", json={"rubro": "no_existe"}).status_code == 404

    # Con ítems, el rubro no se borra; sin ellos, sí
    assert cliente.delete("/api/rubros/senalizacion").status_code == 409
    assert cliente.delete("/api/catalogo/cono_vial").status_code == 200
    assert cliente.delete("/api/rubros/senalizacion").status_code == 200


def test_no_se_borra_un_item_en_uso(cliente):
    usado = cliente.get("/api/cotizaciones/COT-001").json()["lineas"][0]["codigo"]
    r = cliente.delete(f"/api/catalogo/{usado}")
    assert r.status_code == 409 and "cotización" in r.json()["detail"]
