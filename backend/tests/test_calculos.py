"""Pruebas con los valores esperados del caso (ver documentacion/analisis_reto_tecnico_cotizador.md)."""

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


def cot(c):
    return c.get("/api/cotizaciones/COT-001").json()


def ctrl(c):
    return c.get("/api/cotizaciones/COT-001/control").json()["control"]


# ----------------------------------------------------------------- Nivel 1


def test_subtotales_por_rubro(cliente):
    rubros = {r["codigo"]: r["subtotal"] for r in cot(cliente)["rubros"]}
    assert rubros == {
        "equipos": 5_088_000,
        "materiales": 7_500_000,
        "mano_obra": 4_290_000,
        "transporte": 1_600_000,
        "combustible": 891_000,
        "alimentacion": 840_000,
        "diversos": 72_000,
    }


def test_broca_cobra_solo_desgaste(cliente):
    broca = next(l for l in cot(cliente)["lineas"] if l["codigo"] == "broca_4")
    assert broca["cantidad"] == 0.12
    assert broca["subtotal"] == 288_000


def test_aiu_iva_y_total(cliente):
    c = cot(cliente)
    assert c["costos_directos"] == 20_281_000
    assert c["administracion"] == 2_028_100
    assert c["imprevistos"] == 1_014_050
    assert c["utilidad"] == 2_433_720
    assert c["iva"] == 462_406.80
    assert c["total"] == 26_219_276.80


@pytest.mark.parametrize(
    ("diametro", "combustible", "total"),
    [(3, 594_000, 25_835_315.20), (4, 891_000, 26_219_276.80), (6, 1_386_000, 26_859_212.80)],
)
def test_cambio_de_diametro_recalcula(cliente, diametro, combustible, total):
    c = cliente.patch("/api/cotizaciones/COT-001", json={"diametro_pulg": diametro}).json()
    assert next(r for r in c["rubros"] if r["codigo"] == "combustible")["subtotal"] == combustible
    assert c["total"] == total


@pytest.mark.parametrize(
    ("tipo", "total"),
    [("consultoria", 28_150_028.00), ("construccion_mano_obra", 30_563_467.00)],
)
def test_cambio_tipo_proyecto(cliente, tipo, total):
    c = cliente.patch("/api/cotizaciones/COT-001", json={"tipo_proyecto": tipo}).json()
    assert c["total"] == total


def test_cambio_precio_en_catalogo_se_propaga(cliente):
    cliente.put("/api/catalogo/acpm", json={"precio_unitario": 18000})
    c = cot(cliente)
    assert c["costos_directos"] == 20_362_000
    assert c["total"] == 26_323_993.60


def test_nuevo_diametro_sin_tocar_codigo(cliente):
    assert cliente.patch("/api/cotizaciones/COT-001", json={"diametro_pulg": 5}).status_code == 422
    cliente.put("/api/combustible", json={"diametro_pulg": 5, "galones_por_metro": 0.55})
    c = cliente.patch("/api/cotizaciones/COT-001", json={"diametro_pulg": 5}).json()
    assert next(r for r in c["rubros"] if r["codigo"] == "combustible")["subtotal"] == 120 * 0.55 * 16_500


def test_parametros_editables(cliente):
    cliente.put("/api/parametros/pct_administracion", json={"valor": 12})
    assert cot(cliente)["administracion"] == 20_281_000 * 0.12


# ----------------------------------------------------------------- Nivel 2


def test_semaforo_por_rubro(cliente):
    r = {x["codigo"]: (x["diferencia"], x["desviacion_pct"], x["semaforo"]) for x in ctrl(cliente)["rubros"]}
    assert r == {
        "equipos": (412_000, 8.10, "amarillo"),
        "materiales": (-150_000, -2.00, "verde"),
        "mano_obra": (560_000, 13.05, "rojo"),
        "transporte": (0, 0.00, "verde"),
        "combustible": (169_000, 18.97, "rojo"),
        "alimentacion": (140_000, 16.67, "rojo"),
        "diversos": (0, 0.00, "verde"),
    }


def test_sobrecosto_y_utilidad_real(cliente):
    c = ctrl(cliente)
    assert c["real_total"] == 21_412_000
    assert c["sobrecosto"] == 1_131_000
    assert c["sobrecosto_pct"] == 5.58
    assert c["imprevistos_usados"] == 1_014_050
    assert c["exceso_sobre_imprevistos"] == 116_950
    assert c["utilidad_real"] == 2_316_770
    assert c["utilidad_perdida_pct"] == 4.81


def test_rendimiento(cliente):
    r = ctrl(cliente)["rendimiento"]
    assert (r["planeado"], r["real"], r["desviacion_pct"], r["semaforo"]) == (20.00, 17.14, -14.29, "rojo")


def test_imprevistos_suficientes_no_tocan_utilidad(cliente):
    cliente.put("/api/parametros/pct_imprevistos", json={"valor": 7})
    c = ctrl(cliente)
    assert c["utilidad_real"] == c["utilidad_presupuestada"]
    assert c["exceso_sobre_imprevistos"] == 0


def test_limites_del_semaforo():
    from decimal import Decimal as D

    from app.calculos import Semaforo, Umbrales, semaforo

    u = Umbrales(D(0), D(10))
    assert semaforo(D(0), u) is Semaforo.VERDE
    assert semaforo(D("0.01"), u) is Semaforo.AMARILLO
    assert semaforo(D(10), u) is Semaforo.AMARILLO
    assert semaforo(D("10.01"), u) is Semaforo.ROJO


def test_restaurar(cliente):
    cliente.put("/api/catalogo/acpm", json={"precio_unitario": 99999})
    cliente.post("/api/restaurar")
    assert cot(cliente)["total"] == 26_219_276.80


def test_validaciones(cliente):
    assert cliente.put("/api/catalogo/acpm", json={"precio_unitario": -1}).status_code == 422
    assert cliente.put("/api/parametros/pct_iva", json={"valor": 150}).status_code == 422
    assert cliente.get("/api/cotizaciones/NO-EXISTE").status_code == 404
