# Arquitectura y decisiones de diseño

Complementa a [analisis_reto_tecnico_cotizador.md](analisis_reto_tecnico_cotizador.md). Explica **cómo** está construido el sistema y **por qué**, pensando en la sesión de presentación.

---

## 1. Principios

| Principio | Cómo se cumple |
|---|---|
| **Una sola fuente de precios** (dolor #1) | Tabla `items_catalogo`. Las líneas de cotización guardan el *código* del insumo, nunca su precio. |
| **Cero consolidación manual** (dolor #2) | Todo total se calcula en el servidor con `Decimal`; nada se suma a mano ni se guarda precalculado. |
| **Control oportuno** (dolor #3) | El residente registra el gasto real por rubro y el semáforo responde al instante. |
| **Sin valores "quemados"** | Precios, %, IVA, vida útil, consumo por diámetro y umbrales del semáforo viven en la BD (cargados desde `datos_semilla.json`). El código solo contiene fórmulas. |
| **Cálculo verificable** | `calculos.py` es puro: recibe datos y devuelve resultados. Las pruebas fijan la clave del caso. |

---

## 2. Capas

```
Navegador (React)  ──HTTP/JSON──►  main.py (API)  ──►  servicio.py  ──►  calculos.py (puro)
                                         │                  │
                                         └──────────► db.py (SQLite) ◄── datos_semilla.json
```

- **calculos.py** — Nivel 1 (`calcular_cotizacion`) y Nivel 2 (`calcular_control`). No conoce la BD ni ningún valor del caso.
- **servicio.py** — Convierte filas de SQLite en objetos del motor y serializa. Redondea **solo al presentar**.
- **main.py** — Endpoints REST, validación de entradas (Pydantic: no negativos, % entre 0 y 100, diámetros registrados) y servidor de la interfaz compilada.
- **Frontend** — Solo muestra y envía cambios; no recalcula nada por su cuenta, así nunca hay dos versiones de un número.

---

## 3. Modelo de datos

| Tabla | Contenido |
|---|---|
| `rubros` | Los 7 rubros de costo directo y su orden. |
| `items_catalogo` | Insumo, rubro, unidad, precio, vida útil (solo herramientas de desgaste). |
| `parametros` | % administración, % imprevistos, % IVA, umbrales del semáforo. |
| `tipos_proyecto` | Tipo y % de utilidad. |
| `consumo_combustible` | Diámetro → galones por metro. |
| `proyectos` | Obra: nombre, cliente, ubicación y etapa (cotización, en ejecución, terminado). |
| `cotizaciones` | Actividad de un proyecto: metros, diámetro, días, tipo de proyecto. |
| `lineas_cotizacion` | Ítem del catálogo + **regla** de cantidad + factor. |
| `ejecuciones` / `gastos_reales` | Metros y días reales; gasto real por rubro (escrito a mano). |
| `desgaste_real` | Uso real de una herramienta con vida útil: metros perforados y unidades dañadas. |

### Reglas de cantidad

Cada línea dice *cómo* se obtiene su cantidad, en vez de guardar un número fijo. Por eso cambiar metros, días o diámetro recalcula todo "sin tocar nada más".

| Regla | Cantidad | Ítems del caso |
|---|---|---|
| `fija` | factor | cemento (60), platinas (20), movilización (2), peajes (4) |
| `por_dia` | factor × días | compresor, perforadora, operador, ayudantes (3), residente, alimentación (5) |
| `por_metro` | factor × metros | barra de anclaje (1 m por metro) |
| `desgaste` | metros ÷ vida útil | broca (120 ÷ 1.000 = 0,12 broca) |
| `combustible` | metros × gal/m del diámetro | ACPM (120 × 0,45 = 54 gal) |

Subtotal de toda línea = cantidad × precio del catálogo.

---

## 4. Decisiones sobre ambigüedades del enunciado

| Tema | Decisión | Motivo |
|---|---|---|
| Sobrecosto | **Neto**: Σ real − CD presupuestado = $1.131.000 | El enunciado habla de sobrecosto "frente a los costos directos presupuestados". El ahorro en materiales compensa. |
| Semáforo en 0 % | Verde | "verde si la desviación es 0 % o menos". |
| Semáforo en 10 % exacto | Amarillo | Rojo es "supera 10 %". Probado en `test_limites_del_semaforo`. |
| Semáforo de rendimiento | Lógica invertida | Menos metros por día es desfavorable: −14,29 % → rojo. |
| IVA en el Nivel 2 | No cambia | El IVA se factura sobre la utilidad pactada; el sobrecosto afecta la utilidad real del contratista. |
| Redondeo | Cálculo exacto con `Decimal`; se muestra en pesos (y con centavos donde importa) | Evita "perder pesos", el dolor #2. |
| Cemento al cambiar metros | Cantidad fija (60 bultos), como lo da el enunciado | La barra sí sigue a los metros (1 m/m). Cualquier línea puede cambiarse de regla en el futuro. |
| Broca al cambiar diámetro | Se mantiene la broca de 4" | El reto solo pide que cambie el combustible. Mejora posible: catálogo de brocas por diámetro. |

### Desgaste real de herramientas (extensión del Nivel 2)

La cotización cobra la broca por desgaste (metros ÷ vida útil × precio). En el control se puede registrar el uso real:

```
costo real = precio × max(factor × metros usados ÷ vida útil, unidades dañadas)
```

- 120 m de una broca de 1.000 m → 12 % de $2.400.000 = $288.000.
- Una broca dañada o perdida se cobra completa.
- El valor se suma solo al gasto real de su rubro; el campo manual del rubro pasa a excluir las herramientas para no contarlas dos veces. Quitar el registro devuelve el gasto a lo escrito a mano.
- Es opcional: el caso del reto no trae registro, y su gasto real de equipos ($5.500.000) ya incluye la broca.

---

## 5. Diseño de la interfaz

Sigue el design system "Premium Minimalist SaaS": fondos cálidos (#F4F4F1), tarjetas blancas y pastel con radio de 20–24 px, botones negros tipo pill, tipografía Inter, iconos Lucide y sombras casi imperceptibles. Tokens en `frontend/src/styles/global.css`.

- **Semáforo accesible**: cada estado lleva color, icono y texto ("En presupuesto", "Alerta", "Sobrecosto"), así no depende solo del color.
- **Gráfico presupuestado vs. real**: azul (#4DA7D1) y verde oliva (#7E9E20), tomados de la paleta corporativa; leyenda, detalle al pasar el cursor y la tabla como vista alternativa.
- **Campos numéricos**: muestran separador de miles, guardan al salir del campo o con Enter y se revierten con Esc. Si el valor no es válido, se marca en rojo y no se envía.
- **Ilustraciones**: SVG propias en la paleta del sistema. Varias reaccionan a los datos (desgaste de la broca según metros, consumo según el diámetro elegido, días planeados vs. reales, bloques del AIU).
- **Responsive**: en móvil la barra lateral pasa a navegación inferior y las tarjetas a una columna.

---

## 6. Guion sugerido para el cambio en vivo

| Petición | Dónde | Resultado esperado |
|---|---|---|
| "Cambia a 6 pulgadas" | Cotizador → Diámetro | Combustible $1.386.000 · Total $26.859.212,80 |
| "Cambia a 3 pulgadas" | Cotizador → Diámetro | Combustible $594.000 · Total $25.835.315,20 |
| "El ACPM subió a 18.000" | Catálogo (o el precio en el Cotizador) | CD $20.362.000 · Total $26.323.993,60 |
| "Que sea consultoría" | Cotizador → Tipo de proyecto | Total $28.150.028,00 |
| "Imprevistos al 7 %" | Parámetros | La utilidad real queda igual a la presupuestada |
| "Agrega un diámetro de 5 pulgadas" | Parámetros → Consumo de combustible | Aparece en el Cotizador sin tocar código |

Después de la demostración: **Restaurar caso**.

---

## 7. Siguientes pasos posibles

- Versiones "congeladas" de una cotización enviada al cliente (histórico de precios).
- Registro diario de la ejecución (metros por día) para alertar del rendimiento durante la obra, no al final.
- Usuarios y roles (comercial, residente, director).
- Exportar la cotización a PDF.
