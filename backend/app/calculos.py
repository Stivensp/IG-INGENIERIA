"""Motor de cálculo: cotización (Nivel 1) y control presupuesto vs. real (Nivel 2).

Funciones puras: no leen la base de datos ni contienen valores del negocio.
Todo precio, porcentaje, umbral o consumo llega como argumento, por eso se
pueden probar y explicar de forma aislada.

Se usa Decimal en todo el cálculo para no "perder pesos" por errores de coma
flotante; el redondeo a pesos se hace solo al presentar.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal
from enum import Enum

CIEN = Decimal(100)
CERO = Decimal(0)


# ---------------------------------------------------------------------------
# Entradas
# ---------------------------------------------------------------------------


class Regla(str, Enum):
    """Cómo se obtiene la cantidad efectiva de una línea de la cotización."""

    FIJA = "fija"  # cantidad = factor
    POR_DIA = "por_dia"  # cantidad = factor (personas/equipos) × días
    POR_METRO = "por_metro"  # cantidad = factor × metros perforados
    DESGASTE = "desgaste"  # cantidad = metros ÷ vida útil (fracción de herramienta)
    COMBUSTIBLE = "combustible"  # cantidad = metros × galones/m del diámetro


@dataclass(frozen=True)
class ItemPrecio:
    codigo: str
    nombre: str
    rubro: str
    unidad: str
    precio_unitario: Decimal
    vida_util_m: Decimal | None = None


@dataclass(frozen=True)
class Linea:
    item: ItemPrecio
    regla: Regla
    factor: Decimal
    nota: str = ""


@dataclass(frozen=True)
class Actividad:
    metros: Decimal
    diametro_pulg: Decimal
    dias: Decimal


@dataclass(frozen=True)
class PorcentajesAIU:
    administracion: Decimal
    imprevistos: Decimal
    utilidad: Decimal
    iva: Decimal


@dataclass(frozen=True)
class Umbrales:
    verde: Decimal  # desviación <= verde  -> verde
    amarillo: Decimal  # verde < desviación <= amarillo -> amarillo; mayor -> rojo


class ErrorCalculo(ValueError):
    """Datos incompletos o inválidos para calcular."""


# ---------------------------------------------------------------------------
# Nivel 1 — Cotización
# ---------------------------------------------------------------------------


@dataclass
class LineaCalculada:
    codigo: str
    nombre: str
    rubro: str
    unidad: str
    regla: Regla
    factor: Decimal
    cantidad: Decimal
    precio_unitario: Decimal
    subtotal: Decimal
    detalle: str
    nota: str


@dataclass
class Cotizacion:
    lineas: list[LineaCalculada]
    subtotales_rubro: dict[str, Decimal]
    costos_directos: Decimal
    administracion: Decimal
    imprevistos: Decimal
    utilidad: Decimal
    iva: Decimal
    total: Decimal
    porcentajes: PorcentajesAIU
    galones_por_metro: Decimal | None


def _fmt(n: Decimal) -> str:
    """Número legible para el detalle de cálculo (sin ceros sobrantes)."""
    s = f"{n.normalize():f}"
    return s.replace(".", ",")


def cantidad_linea(
    linea: Linea, actividad: Actividad, consumo: dict[Decimal, Decimal]
) -> tuple[Decimal, str]:
    """Cantidad efectiva de la línea y una explicación legible del cálculo."""
    f, m, d = linea.factor, actividad.metros, actividad.dias
    match linea.regla:
        case Regla.FIJA:
            return f, f"{_fmt(f)} {linea.item.unidad}"
        case Regla.POR_DIA:
            return f * d, f"{_fmt(f)} × {_fmt(d)} días"
        case Regla.POR_METRO:
            return f * m, f"{_fmt(f)} × {_fmt(m)} m"
        case Regla.DESGASTE:
            vida = linea.item.vida_util_m
            if not vida or vida <= 0:
                raise ErrorCalculo(f"'{linea.item.nombre}' necesita una vida útil en metros mayor que cero.")
            return f * m / vida, f"{_fmt(m)} m ÷ {_fmt(vida)} m de vida útil"
        case Regla.COMBUSTIBLE:
            gpm = consumo.get(actividad.diametro_pulg)
            if gpm is None:
                raise ErrorCalculo(
                    f'No hay consumo de combustible registrado para el diámetro {_fmt(actividad.diametro_pulg)}".'
                )
            return f * m * gpm, f"{_fmt(m)} m × {_fmt(gpm)} gal/m ({_fmt(actividad.diametro_pulg)}\")"
    raise ErrorCalculo(f"Regla desconocida: {linea.regla}")


def calcular_cotizacion(
    lineas: list[Linea],
    actividad: Actividad,
    porcentajes: PorcentajesAIU,
    consumo_combustible: dict[Decimal, Decimal],
    rubros: list[str],
) -> Cotizacion:
    """Valor total = CD + A + I + U + IVA, con IVA solo sobre la utilidad."""
    calculadas: list[LineaCalculada] = []
    subtotales = {r: CERO for r in rubros}

    for linea in lineas:
        cantidad, detalle = cantidad_linea(linea, actividad, consumo_combustible)
        subtotal = cantidad * linea.item.precio_unitario
        subtotales[linea.item.rubro] = subtotales.get(linea.item.rubro, CERO) + subtotal
        calculadas.append(
            LineaCalculada(
                codigo=linea.item.codigo,
                nombre=linea.item.nombre,
                rubro=linea.item.rubro,
                unidad=linea.item.unidad,
                regla=linea.regla,
                factor=linea.factor,
                cantidad=cantidad,
                precio_unitario=linea.item.precio_unitario,
                subtotal=subtotal,
                detalle=detalle,
                nota=linea.nota,
            )
        )

    cd = sum(subtotales.values(), CERO)
    a = cd * porcentajes.administracion / CIEN
    i = cd * porcentajes.imprevistos / CIEN
    u = cd * porcentajes.utilidad / CIEN
    iva = u * porcentajes.iva / CIEN

    return Cotizacion(
        lineas=calculadas,
        subtotales_rubro=subtotales,
        costos_directos=cd,
        administracion=a,
        imprevistos=i,
        utilidad=u,
        iva=iva,
        total=cd + a + i + u + iva,
        porcentajes=porcentajes,
        galones_por_metro=consumo_combustible.get(actividad.diametro_pulg),
    )


# ---------------------------------------------------------------------------
# Nivel 2 — Control presupuesto vs. real
# ---------------------------------------------------------------------------


class Semaforo(str, Enum):
    VERDE = "verde"
    AMARILLO = "amarillo"
    ROJO = "rojo"


def semaforo(desviacion_pct: Decimal, umbrales: Umbrales) -> Semaforo:
    """Verde si desviación <= 0 %, amarillo hasta 10 %, rojo si supera 10 %."""
    if desviacion_pct <= umbrales.verde:
        return Semaforo.VERDE
    if desviacion_pct <= umbrales.amarillo:
        return Semaforo.AMARILLO
    return Semaforo.ROJO


def desgaste_real(precio: Decimal, factor: Decimal, vida_util_m: Decimal, metros_usados: Decimal, bajas: int) -> Decimal:
    """Costo real del desgaste de una herramienta con vida útil (p. ej. la broca).

    Se cobra la fracción de vida que se consumió (factor × metros usados ÷ vida útil).
    Si se dieron de baja herramientas (se dañaron o se perdieron), cada una se cobra
    completa: el costo nunca es menor que bajas × precio.
    """
    if vida_util_m <= 0:
        raise ErrorCalculo("La vida útil debe ser mayor que cero.")
    if metros_usados < 0 or bajas < 0:
        raise ErrorCalculo("Los metros usados y las bajas no pueden ser negativos.")
    cantidad = max(factor * metros_usados / vida_util_m, Decimal(bajas))
    return cantidad * precio


def desviacion_pct(presupuestado: Decimal, real: Decimal) -> Decimal:
    if presupuestado == 0:
        return CERO if real == 0 else CIEN
    return (real - presupuestado) / presupuestado * CIEN


@dataclass
class ComparacionRubro:
    rubro: str
    presupuestado: Decimal
    real: Decimal
    diferencia: Decimal
    desviacion_pct: Decimal
    semaforo: Semaforo


@dataclass
class Rendimiento:
    planeado: Decimal  # m/día
    real: Decimal  # m/día
    diferencia: Decimal  # m/día
    desviacion_pct: Decimal
    semaforo: Semaforo  # lógica inversa: menos metros por día es peor


@dataclass
class Control:
    rubros: list[ComparacionRubro]
    presupuestado_total: Decimal
    real_total: Decimal
    sobrecosto: Decimal  # real - presupuestado (negativo = ahorro)
    sobrecosto_pct: Decimal
    semaforo_total: Semaforo
    imprevistos: Decimal
    imprevistos_usados: Decimal
    imprevistos_sobrantes: Decimal
    exceso_sobre_imprevistos: Decimal
    utilidad_presupuestada: Decimal
    utilidad_real: Decimal
    utilidad_perdida: Decimal
    utilidad_perdida_pct: Decimal
    rendimiento: Rendimiento
    conteo_semaforos: dict[str, int] = field(default_factory=dict)


def calcular_control(
    cotizacion: Cotizacion,
    gastos_reales: dict[str, Decimal],
    actividad: Actividad,
    metros_reales: Decimal,
    dias_reales: Decimal,
    umbrales: Umbrales,
) -> Control:
    """Compara rubro por rubro y aplica la regla de imprevistos → utilidad.

    El sobrecosto se cubre primero con los imprevistos; solo lo que los exceda
    se descuenta de la utilidad. El sobrecosto es neto (los ahorros de un
    rubro compensan los excesos de otro).
    """
    comparaciones: list[ComparacionRubro] = []
    for rubro, presup in cotizacion.subtotales_rubro.items():
        real = gastos_reales.get(rubro, CERO)
        dev = desviacion_pct(presup, real)
        comparaciones.append(
            ComparacionRubro(rubro, presup, real, real - presup, dev, semaforo(dev, umbrales))
        )

    presup_total = cotizacion.costos_directos
    real_total = sum((c.real for c in comparaciones), CERO)
    sobrecosto = real_total - presup_total
    sobrecosto_pct = desviacion_pct(presup_total, real_total)

    excedente = max(sobrecosto, CERO)
    imprevistos_usados = min(excedente, cotizacion.imprevistos)
    exceso = max(excedente - cotizacion.imprevistos, CERO)
    utilidad_real = cotizacion.utilidad - exceso
    perdida_pct = exceso / cotizacion.utilidad * CIEN if cotizacion.utilidad else CERO

    if actividad.dias <= 0 or dias_reales <= 0:
        raise ErrorCalculo("Los días planeados y reales deben ser mayores que cero.")
    rend_plan = actividad.metros / actividad.dias
    rend_real = metros_reales / dias_reales
    rend_dev = desviacion_pct(rend_plan, rend_real)

    conteo = {s.value: 0 for s in Semaforo}
    for c in comparaciones:
        conteo[c.semaforo.value] += 1

    return Control(
        rubros=comparaciones,
        presupuestado_total=presup_total,
        real_total=real_total,
        sobrecosto=sobrecosto,
        sobrecosto_pct=sobrecosto_pct,
        semaforo_total=semaforo(sobrecosto_pct, umbrales),
        imprevistos=cotizacion.imprevistos,
        imprevistos_usados=imprevistos_usados,
        imprevistos_sobrantes=cotizacion.imprevistos - imprevistos_usados,
        exceso_sobre_imprevistos=exceso,
        utilidad_presupuestada=cotizacion.utilidad,
        utilidad_real=utilidad_real,
        utilidad_perdida=exceso,
        utilidad_perdida_pct=perdida_pct,
        rendimiento=Rendimiento(
            planeado=rend_plan,
            real=rend_real,
            diferencia=rend_real - rend_plan,
            desviacion_pct=rend_dev,
            # Invertido: una caída del rendimiento es una desviación desfavorable.
            semaforo=semaforo(-rend_dev, umbrales),
        ),
        conteo_semaforos=conteo,
    )
