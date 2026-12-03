"""Desgaste real de herramientas con vida útil (la broca): se suma solo al gasto del rubro."""

from __future__ import annotations

from decimal import Decimal as D

import pytest
from fastapi.testclient import TestClient

from app import calculos as calc
from app import db, main


@pytest.fixture()
def cliente(tmp_path):
    con = db.conectar(tmp_path / "prueba.db")
    db.inicializar(con)
    main.app.dependency_overrides[main.get_con] = lambda: con
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()
    con.close()


def test_formula_de_desgaste():
    # 120 m de una broca de 1.000 m que vale 2,4 M -> 12 % de la broca
    assert calc.desgaste_real(D(2_400_000), D(1), D(1000), D(120), 0) == D(288_000)
    # Si una broca se dañó, se cobra completa
    assert calc.desgaste_real(D(2_400_000), D(1), D(1000), D(120), 1) == D(2_400_000)
    # Si se usaron más metros que una broca entera, se cobran por fracción
    assert calc.desgaste_real(D(2_400_000), D(1), D(1000), D(1500), 1) == D(3_600_000)


def test_registrar_uso_suma_al_gasto_del_rubro(cliente):
    antes = cliente.get("/api/cotizaciones/COT-001/control").json()
    herramienta = next(d for d in antes["desgaste"])
    assert herramienta["registrado"] is False and herramienta["real"] is None
    rubro = herramienta["rubro"]
    real_antes = next(r["real"] for r in antes["control"]["rubros"] if r["codigo"] == rubro)

    r = cliente.put(f"/api/cotizaciones/COT-001/desgaste/{herramienta['item']}", json={"metros_usados": 120, "bajas": 1})
    assert r.status_code == 200, r.text
    d = next(x for x in r.json()["desgaste"] if x["item"] == herramienta["item"])
    assert d["registrado"] and d["real"] == herramienta["precio_unitario"]  # una baja: broca completa
    real_despues = next(x["real"] for x in r.json()["control"]["rubros"] if x["codigo"] == rubro)
    assert real_despues == pytest.approx(real_antes + d["real"])

    # Quitar el registro devuelve el gasto a lo escrito a mano
    r = cliente.delete(f"/api/cotizaciones/COT-001/desgaste/{herramienta['item']}")
    assert next(x["real"] for x in r.json()["control"]["rubros"] if x["codigo"] == rubro) == pytest.approx(real_antes)


def test_solo_herramientas_con_vida_util(cliente):
    cot = cliente.get("/api/cotizaciones/COT-001").json()
    otra = next(l["codigo"] for l in cot["lineas"] if l["regla"] != "desgaste")
    assert cliente.put(f"/api/cotizaciones/COT-001/desgaste/{otra}", json={"metros_usados": 10}).status_code == 404
