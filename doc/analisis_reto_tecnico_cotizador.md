# Análisis integral — Reto técnico Ethos IA: Cotizador y control de obra

> **Documento fuente:** `Reto_tecnico_Ethos_IA_Cotizador.docx`
> **Fecha de análisis:** miércoles 2 de diciembre de 2026
> **Entrega del reto:** viernes 4 de diciembre de 2026 (ver nota sobre la hora en §1.3)

---

## Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Extracción estructurada del documento](#2-extracción-estructurada-del-documento)
3. [Contexto: cómo trabaja una empresa de ingeniería geotécnica y construcción en Colombia](#3-contexto-cómo-trabaja-una-empresa-de-ingeniería-geotécnica-y-construcción-en-colombia)
4. [Análisis del modelo de cálculo (AIU, reglas especiales)](#4-análisis-del-modelo-de-cálculo)
5. [Solución numérica — Nivel 1: el cotizador](#5-solución-numérica--nivel-1-el-cotizador)
6. [Solución numérica — Nivel 2: presupuesto vs. real](#6-solución-numérica--nivel-2-presupuesto-vs-real)
7. [Lectura de ingeniero: qué dicen los números de la obra](#7-lectura-de-ingeniero-qué-dicen-los-números-de-la-obra)
8. [Ambigüedades, inconsistencias y decisiones a tomar](#8-ambigüedades-inconsistencias-y-decisiones-a-tomar)
9. [Criterios de evaluación y cómo maximizar el puntaje](#9-criterios-de-evaluación-y-cómo-maximizar-el-puntaje)
10. [Propuesta de diseño de la solución](#10-propuesta-de-diseño-de-la-solución)
11. [Preparación para el cambio en vivo](#11-preparación-para-el-cambio-en-vivo)
12. [Glosario](#12-glosario)

---

## 1. Resumen ejecutivo

### 1.1 Qué piden

Construir un **sistema sencillo (no Excel ni hojas de cálculo)** que:

1. **Nivel 1 – Cotizador:** calcule el valor de una cotización de obra a partir de un catálogo único de precios, unas cantidades y unos porcentajes AIU editables.
2. **Nivel 2 – Control de obra:** compare lo presupuestado contra lo realmente gastado, rubro por rubro, con semáforo, pérdida de utilidad y rendimiento (m/día).

### 1.2 Resultados clave (la "clave" que debería cuadrar)

| Indicador | Valor |
|---|---|
| Costos directos (CD) | **$20.281.000** |
| Valor total de la cotización (4", construcción con materiales) | **$26.219.276,80** (≈ $26.219.277) |
| Gasto real total | **$21.412.000** |
| Sobrecosto neto vs. CD | **$1.131.000 (5,58 %)** |
| Imprevistos disponibles | $1.014.050 |
| Utilidad presupuestada → utilidad real | $2.433.720 → **$2.316.770** |
| Utilidad perdida | **$116.950 (4,81 % de la utilidad)** |
| Rendimiento planeado → real | 20,00 m/día → **17,14 m/día (−14,29 %)** |

### 1.3 Datos administrativos del reto

| Aspecto | Detalle |
|---|---|
| Empresa evaluadora | Ethos IA Consultores S.A.S. (proceso de selección) |
| Cliente del caso | Empresa colombiana de ingeniería **geotécnica y construcción** (anónima) |
| Fecha límite | Viernes 4 de diciembre de 2026 — **el documento dice 12:00 pm en el encabezado y 6:00 pm en la sección 6**. Entregar antes de las 12:00 pm para no correr riesgos. |
| Tecnología | Libre, **excepto Excel u hojas de cálculo**. Se permite IA, pero hay que poder explicar y modificar lo entregado. |
| Entrega | Repositorio en **GitLab** + enlace enviado por correo (clapijuan@gmail.com) |
| Sustentación | Sesión con Crhistian Vásquez (Ethos IA), con **cambio en vivo** (otro diámetro, otro precio, etc.) |

---

## 2. Extracción estructurada del documento

### 2.1 El problema de negocio

La empresa hace hoy todas sus cotizaciones y su control financiero en **Excel, con una hoja por actividad**. Esto genera tres dolores:

| # | Dolor | Causa raíz | Qué debe resolver el sistema |
|---|---|---|---|
| 1 | **Precios desactualizados** | El precio de un insumo está copiado en muchas hojas; cada cambio se corrige a mano. | **Catálogo único de precios** (una sola fuente de verdad) referenciado por todas las cotizaciones. |
| 2 | **Consolidación manual** | Se suma hoja por hoja; se "pierden" $100.000–$200.000. | **Cálculo automático** y consolidado; cero sumas manuales; redondeo controlado. |
| 3 | **Control tardío** | Dependen de que contabilidad entregue los números. | **Registro de gasto real por rubro** y comparación inmediata con semáforo. |

Frase clave del documento: *"No buscamos un software terminado. Queremos ver cómo entiendes un problema de negocio, cómo lo conviertes en una herramienta digital y cómo explicas lo que hiciste."*

### 2.2 Fórmula de la cotización

```
CD    = Equipos + Materiales + Mano de obra + Transporte + Combustible
        + Alimentación e hidratación + Diversos
A     = %A × CD
I     = %I × CD
U     = %U(tipo de proyecto) × CD
IVA   = 19 % × U
TOTAL = CD + A + I + U + IVA
```

### 2.3 Reglas especiales

| Regla | Fórmula |
|---|---|
| **Desgaste de herramienta (broca)** | `(precio broca / vida útil en m) × metros a perforar` |
| **Combustible del compresor** | `metros perforados × galones/m (según diámetro) × precio galón ACPM` |

### 2.4 Parámetros (deben ser editables)

| Parámetro | Valor |
|---|---|
| Administración | 10 % de CD |
| Imprevistos | 5 % de CD |
| Utilidad — construcción solo mano de obra | 30 % de CD |
| Utilidad — construcción con materiales | 12 % de CD |
| Utilidad — consultoría | 20 % de CD |
| IVA | 19 % sobre U |

### 2.5 Datos del caso

**Actividad:** perforación de **120 m lineales** para **anclajes de un talud**, **diámetro 4"**, en **6 días**. Tipo: **construcción con materiales**. Valores en COP (ficticios).

**Catálogo de precios**

| Ítem | Rubro | Unidad | Precio unitario (COP) |
|---|---|---|---|
| Compresor | Equipos | día | 450.000 |
| Perforadora | Equipos | día | 350.000 |
| Broca de 4" (vida útil 1.000 m) | Equipos | unidad | 2.400.000 |
| Barra de anclaje | Materiales | metro | 38.000 |
| Cemento para lechada | Materiales | bulto 50 kg | 34.000 |
| Platina + tuerca de anclaje | Materiales | unidad | 45.000 |
| Operador de perforadora | Mano de obra | día | 180.000 |
| Ayudante | Mano de obra | día | 95.000 |
| Residente de obra | Mano de obra | día | 250.000 |
| Movilización de equipos | Transporte | viaje | 800.000 |
| ACPM | Combustible | galón | 16.500 |
| Alimentación e hidratación | Alimentación | persona-día | 28.000 |
| Peaje | Diversos | paso | 18.000 |

**Cantidades**

| Ítem | Cantidad |
|---|---|
| Compresor | 6 días |
| Perforadora | 6 días |
| Broca | 120 m perforados (solo desgaste) |
| Barra de anclaje | 120 m |
| Cemento para lechada | 60 bultos |
| Platina + tuerca | 20 unidades |
| Operador | 1 persona × 6 días |
| Ayudantes | 3 personas × 6 días |
| Residente | 1 persona × 6 días |
| Movilización | 2 viajes (ida y regreso) |
| Alimentación | 5 personas × 6 días |
| Peajes | 4 pasos |

**Consumo de combustible del compresor**

| Diámetro | Galones por metro perforado |
|---|---|
| 3" | 0,30 |
| 4" | 0,45 |
| 6" | 0,70 |

**Gastos reales (obra ejecutada en 7 días, 120 m)**

| Rubro | Gasto real (COP) |
|---|---|
| Equipos | 5.500.000 |
| Materiales | 7.350.000 |
| Mano de obra | 4.850.000 |
| Transporte | 1.600.000 |
| Combustible | 1.060.000 |
| Alimentación e hidratación | 980.000 |
| Diversos | 72.000 |

### 2.6 Requisitos funcionales

**Nivel 1 (obligatorio)**
- R1.1 Catálogo de precios en un solo lugar (tabla, BD o archivo de datos).
- R1.2 Subtotal por rubro y total CD.
- R1.3 A, I, U e IVA desde parámetros editables.
- R1.4 Mostrar el valor total.
- R1.5 Permitir al menos un cambio (precio, cantidad, diámetro o tipo de proyecto) con **recálculo automático**.
- Pista: cambiar a 3" o 6" debe cambiar combustible y total "sin tocar nada más".

**Nivel 2 (obligatorio)**
- R2.1 Presupuestado vs. real por rubro: diferencia en $ y en %.
- R2.2 Semáforo: 🟢 ≤ 0 %, 🟡 entre 0 % y 10 %, 🔴 > 10 %.
- R2.3 Sobrecosto total frente a CD presupuestados.
- R2.4 Utilidad real: el sobrecosto se cubre primero con imprevistos; el exceso se descuenta de la utilidad.
- R2.5 Rendimiento planeado y real (m/día) y su desviación — *"el indicador que más mira el director de obra"*.

### 2.7 Metadatos del archivo

El .docx contiene texto, 7 tablas, estilos de título/encabezados y listas numeradas. No contiene imágenes, macros ni fórmulas embebidas. Todo el contenido relevante está extraído arriba.

---

## 3. Contexto: cómo trabaja una empresa de ingeniería geotécnica y construcción en Colombia

Esta sección explica el "mundo real" detrás del reto, para entender **por qué** el documento pide lo que pide y poder hablar el idioma del cliente en la sustentación.

### 3.1 Qué hace una empresa de geotecnia y construcción

Una firma de este tipo suele tener tres líneas de negocio, que son exactamente los tres **tipos de proyecto** del documento:

| Línea | Ejemplos | Por qué la utilidad es distinta |
|---|---|---|
| **Consultoría** (20 %) | Estudios de suelos, diseño de estabilización de taludes, interventoría, informes geotécnicos | El valor está en el conocimiento; pocos insumos, riesgo moderado. |
| **Construcción solo mano de obra** (30 %) | Ejecución donde el cliente suministra materiales | La base CD es pequeña (solo personal + equipos), así que el % debe ser alto para que la utilidad en pesos valga la pena. |
| **Construcción con materiales** (12 %) | Llave en mano: la empresa compra barras, cemento, platinas | La base CD es grande (los materiales inflan el CD), así que un % menor ya da una utilidad absoluta razonable y competitiva en licitaciones. |

### 3.2 La actividad del caso: anclajes en talud

Un **talud** es una ladera natural o un corte de terreno (p. ej., junto a una vía). Cuando es inestable se estabiliza con **anclajes**:

1. **Perforación:** una perforadora (normalmente rotopercusión neumática) abre huecos en el terreno con una **broca** (aquí de 4"). La perforadora funciona con aire comprimido que entrega el **compresor**, que consume **ACPM** (diésel). A mayor diámetro, más aire y más combustible → por eso la tabla de galones/metro.
2. **Instalación de la barra de anclaje:** barra de acero (normalmente corrugada o autoperforante) que se introduce en el hueco.
3. **Inyección de lechada:** mezcla de cemento y agua que llena el hueco y adhiere la barra al terreno (de ahí los bultos de cemento).
4. **Cabeza del anclaje:** **platina + tuerca** que transmiten la carga a la superficie (a menudo sobre concreto lanzado o una malla).

Lectura de las cantidades del caso:
- **20 platinas para 120 m** → 20 anclajes de **6 m** cada uno.
- **60 bultos para 120 m** → 0,5 bulto (25 kg) de cemento por metro de anclaje.
- **Cuadrilla:** 1 operador + 3 ayudantes + 1 residente = **5 personas** → coincide con "Alimentación 5 personas × 6 días". El documento es consistente.

### 3.3 Cómo cotiza una empresa de ingeniería civil (el proceso real)

```
Solicitud del cliente / pliego de licitación
        │
        ▼
Visita técnica + cantidades de obra (memoria de cantidades)
        │
        ▼
Análisis de Precios Unitarios (APU) por actividad   ◄── catálogo de insumos
        │                                             (equipos, materiales, MO, transporte)
        ▼
Presupuesto de obra = Σ (cantidad × precio unitario) por capítulo/ítem  → Costo Directo
        │
        ▼
Aplicación del AIU (Administración, Imprevistos, Utilidad) + IVA sobre U
        │
        ▼
Propuesta económica → negociación / adjudicación → contrato
```

- **APU (Análisis de Precios Unitarios):** es la "receta" de cada actividad. En el sector, el APU suele expresarse **por unidad de obra** (p. ej., $/metro perforado) desglosando equipos, materiales, mano de obra y transporte, con sus **rendimientos**. El reto simplifica esto a una cotización por actividad completa con cantidades totales, pero la lógica es la misma.
- **"Una hoja por actividad"** en Excel = un APU por hoja. El problema es que el precio del cemento, por ejemplo, está escrito en cada hoja que lo usa → dolor #1.
- **Consolidación:** el presupuesto general suma todas las actividades → dolor #2 (errores de suma, celdas mal referenciadas, redondeos).

### 3.4 El AIU en Colombia

- El **AIU** es la forma estándar en Colombia de pasar del costo directo al precio de venta en contratos de obra (públicos y privados).
  - **A – Administración:** costos indirectos de la empresa y de la obra (oficina, gerencia, pólizas, contador, papelería, SST, etc.).
  - **I – Imprevistos:** reserva para riesgos no previstos (lluvias, daños de equipo, demoras). El documento la llama la *"bolsita"* que absorbe sobrecostos.
  - **U – Utilidad:** el margen de ganancia del contratista.
- **IVA solo sobre la utilidad:** en contratos de construcción en Colombia el IVA (19 %) se liquida sobre la **utilidad** pactada y no sobre el valor total (régimen de los contratos de construcción con AIU, reglamentado desde el Decreto 1372 de 1992). Es exactamente lo que pide el reto: `IVA = 19 % × U`.
- En la práctica, A, I y U a veces se calculan sobre bases distintas o se pactan con porcentajes negociados; el reto los fija todos sobre CD, lo cual es la convención más común.

### 3.5 Cómo se controla una obra (el proceso real)

| Herramienta del sector | Qué es | Relación con el reto |
|---|---|---|
| **Presupuesto de control / línea base** | El presupuesto aprobado contra el que se mide | El resultado del Nivel 1 |
| **Control de costos por capítulo/rubro** | Comparar costo real vs. presupuestado por rubro | Nivel 2, R2.1 |
| **Semáforos / alertas** | Señal visual rápida para el director de obra | Nivel 2, R2.2 |
| **Rendimientos** | Cantidad de obra por unidad de tiempo (m/día, m³/día) | Nivel 2, R2.5 |
| **Bitácora / informes diarios** | Registro de lo que pasó cada día en obra | Origen de los datos reales |
| **Cortes y actas de obra** | Medición periódica de lo ejecutado para facturar | Contexto (no pedido) |
| **Valor ganado (EVM), curva S** | Técnicas formales de control de costo y avance | Extensión posible (no pedida) |

**El dolor #3 ("control tardío")** es muy típico: el residente gasta en obra, contabilidad registra semanas después, y el director se entera de la pérdida cuando ya no puede reaccionar. El sistema debería permitir que **el área de obra registre el gasto real directamente**, sin esperar a contabilidad.

### 3.6 Quién usará el sistema (actores)

| Actor | Qué necesita |
|---|---|
| **Área comercial** | Armar cotizaciones rápido, sin errores, con precios al día. El criterio "Facilidad de uso" se evalúa pensando en esta persona. |
| **Director de obra** | Ver rendimiento (m/día) y desviaciones por rubro de un vistazo. |
| **Residente de obra** | Registrar gastos reales y avance diario. |
| **Gerencia / compras** | Mantener el catálogo de precios actualizado en un solo lugar. |

---

## 4. Análisis del modelo de cálculo

### 4.1 Dependencias entre variables

```
Diámetro ──► galones/m ──┐
Metros perforados ───────┼─► Combustible (ACPM) ─┐
Precio ACPM ─────────────┘                        │
                                                   │
Precio broca / vida útil × metros ─► Desgaste ─►  Equipos ─┐
Días × tarifa compresor / perforadora ─────────►  Equipos  │
                                                           ├─► CD ─► A, I, U ─► IVA ─► TOTAL
Cantidades × precios del catálogo ─► demás rubros ─────────┘          ▲
Tipo de proyecto ─────────────────────────────────────────────► %U ───┘
```

Implicaciones de diseño:

- **Metros perforados** y **diámetro** son **parámetros de la actividad**, no cantidades sueltas: alimentan la broca, el combustible y (en el caso) la barra de anclaje. Si alguien cambia los metros, varias líneas deberían recalcularse.
- **Días** alimentan compresor, perforadora, mano de obra y alimentación. Modelar `días` como parámetro (y cantidades como "personas × días") permite simular "¿y si la obra dura 7 días?".
- El **tipo de proyecto** solo cambia el %U (y por tanto el IVA).
- El **combustible no es un ítem con cantidad digitada**: es una cantidad **derivada** (`m × gal/m`). Esto es lo que hace que la pista del diámetro funcione "sin tocar nada más".

### 4.2 Reglas que tienen trampa

| Regla | Error típico | Correcto |
|---|---|---|
| Broca | Cobrar $2.400.000 completos | 2.400.000 / 1.000 × 120 = **$288.000** |
| Combustible | Ponerlo como cantidad fija | 120 × 0,45 = 54 gal × 16.500 = **$891.000** |
| IVA | 19 % sobre el total o sobre CD | 19 % **solo sobre U** |
| Utilidad | Usar 30 % o 20 % | Construcción **con materiales → 12 %** |
| Mano de obra | Olvidar multiplicar por personas | Ayudantes = 3 × 6 × 95.000 |
| Movilización | 1 viaje | **2 viajes** (ida y regreso) |

---

## 5. Solución numérica — Nivel 1: el cotizador

### 5.1 Detalle por ítem

| Ítem | Rubro | Cálculo | Subtotal (COP) |
|---|---|---|---|
| Compresor | Equipos | 6 días × 450.000 | 2.700.000 |
| Perforadora | Equipos | 6 días × 350.000 | 2.100.000 |
| Broca 4" (desgaste) | Equipos | (2.400.000 / 1.000 m) × 120 m | 288.000 |
| Barra de anclaje | Materiales | 120 m × 38.000 | 4.560.000 |
| Cemento para lechada | Materiales | 60 bultos × 34.000 | 2.040.000 |
| Platina + tuerca | Materiales | 20 × 45.000 | 900.000 |
| Operador | Mano de obra | 1 × 6 × 180.000 | 1.080.000 |
| Ayudantes | Mano de obra | 3 × 6 × 95.000 | 1.710.000 |
| Residente | Mano de obra | 1 × 6 × 250.000 | 1.500.000 |
| Movilización | Transporte | 2 viajes × 800.000 | 1.600.000 |
| ACPM | Combustible | 120 m × 0,45 gal/m = 54 gal × 16.500 | 891.000 |
| Alimentación | Alimentación | 5 × 6 × 28.000 | 840.000 |
| Peajes | Diversos | 4 × 18.000 | 72.000 |

### 5.2 Subtotales por rubro

| Rubro | Subtotal (COP) | % del CD |
|---|---|---|
| Equipos | 5.088.000 | 25,09 % |
| Materiales | 7.500.000 | 36,98 % |
| Mano de obra | 4.290.000 | 21,15 % |
| Transporte | 1.600.000 | 7,89 % |
| Combustible | 891.000 | 4,39 % |
| Alimentación e hidratación | 840.000 | 4,14 % |
| Diversos | 72.000 | 0,36 % |
| **Costos directos (CD)** | **20.281.000** | **100 %** |

### 5.3 AIU, IVA y total

| Concepto | Base | % | Valor (COP) |
|---|---|---|---|
| Costos directos (CD) | — | — | 20.281.000,00 |
| Administración (A) | CD | 10 % | 2.028.100,00 |
| Imprevistos (I) | CD | 5 % | 1.014.050,00 |
| Utilidad (U) — construcción con materiales | CD | 12 % | 2.433.720,00 |
| IVA | U | 19 % | 462.406,80 |
| **VALOR TOTAL** | | | **26.219.276,80** |

Comprobación: `CD × 1,27 + 0,19 × 0,12 × CD = CD × 1,2928 = 26.219.276,80` ✔

Indicadores derivados útiles para la presentación:
- **Precio por metro perforado:** 26.219.276,80 / 120 = **$218.494/m**.
- **Factor multiplicador sobre CD:** 1,2928 (cada peso de costo directo se vende a ~$1,29).

### 5.4 Escenarios de sensibilidad (para probar el recálculo)

**Cambio de diámetro** (solo cambia combustible):

| Diámetro | Galones | Combustible | CD | Total |
|---|---|---|---|---|
| 3" | 36 | 594.000 | 19.984.000 | **25.835.315,20** |
| **4" (base)** | **54** | **891.000** | **20.281.000** | **26.219.276,80** |
| 6" | 84 | 1.386.000 | 20.776.000 | **26.859.212,80** |

> Nota de ingeniería: en la realidad, cambiar a 3" o 6" también cambiaría la **broca** (otro precio, otra vida útil). El documento solo pide que cambie el combustible; vale la pena mencionarlo en la sustentación como mejora (catálogo de brocas por diámetro).

**Cambio de tipo de proyecto** (mismo CD = 20.281.000):

| Tipo de proyecto | %U | U | IVA | Total |
|---|---|---|---|---|
| Construcción con materiales | 12 % | 2.433.720 | 462.406,80 | **26.219.276,80** |
| Consultoría | 20 % | 4.056.200 | 770.678,00 | **28.150.028,00** |
| Construcción solo mano de obra | 30 % | 6.084.300 | 1.156.017,00 | **30.563.467,00** |

> Observación: "solo mano de obra" en la vida real implicaría sacar los materiales del CD; el sistema solo cambia el porcentaje, que es lo que pide el reto.

---

## 6. Solución numérica — Nivel 2: presupuesto vs. real

### 6.1 Comparación por rubro y semáforo

Regla: 🟢 desviación ≤ 0 % · 🟡 0 % < desviación ≤ 10 % · 🔴 desviación > 10 %
Desviación % = (Real − Presupuestado) / Presupuestado

| Rubro | Presupuestado | Real | Diferencia ($) | Desviación (%) | Semáforo |
|---|---|---|---|---|---|
| Equipos | 5.088.000 | 5.500.000 | +412.000 | +8,10 % | 🟡 Amarillo |
| Materiales | 7.500.000 | 7.350.000 | −150.000 | −2,00 % | 🟢 Verde |
| Mano de obra | 4.290.000 | 4.850.000 | +560.000 | +13,05 % | 🔴 Rojo |
| Transporte | 1.600.000 | 1.600.000 | 0 | 0,00 % | 🟢 Verde |
| Combustible | 891.000 | 1.060.000 | +169.000 | +18,97 % | 🔴 Rojo |
| Alimentación e hidratación | 840.000 | 980.000 | +140.000 | +16,67 % | 🔴 Rojo |
| Diversos | 72.000 | 72.000 | 0 | 0,00 % | 🟢 Verde |
| **Total CD** | **20.281.000** | **21.412.000** | **+1.131.000** | **+5,58 %** | 🟡 Amarillo |

Resumen: **3 rojos, 1 amarillo, 3 verdes.**

### 6.2 Sobrecosto y utilidad real

| Concepto | Valor (COP) |
|---|---|
| Sobrecosto total (Real − CD presupuestado) | **1.131.000** (5,58 % del CD) |
| Imprevistos disponibles (5 % CD) | 1.014.050 |
| ¿Alcanzan los imprevistos? | **No** — faltan 116.950 |
| Exceso que se descuenta de la utilidad | **116.950** |
| Utilidad presupuestada | 2.433.720 |
| **Utilidad real** | **2.316.770** |
| Utilidad perdida | **116.950 (4,81 % de la utilidad)** |
| Margen real sobre CD presupuestado | 11,42 % (vs. 12 % planeado) |

Lógica implementable:
```
sobrecosto = Σ real − CD_presupuestado
consumo_imprevistos = min(max(sobrecosto, 0), I)
exceso = max(sobrecosto − I, 0)
utilidad_real = U − exceso
```

### 6.3 Rendimiento

| Indicador | Planeado | Real | Desviación |
|---|---|---|---|
| Metros perforados | 120 m | 120 m | 0 |
| Días | 6 | 7 | +1 día (+16,67 %) |
| **Rendimiento** | **20,00 m/día** | **17,14 m/día** | **−2,86 m/día (−14,29 %)** 🔴 |

> El rendimiento es un indicador donde **más es mejor**, al revés que el costo. Si se le aplica semáforo, hay que invertir la lógica (una caída de 14,29 % debe salir en rojo, no en verde). Es un detalle que demuestra criterio de negocio.

---

## 7. Lectura de ingeniero: qué dicen los números de la obra

Esto no lo pide el documento explícitamente, pero es justo el tipo de análisis que diferencia a un candidato que **entiende el negocio**:

1. **La causa raíz es el día adicional.** La obra tomó 7 días en vez de 6 (rendimiento −14,29 %). Casi todos los rubros que dependen del tiempo se dispararon:
   - **Alimentación:** 5 personas × 7 días × 28.000 = **980.000** → coincide **exactamente** con el gasto real. Es la prueba de que el sobrecosto viene del día extra.
   - **Mano de obra:** el costo diario de la cuadrilla es 180.000 + 3×95.000 + 250.000 = **715.000/día**. Con 7 días serían 5.005.000; el real fue 4.850.000 → el día extra explica la mayor parte (+715.000 teórico vs. +560.000 real; probablemente algún ayudante no trabajó todo el séptimo día).
   - **Equipos:** con 7 días el costo teórico sería 7 × 800.000 + 288.000 = 5.888.000; el real fue 5.500.000 → menos de lo esperado (quizá el equipo se devolvió antes o se negoció la tarifa).
2. **Combustible +18,97 % con los mismos metros.** Si se perforaron los mismos 120 m, el consumo teórico es igual (54 gal). El real equivale a ~64,2 gal (1.060.000 / 16.500): o subió el precio del ACPM, o el compresor funcionó más horas (en vacío durante el día extra), o el terreno fue más duro de lo esperado. **Es un hallazgo para investigar.**
3. **Materiales ahorró 150.000** (−2 %): probablemente menos cemento de lechada o mejor precio. Este ahorro **compensa parcialmente** los sobrecostos.
4. **Los imprevistos (5 %) se quedaron cortos por poco.** Un retraso de un día (16,67 % más de tiempo) en una obra de 6 días consume todo el colchón. Recomendación al cliente: para obras cortas dependientes del rendimiento, revisar si 5 % de imprevistos es suficiente o fijar un rendimiento planeado más conservador.
5. **Conclusión ejecutiva:** *"La obra perdió $116.950 de utilidad (4,81 %). El problema no fue de precios sino de rendimiento: un día adicional de cuadrilla y equipos. El semáforo de rendimiento habría alertado desde el día 4–5 si los metros se registraran diariamente."* → Esto conecta directamente con el **dolor #3 (control tardío)**.

---

## 8. Ambigüedades, inconsistencias y decisiones a tomar

Documentar estas decisiones en el README demuestra criterio y suma en "Presentación y explicación".

| # | Punto | Opciones | Decisión recomendada |
|---|---|---|---|
| 1 | **Hora límite:** 12:00 pm (encabezado) vs. 6:00 pm (sección 6) | — | Entregar **antes de 12:00 pm** del 4 de diciembre. |
| 2 | **Sobrecosto total:** ¿neto (con ahorro de materiales) o solo rubros que se pasaron? | Neto = 1.131.000 · Solo positivos = 1.281.000 | **Neto (1.131.000)**: el documento dice "sobrecosto total frente a los costos directos presupuestados", es decir, Σ real − CD. Mostrar la alternativa como dato informativo. Con la alternativa, la utilidad real sería 2.166.770. |
| 3 | **Semáforo en el límite exacto de 10 %** | Amarillo o rojo | Amarillo (rojo es "supera 10 %", es decir, > 10 %). Ningún rubro del caso cae en el límite, pero el código debe ser explícito. |
| 4 | **Semáforo en 0 %** | — | Verde (el documento dice "0 % o menos"). |
| 5 | **Redondeo del IVA** (462.406,80) | Mostrar centavos o redondear a peso | Calcular con precisión decimal y **redondear solo al mostrar** (el peso colombiano no usa centavos en la práctica). Usar tipo decimal, no float, para evitar justo el dolor #2 ("se pierden pesos"). |
| 6 | **¿IVA o A cambian con el real?** | — | No: A, I y U son del precio de venta pactado. El Nivel 2 solo afecta la utilidad real. Se puede aclarar que el IVA facturado no cambia. |
| 7 | **Broca al cambiar diámetro** | Mantener broca 4" o cambiarla | Mantener lo que pide el reto (solo cambia combustible) y proponer catálogo de brocas por diámetro como mejora. |
| 8 | **Semáforo para el rendimiento** | — | Lógica inversa (menos m/día = peor). |
| 9 | **Gasto real por rubro vs. por ítem** | — | El documento da el real por **rubro**; el modelo debe permitir comparar a nivel rubro (y opcionalmente ítem en el futuro). |

---

## 9. Criterios de evaluación y cómo maximizar el puntaje

| Criterio | Puntos | Qué miran | Cómo asegurarlo |
|---|---|---|---|
| Cálculos correctos | **35** | Valores de Nivel 1 y 2 cuadran con la clave | Pruebas automáticas con los valores de §5 y §6 (CD 20.281.000; total 26.219.276,80; utilidad real 2.316.770; rendimiento 17,14 m/día). |
| Diseño y parametrización | **20** | Precios y % en un solo lugar, sin valores "quemados" | Catálogo, porcentajes, tabla de combustible, vida útil de broca, umbrales del semáforo → **todo en datos** (JSON/BD), nada en el código. |
| Control y semáforo | **20** | Desviaciones, semáforo, utilidad real, rendimiento | Tabla clara con colores, tarjeta de utilidad real y tarjeta de rendimiento. |
| Facilidad de uso | **10** | Alguien de comercial lo usa sin ayuda | Interfaz con formularios, selectores (diámetro, tipo de proyecto), formato de moneda COP, nada de terminal. |
| Presentación y explicación | **15** | Claridad en la sesión | README con supuestos (§8), diagrama simple, demo del cambio en vivo. |

**Valores "quemados" que suelen olvidarse:** el 19 % de IVA, los umbrales 0 % / 10 % del semáforo, la vida útil de 1.000 m, la tabla de galones/m, y el 2 de "ida y regreso".

---

## 10. Propuesta de diseño de la solución

### 10.1 Modelo de datos sugerido

```
Rubro            (id, nombre, orden)
ItemCatalogo     (id, nombre, rubro_id, unidad, precio_unitario, vida_util_m?)
Parametro        (clave, valor)          -- %A, %I, %IVA, umbrales semáforo
TipoProyecto     (id, nombre, pct_utilidad)
ConsumoCombustible (diametro, galones_por_m)
Cotizacion       (id, actividad, metros, diametro, dias, tipo_proyecto_id)
LineaCotizacion  (cotizacion_id, item_id, cantidad, personas?, dias?, regla)
                  regla ∈ {normal, desgaste_por_metro, combustible_por_metro}
GastoReal        (cotizacion_id, rubro_id, valor)
EjecucionReal    (cotizacion_id, metros_reales, dias_reales)
```

Clave del diseño: **las líneas guardan referencias al catálogo, no precios copiados**. Así, cambiar el precio del ACPM en el catálogo actualiza todas las cotizaciones (dolor #1 resuelto). Si se necesita "congelar" una cotización ya enviada al cliente, se guarda una versión/snapshot aparte.

### 10.2 Arquitectura mínima recomendada

| Capa | Opción simple | Por qué |
|---|---|---|
| Datos | Archivo JSON o SQLite | Cumple "un solo lugar", fácil de editar en vivo. |
| Lógica | Módulo de cálculo puro (funciones sin UI) | Fácil de probar y explicar; las pruebas validan la clave. |
| Interfaz | Web sencilla (p. ej. Streamlit / Flask / React) | El área comercial no usa terminal. |
| Pruebas | Tests unitarios con los valores de este análisis | Garantiza los 35 puntos de cálculo. |

### 10.3 Pantallas sugeridas

1. **Catálogo de precios** — tabla editable.
2. **Parámetros** — %A, %I, %U por tipo, IVA, umbrales, tabla de combustible.
3. **Cotización** — datos de la actividad (metros, diámetro, días, tipo), líneas, subtotales por rubro, AIU, IVA, **total destacado**.
4. **Control de obra** — gasto real por rubro, tabla con semáforo, sobrecosto, imprevistos consumidos, utilidad real, rendimiento planeado vs. real.

### 10.4 Casos de prueba (clave)

| Caso | Esperado |
|---|---|
| CD base | 20.281.000 |
| Total base (4", con materiales) | 26.219.276,80 |
| Total con 3" | 25.835.315,20 |
| Total con 6" | 26.859.212,80 |
| Total consultoría | 28.150.028,00 |
| Total solo mano de obra | 30.563.467,00 |
| Semáforos | Eq 🟡, Mat 🟢, MO 🔴, Tra 🟢, Comb 🔴, Alim 🔴, Div 🟢 |
| Sobrecosto | 1.131.000 (5,58 %) |
| Utilidad real | 2.316.770 |
| Rendimiento real / desviación | 17,14 m/día / −14,29 % |

---

## 11. Preparación para el cambio en vivo

El documento avisa que pedirán un cambio en vivo. Ensayar estos:

| Cambio | Dónde se hace | Qué debe cambiar |
|---|---|---|
| Diámetro 4" → 6" | Selector en la cotización | Combustible 891.000 → 1.386.000; total → 26.859.212,80 |
| Precio ACPM 16.500 → 18.000 | Catálogo | Combustible 54 × 18.000 = 972.000; CD 20.362.000; total 26.323.993,60 |
| Tipo → consultoría | Selector | U 20 %; total 28.150.028,00 |
| %Imprevistos 5 % → 7 % | Parámetros | I = 1.419.670 ⇒ cubre todo el sobrecosto ⇒ utilidad real = utilidad presupuestada (nota: el total de la cotización también sube) |
| Nuevo diámetro (p. ej. 5") | Tabla de combustible | Debe poder agregarse **sin tocar código** |
| Precio de la broca | Catálogo | Desgaste = precio/1.000 × 120 |

Comprobación del caso ACPM a 18.000: CD = 20.281.000 − 891.000 + 972.000 = 20.362.000; total = 20.362.000 × 1,2928 = **26.323.993,60**.

---

## 12. Glosario

| Término | Significado |
|---|---|
| **ACPM** | Aceite Combustible Para Motores; nombre colombiano del diésel. |
| **AIU** | Administración, Imprevistos y Utilidad: porcentajes que se suman al costo directo para obtener el precio de venta. |
| **Anclaje** | Elemento (barra + lechada + platina) que fija una masa de suelo o roca a un estrato estable. |
| **APU** | Análisis de Precios Unitarios: desglose del costo de una unidad de obra. |
| **Broca** | Herramienta de corte de la perforadora; se desgasta con los metros perforados. |
| **CD** | Costos directos: lo que cuesta ejecutar físicamente la obra. |
| **COP** | Peso colombiano. |
| **Director de obra** | Responsable técnico-económico de la ejecución; vigila rendimientos y costos. |
| **Lechada** | Mezcla de cemento y agua inyectada en la perforación. |
| **Movilización** | Transporte de equipos hasta la obra y de regreso. |
| **Platina** | Placa de acero en la cabeza del anclaje, ajustada con tuerca. |
| **Rendimiento** | Cantidad de obra por unidad de tiempo (aquí, metros perforados por día). |
| **Residente de obra** | Ingeniero que permanece en obra dirigiendo y registrando la ejecución. |
| **Semáforo** | Indicador visual verde/amarillo/rojo de la desviación de un rubro. |
| **Talud** | Superficie inclinada de terreno, natural o de corte. |
