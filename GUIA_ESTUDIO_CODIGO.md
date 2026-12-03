# Guía de estudio del código · Cotizador y control de obra

Esta guía recorre **todo** el código del proyecto, archivo por archivo, explicando qué hace cada parte, por qué está hecha así y qué librería ("extensión") se usa en cada sitio. Está pensada para repasar antes de la presentación.

> Los enlaces abren el archivo en VS Code (Ctrl + clic). Los números de línea son los del commit `7c1f695`.

**Orden recomendado de lectura**

1. [Mapa general y flujo de una petición](#1-mapa-general) (15 min): entiende las capas.
2. [Motor de cálculo `calculos.py`](#33-calculospy--el-motor-de-cálculo) (30 min): es lo que más puntos vale.
3. [Las cifras del caso hechas a mano](#8-las-cifras-del-caso-hechas-a-mano): para responder sin abrir el sistema.
4. El resto del backend, luego el frontend.
5. [Preguntas probables](#9-preguntas-probables-en-la-presentación) y [puntos débiles](#10-puntos-débiles-y-cosas-que-podrían-preguntarte) al final.

---

## Índice

1. [Mapa general](#1-mapa-general)
2. [Tecnologías y librerías ("extensiones")](#2-tecnologías-y-librerías-extensiones)
3. [Backend (Python)](#3-backend-python)
   - 3.1 [`datos_semilla.json`](#31-datos_semillajson--la-única-fuente-de-valores)
   - 3.2 [`db.py`](#32-dbpy--la-base-de-datos)
   - 3.3 [`calculos.py`](#33-calculospy--el-motor-de-cálculo)
   - 3.4 [`servicio.py`](#34-serviciopy--el-puente-entre-bd-y-motor)
   - 3.5 [`main.py`](#35-mainpy--la-api-http)
   - 3.6 [Pruebas](#36-pruebas-backendtests)
4. [Frontend (React + TypeScript)](#4-frontend-react--typescript)
   - 4.1 [Configuración y arranque](#41-configuración-y-arranque)
   - 4.2 [`lib/` — la lógica del cliente](#42-lib--la-lógica-del-cliente)
   - 4.3 [`components/`](#43-components--piezas-reutilizables)
   - 4.4 [`pages/`](#44-pages--las-pantallas)
   - 4.5 [Estilos](#45-estilos-css)
5. [Conceptos de React que aparecen en el código](#5-conceptos-de-react-que-aparecen-en-el-código)
6. [Recorridos completos (de clic a base de datos)](#6-recorridos-completos-de-clic-a-base-de-datos)
7. [Script de arranque `iniciar.ps1`](#7-script-de-arranque-iniciarps1)
8. [Las cifras del caso hechas a mano](#8-las-cifras-del-caso-hechas-a-mano)
9. [Preguntas probables en la presentación](#9-preguntas-probables-en-la-presentación)
10. [Puntos débiles y cosas que podrían preguntarte](#10-puntos-débiles-y-cosas-que-podrían-preguntarte)

---

## 1. Mapa general

### Qué resuelve el sistema

| Nivel | Pregunta que responde | Dónde vive |
|---|---|---|
| **Nivel 1 · Cotizador** | ¿Cuánto le cobro al cliente por perforar X metros de Y pulgadas en Z días? | `calcular_cotizacion` en [calculos.py](backend/app/calculos.py#L146) |
| **Nivel 2 · Control** | Ya hice la obra: ¿cuánto me pasé, en qué rubro, y cuánta utilidad perdí? | `calcular_control` en [calculos.py](backend/app/calculos.py#L277) |
| Extras | Proyectos (carpetas que agrupan cotizaciones), catálogo editable, alertas, guía ilustrada | Resto del código |

### Las capas

```
┌───────────────────────────── NAVEGADOR ─────────────────────────────┐
│  React (pages/ + components/)                                       │
│     │  usan                                                         │
│     ▼                                                               │
│  lib/estado.tsx  (qué cotización/proyecto está activo, "version")   │
│  lib/api.ts      (fetch a /api/...)                                 │
└──────────────────────────────┬──────────────────────────────────────┘
                               │ HTTP + JSON
┌──────────────────────────────▼───────────────────── SERVIDOR ───────┐
│  main.py      FastAPI: rutas, validación (Pydantic), errores HTTP   │
│     │                                                               │
│  servicio.py  Lee SQLite → arma objetos → llama al motor → JSON     │
│     │                       │                                       │
│  db.py        SQLite        calculos.py   Motor PURO (Decimal)      │
│     ▲                                                               │
│  datos_semilla.json  (valores del caso, se cargan una vez)          │
└─────────────────────────────────────────────────────────────────────┘
```

**La idea central que debes poder explicar:**

1. **El motor de cálculo es puro.** [calculos.py](backend/app/calculos.py) no abre la base de datos ni contiene ningún precio o porcentaje: todo le llega como argumento. Por eso se puede probar aislado y es fácil de auditar.
2. **No hay valores "quemados".** Precios, %, IVA, vida útil, consumo por diámetro y umbrales del semáforo están en la base de datos, que se llena desde [datos_semilla.json](backend/app/datos_semilla.json).
3. **Las cotizaciones guardan referencias, no copias.** Una línea dice "uso el ítem `acpm`", no "uso ACPM a $16.500". Si cambias el precio en el catálogo, **todas** las cotizaciones se recalculan solas.
4. **El frontend no calcula nada de negocio.** Solo muestra lo que devuelve el servidor y envía cambios. Así nunca hay dos versiones del mismo número.
5. **Se calcula con `Decimal` y se redondea solo al mostrar**, para no "perder pesos" por errores de coma flotante.

### Estructura de carpetas

```
ETHOS IA/
├── backend/
│   ├── app/
│   │   ├── __init__.py          vacío: convierte la carpeta en paquete Python
│   │   ├── calculos.py          motor puro (Nivel 1 y 2)
│   │   ├── servicio.py          BD ↔ motor ↔ JSON
│   │   ├── db.py                esquema SQLite, semilla, migraciones
│   │   ├── main.py              API FastAPI + sirve el frontend compilado
│   │   └── datos_semilla.json   valores del caso
│   ├── tests/                   40 pruebas con pytest
│   ├── pytest.ini               dónde están las pruebas
│   └── requirements.txt         dependencias de Python
├── frontend/
│   ├── index.html               HTML base + animación de carga
│   ├── vite.config.ts           servidor de desarrollo y proxy /api
│   ├── package.json             dependencias de Node
│   └── src/
│       ├── main.tsx             punto de entrada: rutas y proveedores
│       ├── lib/                 api, estado global, alertas, formato, rutas
│       ├── components/          piezas reutilizables
│       ├── pages/               una por pantalla
│       └── styles/              CSS (design system)
├── doc/                         análisis del reto y decisiones
├── iniciar.ps1                  arranque de un comando (Windows)
└── README.md
```

---

## 2. Tecnologías y librerías ("extensiones")

### Backend — [requirements.txt](backend/requirements.txt)

| Librería | Qué es | Para qué se usa aquí | Dónde verla |
|---|---|---|---|
| **FastAPI** (`fastapi>=0.115`) | Framework web para crear APIs en Python. Genera documentación automática en `/docs`. | Definir cada endpoint (`@app.get`, `@app.put`…), inyectar la conexión a la BD (`Depends`), manejar errores. | [main.py](backend/app/main.py) |
| **Pydantic** (viene con FastAPI) | Valida datos de entrada con clases y tipos. | Cada `class X(BaseModel)` en `main.py` dice qué campos acepta un endpoint y sus límites (`ge=0`, `le=100`, `min_length`…). Si el JSON no cumple, FastAPI responde **422** solo. | [main.py:43-45](backend/app/main.py#L43-L45) y cada `BaseModel` |
| **Uvicorn** (`uvicorn[standard]`) | Servidor ASGI que ejecuta la app de FastAPI. `[standard]` añade extras más rápidos (uvloop, httptools, recarga). | `python -m uvicorn app.main:app --port 8000` | [iniciar.ps1](iniciar.ps1) |
| **Starlette** (viene con FastAPI) | La base sobre la que está FastAPI. | `StaticFiles`, `FileResponse`, `JSONResponse`, `CORSMiddleware` vienen de aquí (FastAPI los reexporta). | [main.py:13-16](backend/app/main.py#L13-L16) |
| **pytest** (`pytest>=8`) | Framework de pruebas. | Ejecutar las 40 pruebas de `tests/`. Fixtures (`@pytest.fixture`) y `@pytest.mark.parametrize`. | [tests/](backend/tests/) |
| **httpx** (`httpx>=0.27`) | Cliente HTTP. | Lo necesita por dentro el `TestClient` de FastAPI para "llamar" a la API en las pruebas sin levantar un servidor. | Indirecto, en las pruebas |

**De la librería estándar de Python** (no se instalan):

| Módulo | Para qué |
|---|---|
| `sqlite3` | Base de datos en un solo archivo (`backend/ethos.db`). No requiere servidor. |
| `decimal.Decimal` | Aritmética decimal exacta (0,1 + 0,2 = 0,3 exacto, cosa que `float` no garantiza). |
| `dataclasses` | Clases de datos con poco código (`@dataclass`). |
| `enum.Enum` | Conjuntos cerrados de valores (`Regla`, `Semaforo`). |
| `json`, `pathlib`, `os` | Leer la semilla, rutas de archivos, variable de entorno `ETHOS_DB`. |
| `contextlib.contextmanager` | Crear el `with transaccion(con):` |
| `unicodedata`, `re` | Convertir "Señalización vial" → `senalizacion_vial`. |

### Frontend — [package.json](frontend/package.json)

**Dependencias que van al navegador:**

| Paquete | Qué es | Para qué se usa aquí |
|---|---|---|
| **react** 19 + **react-dom** 19 | Librería de interfaces por componentes. `react-dom` la "pinta" en el navegador. | Toda la interfaz. `createRoot` en [main.tsx](frontend/src/main.tsx#L24), `createPortal` en [BienvenidaVacia.tsx](frontend/src/components/BienvenidaVacia.tsx#L36). |
| **react-router-dom** 7 | Navegación entre pantallas sin recargar la página (SPA). | `BrowserRouter`, `Routes`, `Route`, `Outlet`, `NavLink`, `Link`, `useNavigate`, `useLocation`, `useParams`, `Navigate`. |
| **lucide-react** | Colección de íconos SVG como componentes de React. | Todos los íconos: `<Calculator />`, `<Activity />`, `<Bell />`… Se importan solo los que se usan (el resto no entra al paquete final). |
| **@fontsource/inter** | La fuente Inter empaquetada como CSS, sin depender de Google Fonts. | Importada en [main.tsx:4-7](frontend/src/main.tsx#L4-L7) con los pesos 400, 500, 600 y 700. Funciona sin internet. |

**Dependencias solo de desarrollo** (no llegan al navegador):

| Paquete | Qué es | Para qué |
|---|---|---|
| **vite** 8 | Herramienta de construcción y servidor de desarrollo muy rápido. | `npm run dev` (recarga en caliente) y `npm run build` (genera `frontend/dist/`). |
| **@vitejs/plugin-react** | Plugin de Vite para React. | Transforma JSX/TSX y habilita el "Fast Refresh" (cambias código y la página se actualiza sin perder el estado). |
| **typescript** ~7 | JavaScript con tipos. | `tsc -b` revisa tipos antes de compilar (`npm run build`). Si hay un error de tipos, la compilación falla. |
| **oxlint** | Linter (revisor de estilo y errores comunes) escrito en Rust, muy rápido. | `npm run lint`. Configurado en [.oxlintrc.json](frontend/.oxlintrc.json) con reglas de React (p. ej. `rules-of-hooks`: no llamar hooks dentro de `if`). |
| **@types/react**, **@types/react-dom**, **@types/node** | Definiciones de tipos. | Para que TypeScript conozca las APIs de React y Node. |

**APIs del navegador que se usan sin librería:** `fetch` (HTTP), `localStorage` (recordar la cotización activa y alertas leídas), `Intl.NumberFormat` (formato de pesos colombianos), `requestAnimationFrame`, `matchMedia`, `backdrop-filter` (efecto vidrio en CSS).

### Extensiones de VS Code

El proyecto **no depende** de ninguna extensión del editor (la carpeta `.vscode/` está en `.gitignore`). Para estudiarlo cómodo sirven: *Python* + *Pylance* (Microsoft) para navegar el backend, y el soporte de TypeScript que trae VS Code de serie para el frontend.

---

## 3. Backend (Python)

### 3.1 `datos_semilla.json` — la única fuente de valores

[backend/app/datos_semilla.json](backend/app/datos_semilla.json)

Es un JSON con todo el caso del reto. **Es el único lugar donde aparecen números del negocio.** Se carga en SQLite la primera vez que arranca el sistema y cada vez que se pulsa **Restaurar caso**.

| Clave | Contenido |
|---|---|
| `rubros` | Los 7 rubros con su `orden`: equipos, materiales, mano_obra, transporte, combustible, alimentacion, diversos. |
| `catalogo` | 13 insumos: código, nombre, rubro, unidad, precio. Solo la broca tiene `vida_util_m: "1000"`. |
| `parametros` | `pct_administracion` 10, `pct_imprevistos` 5, `pct_iva` 19, `umbral_verde` 0, `umbral_amarillo` 10. |
| `tipos_proyecto` | Solo mano de obra 30 %, Con materiales 12 %, Consultoría 20 %. |
| `consumo_combustible` | 3" → 0,30 gal/m · 4" → 0,45 · 6" → 0,70. |
| `proyectos` | PRY-001 (el caso, en ejecución) y PRY-002 (ejemplo, en cotización). |
| `cotizaciones` | COT-001 (el caso: 120 m, 4", 6 días, con materiales) con sus 13 líneas y su `ejecucion` (gasto real). COT-002 de ejemplo sin ejecución. |

**Detalle importante:** todos los números van **entre comillas** (`"precio_unitario": "450000"`). Así llegan a `Decimal` sin pasar por `float` y no se pierde precisión.

Cada línea de cotización tiene esta forma:

```json
{ "item": "ayudante", "regla": "por_dia", "factor": "3", "nota": "3 personas × días" }
```

- `item`: referencia al catálogo (no el precio).
- `regla`: cómo se calcula la cantidad (ver [reglas](#las-5-reglas-de-cantidad)).
- `factor`: el número que usa la regla (aquí: 3 personas).

---

### 3.2 `db.py` — la base de datos

[backend/app/db.py](backend/app/db.py)

#### Rutas y configuración (líneas 17-18)

```python
RUTA_SEMILLA = Path(__file__).with_name("datos_semilla.json")
RUTA_DB = Path(os.environ.get("ETHOS_DB", Path(__file__).resolve().parent.parent / "ethos.db"))
```

- `Path(__file__)` es la ruta de `db.py`; `.with_name(...)` cambia el nombre del archivo → busca la semilla al lado.
- La BD queda en `backend/ethos.db`, salvo que exista la variable de entorno `ETHOS_DB` (útil para pruebas o despliegue).

#### El esquema (líneas 20-111)

Un texto SQL con `CREATE TABLE IF NOT EXISTS` (si ya existe, no hace nada). Tablas:

| Tabla | Clave primaria | Para qué | Detalles a notar |
|---|---|---|---|
| `rubros` | `codigo` | Agrupaciones de costo | `orden` define el orden en pantalla |
| `items_catalogo` | `codigo` | Insumos con precio | `rubro REFERENCES rubros(codigo)` (llave foránea). `vida_util_m` puede ser NULL. `actualizado_en` con valor por defecto `datetime('now')` |
| `parametros` | `clave` | % y umbrales | Patrón clave-valor: agregar un parámetro no requiere cambiar el esquema |
| `tipos_proyecto` | `codigo` | % de utilidad por tipo | |
| `consumo_combustible` | `diametro_pulg` | gal/m por diámetro | |
| `proyectos` | `codigo` | Carpetas de obra | `CHECK (estado IN (...))` y `CHECK (color IN (...))`: la BD rechaza valores inválidos |
| `cotizaciones` | `codigo` | Una actividad (metros, diámetro, días, tipo) | `proyecto ... ON DELETE CASCADE`: si se borra el proyecto, se borran sus cotizaciones |
| `lineas_cotizacion` | `id` autoincremental | Ítem + regla + factor | `CHECK (regla IN ('fija','por_dia',...))`, `orden` para mantener el orden |
| `ejecuciones` | `cotizacion` | Metros y días reales | Una por cotización (por eso la PK es la cotización) |
| `desgaste_real` | `(cotizacion, item)` | Uso real de la broca | PK compuesta: una fila por herramienta por cotización |
| `gastos_reales` | `(cotizacion, rubro)` | Gasto real escrito a mano por rubro | PK compuesta |

**¿Por qué los números se guardan como `TEXT`?** SQLite no tiene un tipo decimal exacto: `REAL` es coma flotante. Guardando `"0.45"` como texto y leyéndolo con `Decimal("0.45")` se conserva el valor exacto.

**`PRAGMA foreign_keys = ON`**: SQLite trae las llaves foráneas **desactivadas** por defecto. Hay que activarlas en cada conexión (por eso también aparece en `conectar`). Sin esto, `ON DELETE CASCADE` y `REFERENCES` no harían nada.

#### `TABLAS` (líneas 113-116)

Lista de tablas en el orden en que se pueden borrar sin violar llaves foráneas: primero las "hijas" (`desgaste_real`, `gastos_reales`…) y al final las "madres" (`rubros`).

#### `conectar` (líneas 119-123)

```python
con = sqlite3.connect(str(ruta or RUTA_DB), check_same_thread=False)
con.row_factory = sqlite3.Row
```

- `check_same_thread=False`: FastAPI puede atender peticiones en hilos distintos; SQLite por defecto prohíbe usar una conexión desde otro hilo. Esto lo permite (ver [puntos débiles](#10-puntos-débiles-y-cosas-que-podrían-preguntarte)).
- `row_factory = sqlite3.Row`: las filas se pueden leer por nombre (`row["precio_unitario"]`) en vez de por posición (`row[4]`).

#### `transaccion` (líneas 126-133)

```python
@contextmanager
def transaccion(con):
    try:
        yield con
        con.commit()
    except Exception:
        con.rollback()
        raise
```

Un *context manager*: se usa con `with db.transaccion(con):`. Todo lo que pase dentro del `with` se confirma junto (`commit`) o, si algo falla, se deshace completo (`rollback`). **Garantiza que nunca quede la BD a medio actualizar** (p. ej., borradas las líneas viejas pero sin insertar las nuevas).

#### `cargar_semilla` (líneas 140-193)

1. Lee el JSON.
2. Dentro de una transacción, borra todas las tablas (`DELETE FROM` en el orden de `TABLAS`).
3. Inserta rubros, catálogo, parámetros, tipos, consumos y proyectos con `executemany` (una sentencia, muchas filas).
4. Para cada cotización inserta la cabecera, sus líneas (con `enumerate` para el `orden`) y, si tiene `ejecucion`, los metros/días reales y el gasto por rubro.

Detalles:
- `[{"vida_util_m": None, **i} for i in datos["catalogo"]]`: pone `vida_util_m = None` por defecto y luego lo sobrescribe si el ítem lo trae (el `**i` va después).
- Los parámetros con nombre (`:codigo`) se rellenan desde un diccionario; los `?` desde una tupla. **Nunca se pega texto del usuario dentro del SQL** → protege contra inyección SQL.

#### Migraciones (líneas 196-225)

El proyecto evolucionó: al principio no existían los proyectos ni la fecha de edición. Para no romper bases de datos viejas:

- `migrar`: si la tabla `cotizaciones` no tiene la columna `proyecto`, la agrega (`ALTER TABLE`), crea el primer proyecto de la semilla y asigna ahí todas las cotizaciones sueltas.
- `migrar_actualizacion`: si falta `actualizada_en`, la agrega y la rellena con la fecha de creación.
- `PRAGMA table_info(cotizaciones)` devuelve las columnas de la tabla: así se sabe si ya está migrada.

#### `tocar` (líneas 223-225)

Pone `actualizada_en = ahora` a una cotización. Se llama en cada endpoint que la modifica; alimenta "Editadas recientemente" en la pantalla de Proyectos.

#### `inicializar` (líneas 228-241)

Lo que pasa al arrancar:
1. Si ya existe la tabla `cotizaciones` (BD vieja), se asegura de que exista `proyectos` y migra.
2. Crea el esquema completo (lo que falte).
3. Migra la columna de fecha.
4. **Si no hay rubros** (BD nueva), carga la semilla.

---

### 3.3 `calculos.py` — el motor de cálculo

[backend/app/calculos.py](backend/app/calculos.py) — **el archivo más importante para la evaluación.**

#### Constantes y tipos de entrada (líneas 17-76)

```python
CIEN = Decimal(100)
CERO = Decimal(0)
```

Se definen una vez para no crear `Decimal(100)` en cada operación y para que el código se lea mejor.

**`Regla(str, Enum)`** (línea 26): las 5 formas de calcular una cantidad. Hereda de `str` para que `Regla.FIJA == "fija"` sea verdadero y se pueda guardar/leer de la BD como texto directamente.

**Dataclasses congeladas** (`@dataclass(frozen=True)`): `ItemPrecio`, `Linea`, `Actividad`, `PorcentajesAIU`, `Umbrales`. `frozen=True` las hace inmutables: una vez creadas no se pueden modificar. Esto evita errores tipo "alguien cambió el precio a mitad del cálculo".

| Clase | Campos | Representa |
|---|---|---|
| `ItemPrecio` | codigo, nombre, rubro, unidad, precio_unitario, vida_util_m | Un insumo del catálogo |
| `Linea` | item, regla, factor, nota | Una línea de la cotización |
| `Actividad` | metros, diametro_pulg, dias | Lo que se va a perforar |
| `PorcentajesAIU` | administracion, imprevistos, utilidad, iva | Los % a aplicar |
| `Umbrales` | verde, amarillo | Límites del semáforo |

**`ErrorCalculo(ValueError)`** (línea 75): error propio para datos incompletos (p. ej., diámetro sin consumo registrado). `main.py` lo convierte en una respuesta HTTP 422 con el mensaje.

#### Salidas del Nivel 1 (líneas 84-111)

- `LineaCalculada`: la línea ya resuelta, con `cantidad`, `subtotal` y `detalle` (texto tipo "120 m × 0,45 gal/m (4")").
- `Cotizacion`: todas las líneas, subtotales por rubro, CD, A, I, U, IVA, total, los % usados y los galones/m del diámetro.

#### `_fmt` (líneas 113-116)

```python
s = f"{n.normalize():f}"
return s.replace(".", ",")
```

Convierte `Decimal("6.00")` en `"6"` (`normalize` quita ceros sobrantes; `:f` evita notación científica como `6E+1`) y usa coma decimal colombiana. Solo se usa para los textos explicativos.

#### Las 5 reglas de cantidad

`cantidad_linea` (líneas 119-143) usa `match/case` (Python 3.10+). Devuelve la cantidad **y** una explicación legible.

| Regla | Fórmula | Ejemplo del caso | Resultado |
|---|---|---|---|
| `FIJA` | `factor` | Cemento: 60 | 60 bultos |
| `POR_DIA` | `factor × días` | Ayudantes: 3 × 6 | 18 jornales |
| `POR_METRO` | `factor × metros` | Barra: 1 × 120 | 120 m |
| `DESGASTE` | `factor × metros ÷ vida útil` | Broca: 1 × 120 ÷ 1000 | 0,12 brocas |
| `COMBUSTIBLE` | `factor × metros × gal/m del diámetro` | ACPM: 1 × 120 × 0,45 | 54 galones |

Validaciones dentro de la función:
- `DESGASTE` sin vida útil o con vida ≤ 0 → `ErrorCalculo` (evita dividir por cero).
- `COMBUSTIBLE` con un diámetro que no está en la tabla → `ErrorCalculo` con mensaje claro.
- Si llegara una regla desconocida → `ErrorCalculo` (línea 143; en la práctica no pasa porque la BD tiene un `CHECK`).

**Por qué es buena idea:** la cotización no guarda "54 galones" sino "regla combustible, factor 1". Si cambias los metros o el diámetro, la cantidad se recalcula sola. Por eso el cambio en vivo "pásalo a 6 pulgadas" funciona sin tocar nada más.

#### `calcular_cotizacion` (líneas 146-194) — Nivel 1

```python
subtotales = {r: CERO for r in rubros}          # todos los rubros arrancan en 0
for linea in lineas:
    cantidad, detalle = cantidad_linea(...)
    subtotal = cantidad * linea.item.precio_unitario
    subtotales[linea.item.rubro] += subtotal      # se acumula en su rubro
    ...
cd  = sum(subtotales.values(), CERO)              # costos directos
a   = cd * administracion / 100
i   = cd * imprevistos   / 100
u   = cd * utilidad      / 100
iva = u  * iva           / 100                    # IVA SOLO sobre la utilidad
total = cd + a + i + u + iva
```

Puntos clave:
- `subtotales` se inicializa con **todos** los rubros (aunque no tengan líneas) para que un rubro vacío aparezca con $0.
- `sum(..., CERO)`: el segundo argumento es el valor inicial. Sin él, `sum` empezaría en el entero `0`; funciona, pero así se garantiza que el resultado es `Decimal`.
- **IVA sobre la utilidad**: es el régimen AIU colombiano para contratos de construcción. Es la regla que más se presta a error; tenla clara.
- A, I y U se calculan sobre **CD**, no en cascada.

#### Semáforo (líneas 202-214)

```python
if desviacion_pct <= umbrales.verde:    return VERDE      # ≤ 0 %
if desviacion_pct <= umbrales.amarillo: return AMARILLO   # (0 %, 10 %]
return ROJO                                               # > 10 %
```

- Exactamente 0 % → verde. Exactamente 10 % → amarillo. 10,01 % → rojo. Esto está probado en [test_limites_del_semaforo](backend/tests/test_calculos.py#L138).
- Los límites vienen como argumento (de la tabla `parametros`), no escritos en el código.

#### `desgaste_real` (líneas 217-229) — extensión del Nivel 2

```python
cantidad = max(factor * metros_usados / vida_util_m, Decimal(bajas))
return cantidad * precio
```

Costo real de la broca: la fracción de vida consumida, **pero nunca menos** que el número de brocas dañadas/perdidas (cada una se cobra completa).
- 120 m, 0 bajas → max(0,12; 0) = 0,12 → $288.000
- 120 m, 1 baja → max(0,12; 1) = 1 → $2.400.000
- 1.500 m, 1 baja → max(1,5; 1) = 1,5 → $3.600.000

#### `desviacion_pct` (líneas 232-235)

```python
if presupuestado == 0:
    return CERO if real == 0 else CIEN
return (real - presupuestado) / presupuestado * CIEN
```

Caso borde: si no se presupuestó nada en un rubro, no se puede dividir por cero. Si tampoco se gastó → 0 %; si se gastó algo → se considera 100 % (rojo).

#### `calcular_control` (líneas 277-344) — Nivel 2

Paso a paso:

1. **Por rubro** (líneas 291-297): para cada rubro presupuestado, busca el gasto real (0 si no hay), calcula la desviación y el semáforo.
2. **Totales** (líneas 299-302): `sobrecosto = real_total − CD presupuestado`. Es **neto**: el ahorro en materiales (−$150.000) compensa parte de los excesos.
3. **Regla imprevistos → utilidad** (líneas 304-308):
   ```python
   excedente          = max(sobrecosto, 0)                 # si hubo ahorro, 0
   imprevistos_usados = min(excedente, imprevistos)        # primero se gastan los imprevistos
   exceso             = max(excedente - imprevistos, 0)    # lo que no alcanzaron a cubrir
   utilidad_real      = utilidad - exceso                  # el resto sale de la utilidad
   ```
4. **Rendimiento** (líneas 310-314): metros/día planeados vs. reales. Valida que los días sean > 0.
5. **Semáforo del rendimiento con lógica invertida** (línea 341): `semaforo(-rend_dev, umbrales)`. En costos, desviación positiva es mala; en rendimiento, desviación **negativa** es mala (menos metros por día). Al cambiarle el signo se reutiliza la misma función: −14,29 % → se evalúa 14,29 → rojo.
6. **Conteo de semáforos** (líneas 316-318): cuántos rubros hay en cada color (para el KPI y las alertas).

---

### 3.4 `servicio.py` — el puente entre BD y motor

[backend/app/servicio.py](backend/app/servicio.py)

`D = Decimal` (línea 16) es solo un alias corto.

#### Lectura de datos maestros (líneas 24-79)

| Función | Devuelve |
|---|---|
| `rubros(con)` | Lista de rubros ordenados |
| `parametros(con)` | `{"pct_iva": Decimal("19"), ...}` |
| `consumo_combustible(con)` | `{Decimal("4"): Decimal("0.45"), ...}` (la clave es `Decimal` para que `4` y `4.0` coincidan) |
| `umbrales(con)` | Objeto `Umbrales` a partir de los parámetros |
| `_item(row)` | Convierte una fila de `items_catalogo` en `ItemPrecio` |
| `fila_cotizacion(con, codigo)` | La cotización con el nombre y % del tipo y el nombre del proyecto (JOIN). Si no existe → `NoEncontrado` (404) |
| `actividad(row)` | Objeto `Actividad` |
| `lineas(con, codigo)` | Las líneas con los datos del ítem del catálogo (JOIN), en orden |

**El JOIN de `lineas`** (línea 74) es la clave de "una sola fuente de precios": el precio sale **siempre** de `items_catalogo` en el momento del cálculo.

#### `calcular` (líneas 87-103)

Junta todo: lee la cotización, los parámetros, arma `PorcentajesAIU` (la utilidad viene del **tipo de proyecto** de la cotización; el resto de `parametros`) y llama a `calc.calcular_cotizacion`.

#### `desgaste` (líneas 106-128)

Para cada línea con regla `DESGASTE` y vida útil, devuelve lo presupuestado y, si existe un registro en `desgaste_real`, el costo real calculado con `calc.desgaste_real`.

#### `calcular_control` (líneas 131-147)

1. Calcula la cotización.
2. Si no hay ejecución registrada → devuelve `None` como control.
3. Lee el gasto real escrito a mano por rubro.
4. **Le suma el desgaste real de las herramientas registradas a su rubro** (líneas 141-143). Así la broca usada se suma al rubro Equipos sin que el usuario tenga que hacerlo a mano.
5. Llama a `calc.calcular_control`.

#### Serialización (líneas 155-284)

```python
def dinero(x): return float(x.quantize(D("0.01"), rounding=ROUND_HALF_UP))
def num(x, decimales=4): return float(x.quantize(D(1).scaleb(-decimales), rounding=ROUND_HALF_UP))
```

- `quantize(D("0.01"))` redondea a 2 decimales (centavos).
- `D(1).scaleb(-4)` = `0.0001` → redondea a 4 decimales.
- `ROUND_HALF_UP`: 0,5 sube (el redondeo "de colegio"). Python por defecto usa `ROUND_HALF_EVEN` (redondeo bancario), que a veces baja; aquí se fija explícito.
- Recién aquí se pasa a `float`, porque JSON no tiene tipo decimal. **Todo el cálculo previo fue exacto.**

`serializar_cotizacion` arma el JSON de una cotización: datos, líneas, rubros con su participación %, porcentajes, totales y `precio_por_metro`.

`serializar_control` arma el JSON del control: la cotización, los gastos manuales, el desgaste (con `metros_presupuestados` y `vida_consumida_pct`) y, si existe, el bloque `control` con rubros, totales, imprevistos, utilidad y rendimiento.

#### `resumen_proyecto` (líneas 299-366)

Recorre todas las cotizaciones de un proyecto y **suma**: total, CD, utilidad, presupuesto por rubro; y de las que tienen ejecución: real, sobrecosto, utilidades y rojos. Si una cotización no se puede calcular (`ErrorCalculo`), la incluye con su error en vez de romper todo el proyecto. Con `detalle=True` agrega las actividades completas y el consolidado por rubro (lo usa el Resumen del proyecto).

---

### 3.5 `main.py` — la API HTTP

[backend/app/main.py](backend/app/main.py)

#### Creación de la app y CORS (líneas 22-28)

```python
app = FastAPI(title="Ethos IA · Cotizador y control de obra", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", ...], ...)
```

**CORS**: el navegador bloquea por seguridad que una página de un origen (puerto 5173, Vite) llame a otro (puerto 8000). Este middleware le dice al navegador "permite a 5173". En producción no hace falta porque el backend sirve el frontend desde el mismo origen.

#### Conexión compartida e inyección de dependencias (líneas 30-41)

```python
_conexion = None
def get_con():
    global _conexion
    if _conexion is None:
        _conexion = db.conectar()
        db.inicializar(_conexion)
    return _conexion

Con = Annotated[sqlite3.Connection, Depends(get_con)]
```

- La primera petición crea la conexión e inicializa la BD; las siguientes reutilizan la misma (patrón *singleton perezoso*).
- `Depends(get_con)`: **inyección de dependencias** de FastAPI. Cuando un endpoint declara `con: Con`, FastAPI llama a `get_con()` y le pasa el resultado.
- **Ventaja para las pruebas**: `app.dependency_overrides[get_con] = lambda: con_de_prueba` cambia la BD real por una temporal sin tocar el código.

#### Tipos con validación (líneas 43-45 y 90)

```python
NoNegativo = Annotated[Decimal, Field(ge=0)]       # ≥ 0
Positivo   = Annotated[Decimal, Field(gt=0)]       # > 0
Porcentaje = Annotated[Decimal, Field(ge=0, le=100)]
Nombre     = Annotated[str, Field(min_length=2, max_length=80)]
```

Se reutilizan en los modelos. Si alguien envía un precio negativo o un IVA de 150 %, FastAPI responde **422** antes de ejecutar el endpoint.

#### Manejadores de errores (líneas 48-55)

- `NoEncontrado` (de `servicio`) → HTTP **404**.
- `ErrorCalculo` (del motor) → HTTP **422**.

Así el motor y el servicio lanzan errores "de negocio" sin saber nada de HTTP; `main.py` los traduce.

#### Funciones auxiliares

| Función | Qué hace |
|---|---|
| `_existe` (58) | Si no existe la fila → `HTTPException(404)` |
| `_codigo_desde` (74) | "Señalización vial" → `senalizacion_vial`. `unicodedata.normalize("NFKD")` separa la tilde de la letra, `encode("ascii","ignore")` la elimina, la regex cambia todo lo que no sea letra/número por `_`. Si ya existe, agrega `_2`, `_3`… |
| `_nombre_libre` (84) | Evita dos rubros/tipos con el mismo nombre (sin importar mayúsculas) → **409 Conflict** |
| `_clave_diametro` (345) | Busca un diámetro comparando como `Decimal` (así `4`, `4.0` y `"4"` son el mismo) y devuelve el texto exacto guardado |
| `_siguiente` (471) | Siguiente código: mira los números al final de `COT-001`, `COT-002`… y devuelve `COT-003` con 3 dígitos (`:03d`) |
| `_copiar_cotizacion` (477) | Crea una cotización nueva copiando las líneas de otra con un `INSERT ... SELECT` (copia directa en SQL) |
| `_crear_actividad` (552) | Valida tipo y diámetro; usa como plantilla la indicada o la primera cotización; si no hay ninguna (cartera vacía), usa `_crear_desde_semilla` |
| `_crear_desde_semilla` (566) | Toma las líneas de COT-001 del JSON, **solo con los ítems que siguen en el catálogo** |
| `_linea_desgaste` (682) | Verifica que el ítem sea una herramienta con regla `desgaste` en esa cotización |

#### Tabla de endpoints

**Datos maestros**

| Método | Ruta | Qué hace | Protecciones |
|---|---|---|---|
| GET | `/api/rubros` | Lista rubros + cuántos ítems tiene cada uno | |
| POST | `/api/rubros` | Crea rubro (código automático, al final del orden) | Nombre único (409) |
| PATCH | `/api/rubros/{codigo}` | Renombra | Nombre único |
| PUT | `/api/rubros/orden` | Reordena | Debe incluir **todos** los rubros una sola vez (422) |
| DELETE | `/api/rubros/{codigo}` | Borra | No si tiene ítems, no si tiene gasto real ≠ 0, no si es el último (409) |
| GET | `/api/catalogo` | Lista insumos + en cuántas líneas se usan | |
| PUT | `/api/catalogo/{codigo}` | Cambia precio y vida útil | Precio > 0. `COALESCE(?, vida_util_m)`: si no envías vida útil, conserva la actual |
| PATCH | `/api/catalogo/{codigo}` | Renombra, cambia unidad o mueve de rubro | Rubro destino debe existir |
| DELETE | `/api/catalogo/{codigo}` | Borra ítem | No si se usa en alguna cotización |
| POST | `/api/catalogo` | Crea ítem | Código `^[a-z0-9_]+$`; duplicado → 409 (captura `IntegrityError`) |
| GET/PUT | `/api/parametros[/{clave}]` | Lista / cambia un % o umbral | 0-100; umbral verde ≤ amarillo |
| GET/POST/PUT/PATCH/DELETE | `/api/tipos-proyecto...` | CRUD de tipos | No borrar si lo usa una cotización o si es el último |
| GET/PUT/DELETE | `/api/combustible...` | Lista / crea-o-actualiza / borra diámetro | No borrar si una cotización lo usa |

**Cotizaciones (Nivel 1)**

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/cotizaciones?proyecto=` | Lista con total, semáforo y última edición (filtro opcional por proyecto) |
| GET | `/api/cotizaciones/{codigo}` | Cotización completa calculada |
| PATCH | `/api/cotizaciones/{codigo}` | Cambia metros, diámetro, días, tipo, nombre o cliente → **devuelve la cotización recalculada** |
| PUT | `/api/cotizaciones/{codigo}/lineas` | Reemplaza todas las líneas (borra e inserta en una transacción) |
| POST | `/api/cotizaciones/{codigo}/duplicar` | Copia en el mismo proyecto con "(copia)" |
| DELETE | `/api/cotizaciones/{codigo}` | Borra (no si es la última del proyecto) |

**Proyectos**

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/proyectos` | Lista con consolidados |
| GET | `/api/proyectos/{codigo}` | Detalle con actividades y rubros |
| POST | `/api/proyectos` | Crea proyecto **con su primera cotización** (todo en una transacción) |
| POST | `/api/proyectos/{codigo}/actividades` | Agrega una cotización al proyecto |
| PATCH | `/api/proyectos/{codigo}` | Edita datos o etapa |
| DELETE | `/api/proyectos/{codigo}` | Borra el proyecto y sus cotizaciones |

**Control (Nivel 2)**

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/cotizaciones/{codigo}/control` | Control completo |
| PUT | `/api/cotizaciones/{codigo}/control` | Guarda metros/días reales y gasto por rubro. *Upsert* con `ON CONFLICT ... DO UPDATE` |
| PUT | `/api/cotizaciones/{codigo}/desgaste/{item}` | Registra metros usados y bajas de la broca |
| DELETE | `/api/cotizaciones/{codigo}/desgaste/{item}` | Quita el registro |

**Utilidades**

| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/api/restaurar` | Recarga la semilla (vuelve al caso original) |
| GET | `/api/salud` | `{"estado": "ok"}` (para comprobar que el servidor vive) |

#### Patrones que vale la pena entender

**1. PATCH con campos opcionales** (líneas 430-446):

```python
datos = cambio.model_dump(exclude_none=True)    # solo los campos enviados
sets = ", ".join(f"{k} = ?" for k in datos)     # "metros = ?, dias = ?"
con.execute(f"UPDATE cotizaciones SET {sets} WHERE codigo = ?", [...valores, codigo])
```

Arma el `UPDATE` solo con lo que llegó. **¿Es inyección SQL?** No: los nombres de columna (`k`) vienen de los campos del modelo Pydantic (fijos en el código), no del usuario; los valores van con `?`.

**2. Upsert** (líneas 663-667):

```sql
INSERT INTO ejecuciones (...) VALUES (?, ?, ?)
ON CONFLICT(cotizacion) DO UPDATE SET metros_reales = excluded.metros_reales, ...
```

"Inserta; si ya existe una fila con esa cotización, actualízala". `excluded` se refiere a los valores que se intentaron insertar.

**3. Endpoints que devuelven el resultado recalculado**: casi todos los cambios responden con el objeto completo recalculado. Así el frontend actualiza la pantalla con una sola petición.

#### Servir el frontend compilado (líneas 729-743)

```python
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{ruta:path}", include_in_schema=False)
    def spa(ruta: str): ...
```

- Si existe `frontend/dist` (tras `npm run build`), el mismo servidor entrega la interfaz: **una sola URL** (`localhost:8000`).
- `/{ruta:path}` atrapa cualquier ruta. Se declara **al final** para que las rutas `/api/...` se evalúen antes.
- Si piden un archivo que existe (p. ej. `favicon.svg`), lo devuelve. **`DIST in archivo.resolve().parents`** evita *path traversal* (que alguien pida `../../backend/ethos.db`).
- Si no, devuelve `index.html` → React Router decide qué pantalla mostrar (así funciona recargar en `/control`).
- `index.html` se sirve con `Cache-Control: no-cache` para que cada compilación nueva se vea al recargar; los archivos de `/assets` llevan un hash en el nombre y pueden cachearse.

---

### 3.6 Pruebas (`backend/tests/`)

[pytest.ini](backend/pytest.ini): `testpaths = tests` (dónde buscar) y `pythonpath = .` (para que `from app import ...` funcione).

#### La fixture común (en cada archivo)

```python
@pytest.fixture()
def cliente(tmp_path):
    con = db.conectar(tmp_path / "prueba.db")    # BD temporal nueva
    db.inicializar(con)                          # con la semilla
    main.app.dependency_overrides[main.get_con] = lambda: con
    yield TestClient(main.app)                   # la prueba corre aquí
    main.app.dependency_overrides.clear()        # limpieza
    con.close()
```

- `tmp_path`: fixture de pytest que da una carpeta temporal **distinta para cada prueba**. Cada prueba arranca con el caso original y no afecta a las demás ni a tu `ethos.db`.
- `TestClient`: hace peticiones HTTP a la app en memoria (`cliente.get("/api/...")`).
- Lo que va después del `yield` se ejecuta al terminar la prueba, aunque falle.

#### Qué prueba cada archivo

| Archivo | Prueba | Ejemplo |
|---|---|---|
| [test_calculos.py](backend/tests/test_calculos.py) | **La clave del caso**: subtotales por rubro, broca 0,12, AIU, IVA 462.406,80, total 26.219.276,80; diámetros 3/4/6 con `parametrize`; tipos de proyecto; propagación de precio; diámetro nuevo sin código; semáforo por rubro y en sus límites; sobrecosto; utilidad real; rendimiento; imprevistos suficientes; restaurar; validaciones (precio −1 → 422, IVA 150 → 422, cotización inexistente → 404) | `test_aiu_iva_y_total` |
| [test_proyectos.py](backend/tests/test_proyectos.py) | Consolidado = cotización del caso; crear proyecto y actividades; duplicar conserva proyecto; borrar en cascada; cartera vacía y volver a empezar; **migración de una BD antigua** (recrea el esquema viejo y verifica que se actualiza sin perder datos); fecha de edición | `test_migracion_de_base_sin_proyectos` |
| [test_maestros.py](backend/tests/test_maestros.py) | Crear/renombrar/ordenar/borrar rubros, tipos e ítems; no se borra lo que está en uso; nombre repetido → 409 | `test_no_se_borra_un_rubro_con_items` |
| [test_desgaste.py](backend/tests/test_desgaste.py) | Fórmula de la broca (usada, dañada, más de una vida); registrar el uso suma al rubro y quitarlo lo devuelve; solo herramientas con vida útil | `test_formula_de_desgaste` |

`@pytest.mark.parametrize` corre la misma prueba con varios datos:

```python
@pytest.mark.parametrize(("diametro", "combustible", "total"),
    [(3, 594_000, 25_835_315.20), (4, 891_000, 26_219_276.80), (6, 1_386_000, 26_859_212.80)])
```

Los guiones bajos en `594_000` son solo separadores visuales de Python.

Ejecutar: `cd backend` y `.venv/Scripts/python -m pytest -q`.

---

## 4. Frontend (React + TypeScript)

### 4.1 Configuración y arranque

#### [index.html](frontend/index.html) — la pantalla de carga

- El cargador animado (logo que se dibuja, texto, barra) está **en el HTML y CSS puro, no en React**, para que aparezca en el primer pintado, antes de que llegue el JavaScript.
- **Truco del trazo**: cada `<path>` tiene `pathLength="1"`, `stroke-dasharray: 1` y `stroke-dashoffset: 1` → el trazo está "escondido". La animación lleva `stroke-dashoffset` a 0 y la línea se dibuja.
- Variables CSS por trazo (`--w` espera, `--d` duración) para escalonar.
- `@media (prefers-reduced-motion: reduce)`: si el usuario pidió menos animaciones en su sistema, se acortan.
- Un `<script>` retira el cargador a los 4,5 s y lo elimina del DOM medio segundo después.
- `<div id="root">` es donde React monta la aplicación; `<script type="module" src="/src/main.tsx">` la carga.

#### [vite.config.ts](frontend/vite.config.ts)

```ts
server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8000' } }
```

En desarrollo, el frontend corre en 5173 y el backend en 8000. El **proxy** reenvía `/api/...` al backend, así el código usa siempre rutas relativas (`/api/...`) y funciona igual en desarrollo y en producción.

#### TypeScript: [tsconfig.json](frontend/tsconfig.json), [tsconfig.app.json](frontend/tsconfig.app.json), [tsconfig.node.json](frontend/tsconfig.node.json)

- `tsconfig.json` solo referencia los otros dos (*project references*).
- `tsconfig.app.json`: el código de `src/` (navegador, JSX con `react-jsx`).
- `tsconfig.node.json`: `vite.config.ts` (Node).
- `noEmit: true`: TypeScript **solo revisa tipos**; quien compila es Vite.
- `noUnusedLocals`, `noUnusedParameters`: error si dejas variables sin usar.
- `verbatimModuleSyntax`: obliga a escribir `import type { X }` para tipos (por eso ves `type` dentro de los imports).

#### [package.json](frontend/package.json) — scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en caliente |
| `npm run build` | `tsc -b` (revisa tipos) y `vite build` (genera `dist/`) |
| `npm run lint` | oxlint |
| `npm run preview` | Sirve `dist/` para probarlo |

#### [main.tsx](frontend/src/main.tsx) — punto de entrada

```tsx
<StrictMode>
  <BrowserRouter>
    <EstadoProvider>
      <Routes>
        <Route element={<Layout />}>           {/* ruta "envoltura" sin path */}
          <Route index element={<ResumenProyecto />} />      {/* "/" */}
          <Route path="cotizacion" element={<Cotizador />} />
          ...
          <Route path="proyectos/:codigo" element={<AbrirProyecto />} />
          <Route path="*" element={<ResumenProyecto />} />   {/* cualquier otra */}
        </Route>
      </Routes>
    </EstadoProvider>
  </BrowserRouter>
</StrictMode>
```

- **Orden de los proveedores**: `BrowserRouter` por fuera porque `EstadoProvider` y todo lo demás necesitan el router.
- **Ruta anidada con `Layout`**: `Layout` dibuja la barra lateral y el menú, y en medio pone `<Outlet />`, que es donde React Router coloca la página que toque.
- `:codigo` es un parámetro de URL que `AbrirProyecto` lee con `useParams()`.
- Los CSS se importan aquí una vez y aplican a toda la app.
- `StrictMode`: en desarrollo, React ejecuta dos veces ciertos efectos para detectar errores. No afecta a producción.

---

### 4.2 `lib/` — la lógica del cliente

#### [lib/api.ts](frontend/src/lib/api.ts) — cliente HTTP

**Tipos (líneas 4-223):** interfaces de TypeScript que **reflejan exactamente** el JSON que devuelve el backend (`Cotizacion`, `ControlObra`, `ProyectoResumen`…). Si el backend cambiara un campo, TypeScript avisaría en los usos.

- `Regla = 'fija' | 'por_dia' | ...`: tipo unión de textos; TypeScript solo acepta esos valores.
- `ProyectoDetalle extends Omit<ProyectoResumen, 'actividades'>`: copia todos los campos excepto `actividades`, que redefine con más detalle.
- `Partial<X>`: todos los campos de X opcionales (para los PATCH).

**`TONO_ETAPA` y `colorPorEtapa` (líneas 155-156):** el color de la carpeta lo define la etapa (azul = en cotización, ocre = en ejecución, verde = terminado). Se aplica al recibir proyectos, sin importar el color guardado.

**`pedir<T>` (líneas 226-246)** — la función que hacen todas las llamadas:

```ts
try { res = await fetch(`/api${ruta}`, {...}) }
catch { throw new ApiError('No hay conexión con el servidor...') }   // red caída
if (!res.ok) {
  // usa el mensaje "detail" del backend si es texto;
  // si es una lista (errores de validación de Pydantic), un mensaje genérico
  throw new ApiError(mensaje)
}
return res.json()
```

- Es genérica (`<T>`): `pedir<Cotizacion>(...)` devuelve una promesa de `Cotizacion`.
- Traduce los errores HTTP a mensajes en español que luego se muestran en un *toast*.

**El objeto `api` (líneas 250-310):** una función por endpoint. Ejemplo: `api.actualizarCotizacion(codigo, { diametro_pulg: 6 })` → `PATCH /api/cotizaciones/COT-001` con el JSON.

#### [lib/estado.tsx](frontend/src/lib/estado.tsx) — estado global

Usa **React Context** para que cualquier componente acceda a datos compartidos sin pasarlos por props.

| Campo | Qué es |
|---|---|
| `codigo` | Cotización activa. Se guarda en `localStorage` (`ethos.cotizacion`) para recordarla al recargar |
| `cotizaciones` | Las cotizaciones **del proyecto activo** |
| `proyecto` / `proyectos` | Proyecto activo / todos |
| `setProyecto(codigo, actividad?)` | Cambia de proyecto y abre su primera cotización (o la indicada); muestra un aviso |
| `version` / `refrescar()` | **Patrón clave (ver abajo)** |
| `vacio` | Ya cargó y no hay proyectos |
| `avisar(texto, error?)` | Muestra un toast (2,6 s; 5 s si es error) |

**El patrón `version` (el corazón de la sincronización):**

```ts
const [version, setVersion] = useState(0)
const refrescar = useCallback(() => setVersion(v => v + 1), [])
```

Cada vez que algo cambia en el servidor, la pantalla llama a `refrescar()`. El número `version` sube, y **todos** los `useEffect` que dependen de `version` vuelven a pedir sus datos. Ejemplo: cambias un precio en el Catálogo → `refrescar()` → la lista de cotizaciones, las alertas y cualquier pantalla abierta se recargan con los totales nuevos.

**Proyecto activo derivado** (líneas 63-68): no se guarda aparte; se **calcula** a partir de la cotización activa (`todas.find(c => c.codigo === codigo)?.proyecto`). Así nunca puede haber un proyecto activo que no corresponda a la cotización activa.

**`useMemo` en `valor`** (línea 80): el objeto del contexto solo se recrea si cambia alguno de sus campos. Sin esto, cada render crearía un objeto nuevo y **todos** los consumidores se volverían a renderizar.

**Toasts** (líneas 88-95): se pintan dentro del proveedor, en una zona con `role="status" aria-live="polite"` (los lectores de pantalla los anuncian).

**`useDatos<T>(cargar, deps)`** (líneas 107-122) — el hook que usan todas las páginas:

```ts
useEffect(() => {
  let vivo = true
  cargar().then(d => { if (vivo) setDatos(d) }).catch(...)
  return () => { vivo = false }      // limpieza
}, [version, ...deps])
```

- Recarga cuando cambia `version` o las dependencias (p. ej. `[codigo]`).
- **La bandera `vivo` evita una condición de carrera**: si cambias rápido de COT-001 a COT-002, la respuesta de COT-001 podría llegar después y pisar a la de COT-002. La función de limpieza marca la petición vieja como "no viva" y su resultado se ignora.
- Devuelve `setDatos` para que la página pueda poner directamente la respuesta de un PUT/PATCH sin pedir de nuevo.

#### [lib/alertas.tsx](frontend/src/lib/alertas.tsx) — centro de alertas

Otro contexto. Cada vez que cambia `version`:
1. Pide proyectos y cotizaciones; luego, **en paralelo** (`Promise.all`), el control de cada cotización ejecutada.
2. Genera alertas:

| Tipo | Cuándo | Gravedad |
|---|---|---|
| `error` | La cotización no se pudo calcular | crítica |
| `rubro` | Rubro en amarillo o rojo | rojo → crítica · amarillo → advertencia |
| `imprevistos` | El sobrecosto superó los imprevistos | crítica |
| `utilidad` | Se perdió utilidad | > 10 % → crítica · si no, advertencia |
| `rendimiento` | Rendimiento no verde | según el color |
| `sin_gasto` | Proyecto en ejecución sin gasto registrado | info |
| `etapa` | Tiene gasto real pero sigue "En cotización" | info |

3. Ordena por gravedad y, dentro de la misma, por `peso` (p. ej., la desviación %).
4. **Id estable** (`rubro:COT-001:mano_obra:rojo`): permite recordar en `localStorage` cuáles ya se leyeron. Si el rubro pasa de amarillo a rojo, el id cambia y vuelve a aparecer como nueva.
5. Compara con las alertas previas (`useRef`): si aparece una **crítica nueva**, muestra un toast.

#### [lib/formato.ts](frontend/src/lib/formato.ts) — formato colombiano

| Función | Ejemplo |
|---|---|
| `pesos(n)` | `$ 26.219.277` |
| `pesosExactos(n)` | `$ 26.219.276,80` |
| `pesosCortos(n)` | `$ 26,2 M`, `$ 450 mil` |
| `pct(n)` / `pctSigno(n)` | `5,58 %` / `+8,10 %`, `−2,00 %` |
| `haceCuanto(fecha)` | `hace 12 min`, `ayer`, `hace 5 días` |
| `fechaSqlite(s)` | Convierte `"2026-12-02 10:00:00"` (UTC de SQLite) a `Date` agregando `T` y `Z` |

`Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' })` es la API del navegador que pone puntos de miles y coma decimal. El `.replace(/\s/g, ' ')` cambia el espacio especial que mete `Intl` por uno normal.

**`pesosEnVivo` (líneas 52-57)** — pone los puntos mientras escribes:

```ts
const limpio = t.replace(/[^\d,]/g, '')                       // solo dígitos y coma
const [ent, ...dec] = limpio.split(',')                        // parte entera y decimales
const entero = ent.replace(/^0+(?=\d)/, '')                    // quita ceros a la izquierda
                  .replace(/\B(?=(\d{3})+(?!\d))/g, '.')       // punto cada 3 dígitos
```

La última regex es la clásica para miles: `\B` = no al inicio de palabra; `(?=(\d{3})+(?!\d))` = "detrás de este punto quedan grupos exactos de 3 dígitos hasta el final".

**`escribirPesos` (líneas 66-76)**: al insertar puntos, el cursor saltaría al final. Esta función cuenta cuántos dígitos había a la derecha del cursor y, en el siguiente cuadro (`requestAnimationFrame`), lo recoloca en la misma posición lógica.

#### [lib/rutas.ts](frontend/src/lib/rutas.ts) — definición del menú

- `RUTAS`: cada pantalla con su texto, ícono (de Lucide), descripción, grupo (`proyecto` o `empresa`) y secciones internas (anclas `#aiu`, `#paso-3`…).
- `PASOS_GUIA`: los 11 títulos de la guía (generan las anclas del menú).
- `rutaDe(pathname)`: qué ruta del menú corresponde a la URL actual.
- `posicionEnBarra(to)`: índice de la ruta y cuántos separadores de grupo tiene encima. Lo usa la **pastilla deslizante** de la barra lateral.

---

### 4.3 `components/` — piezas reutilizables

#### [Layout.tsx](frontend/src/components/Layout.tsx) — el marco de todas las páginas

- Envuelve todo en `AlertasProvider`.
- **Ctrl/Cmd + K** abre/cierra el menú (escucha `keydown` en `window` y lo quita en la limpieza del efecto).
- **Scroll a anclas** (líneas 27-41): al navegar a `/parametros#aiu`, la página puede no haber cargado todavía. Busca el elemento cada 60 ms (hasta 30 intentos), hace scroll suave y lo resalta 1,4 s.
- `restaurar()`: confirma, llama a la API, vuelve a COT-001, refresca y avisa.
- `<main key={pathname}>`: **cambiar la `key` hace que React desmonte y monte de nuevo** el `<main>` → se repite la animación de entrada en cada cambio de página.
- Si no hay proyectos (`vacio`) y estás en una página de proyecto, redirige a `/proyectos` con `<Navigate replace />`.
- La clase `app--tono-{color}` tiñe la interfaz con el color del proyecto activo; `app--menu` difumina la página cuando el menú está abierto.

#### [BarraLateral.tsx](frontend/src/components/BarraLateral.tsx) — barra estática de íconos

- Filas: logo, buscar, proyectos, secciones agrupadas, pie (alertas, restaurar, abrir menú). Están alineadas con las del menú expandido para que al abrirlo los íconos no se muevan.
- **Despliegue por hover** (líneas 30-50): si el mouse se queda 2 s encima, abre el menú. Usa `useRef` para el temporizador (no necesita re-render) y un `bloqueado` para que no se reabra al cerrarlo hasta que el cursor salga y vuelva a entrar. Solo con mouse (`pointerType === 'mouse'`) y no en móvil.
- **Pastilla deslizante** (líneas 53, 91-92): pasa `--i` y `--g` como variables CSS y el CSS calcula la posición:
  ```css
  transform: translateY(calc(var(--i) * var(--paso) + var(--g) * (var(--fila-grupo) + var(--item-gap))));
  transition: transform 560ms var(--ease-rebote);
  ```
  Al cambiar de página, la pastilla se desliza con rebote, todo con CSS.
- `NavLink` agrega la clase `active` a la ruta actual; `end={to === '/'}` evita que `/` esté activa en todas las rutas.
- La campana muestra el contador de no leídas; `key={sinLeer}` reinicia la animación de "sacudida" cuando el número cambia.

#### [MenuNavegacion.tsx](frontend/src/components/MenuNavegacion.tsx) — menú expandido de vidrio

- **Montado/saliendo** (líneas 26-38): para animar el cierre, el panel no se desmonta enseguida. Al cerrarse, pasa a `saliendo` (CSS anima la salida) y se desmonta a los 420 ms.
- Al abrir: pone el foco en el buscador, escucha Esc, **bloquea el scroll** de la página (`body.style.overflow = 'hidden'`) y, al cerrar, devuelve el foco al elemento anterior (accesibilidad).
- **Buscador** (líneas 85-96): filtra rutas y sus subsecciones; si solo coincide una subsección, la despliega. Enter abre el primer resultado.
- Las subsecciones de "Cotizador" son **dinámicas**: las cotizaciones del proyecto activo.
- Elegir una opción **navega sin cerrar el menú**; la pastilla (medida con `useLayoutEffect` y `offsetTop`) se desliza hasta la opción.
- **`useLayoutEffect` vs `useEffect`**: `useLayoutEffect` corre después de modificar el DOM pero **antes de pintar**; así la pastilla se mide y coloca sin parpadeo.
- Columna derecha con datos vivos: "Lectura de obra" (utilidad real, rendimiento y una matriz de colores por rubro), cambio rápido de proyecto y atajos.
- Escalonado de la animación: un contador `i` asigna `--i` a cada elemento y el CSS usa `animation-delay: calc(var(--i) * Xms)`.

#### [SelectorProyecto.tsx](frontend/src/components/SelectorProyecto.tsx)

Lo que **sí se usa** en otras pantallas:
- `ESTADOS`: textos de las etapas.
- `PuntoProyecto`: el punto de color del proyecto.
- `plural(n, uno, varios)`: "1 cotización" / "3 cotizaciones".

`Miga`, `MigaProyecto`, `ListaProyectos` y `MigaCotizacion` son selectores desplegables de proyecto/cotización con buscador y navegación por teclado (flechas + Enter). Usan el patrón **render prop**: `children` es una función que recibe `cerrar` (`{cerrar => <Lista ... onElegir={() => { ...; cerrar() }} />}`). **Ojo: ninguna pantalla los usa actualmente** (ver [puntos débiles](#10-puntos-débiles-y-cosas-que-podrían-preguntarte)).

#### [CabezaCotizacion.tsx](frontend/src/components/CabezaCotizacion.tsx)

Encabezado de Cotizador y Control: ruta "Proyectos › Proyecto › COT-001", tarjeta con el tipo (Cotización / Control de obra), título, descripción y dos pestañas (`NavLink`) para saltar entre ambas vistas de la misma cotización. Responde a la preferencia de que **siempre se vea en qué proyecto y cotización estás**.

#### [ui.tsx](frontend/src/components/ui.tsx) — componentes base

| Componente | Qué hace |
|---|---|
| `Card` | Tarjeta con título, subtítulo, acciones y tono |
| `PageHead` | Encabezado de página (eyebrow, título, descripción, acciones) |
| `Kpis` / `Kpi` | Fila de indicadores |
| `SemaforoBadge` | **Color + ícono + texto** ("En presupuesto", "Alerta", "Sobrecosto"). No depende solo del color → accesible para daltónicos |
| `Pills` | Selector segmentado con `role="radiogroup"`. Genérico `<T extends string \| number>` |
| `CampoNumero` | **El campo numérico de toda la app (ver abajo)** |
| `Contexto` | Tarjeta plegable con ilustración y explicación de ingeniería. Recuerda si la cerraste (`localStorage`) |
| `Cargando` | Esqueleto gris animado mientras llegan datos |
| `usePresencia(abierto, ms)` | Hook: mantiene montado un elemento mientras dura su animación de salida. Devuelve `[montado, saliendo]` |
| `Aparece` | Panel que se despliega hacia abajo con rebote y se pliega al cerrar (formularios) |

**`CampoNumero` en detalle** (líneas 119-198):
- Guarda **al salir del campo** (`onBlur`) o con **Enter** (que provoca el blur), no en cada tecla → no se envían peticiones mientras escribes.
- **Esc** deshace.
- Si `prefijo === '$'`, formatea con puntos mientras escribes (`escribirPesos`).
- Fuera de foco muestra separadores de miles; al enfocar, selecciona todo el texto.
- Valida (número finito, ≥ min, ≤ max); si no es válido, se marca en rojo (`aria-invalid`) y **no envía**.
- Si el valor no cambió, no envía.
- Si la API falla, vuelve al valor anterior.
- `useId()` genera un id único para unir `<label htmlFor>` con el `<input id>`.
- `useEffect(..., [valor])`: si el valor cambia desde fuera (p. ej. tras un recálculo), actualiza el texto.

#### [PanelAlertas.tsx](frontend/src/components/PanelAlertas.tsx)

Panel de la campana: pestañas "Sin leer" / "Todas", grupos por gravedad, ícono por tipo y "Marcar todo leído". Al hacer clic en una alerta: la marca leída, **activa su proyecto y cotización** y navega a la página indicada. Se cierra con Esc o clic fuera (excepto si el clic es en la propia campana, identificada con `data-campana`, para que no se cierre y reabra).

#### [FormProyecto.tsx](frontend/src/components/FormProyecto.tsx)

- `useOpciones()`: carga tipos, diámetros y cotizaciones (plantillas) para los `<select>`.
- `CamposActividad`: campos de una cotización nueva (nombre, metros, diámetro, días, tipo y "copiar ítems de…"). Se reutiliza en "Nuevo proyecto" y "Nueva cotización".
- `actividadValida`: validación en el cliente (nombre ≥ 2, números > 0).
- `FormNuevoProyecto`: formulario con `onSubmit` + `e.preventDefault()` (evita recargar la página), estado `enviando` para deshabilitar el botón y mostrar errores.
- `set = <K extends keyof X>(k: K, v: X[K]) => ...`: función genérica tipada; TypeScript comprueba que el valor corresponda al campo.

#### [BienvenidaVacia.tsx](frontend/src/components/BienvenidaVacia.tsx)

Modal que aparece solo si no hay proyectos. Usa **`createPortal(..., document.body)`**: lo renderiza directamente en `<body>` aunque el componente esté dentro de la página. Así no lo recortan `overflow` ni `z-index` de los contenedores. `role="dialog" aria-modal="true"`, foco en el botón principal, Esc para cerrar.

#### [Logo.tsx](frontend/src/components/Logo.tsx)

El logo redibujado en SVG (5 trazos y un círculo). Con `mono` usa `currentColor` (toma el color del texto).

#### [ilustraciones.tsx](frontend/src/components/ilustraciones.tsx)

11 ilustraciones SVG propias (`IlusTalud`, `IlusPerforacion`, `IlusBroca`, `IlusCombustible`, `IlusAnclaje`, `IlusCuadrilla`, `IlusCatalogo`, `IlusAIU`, `IlusControl`, `IlusRendimiento`, `IlusVisita`). Piezas reutilizables (`Svg`, `Etiqueta`, `Persona`) y una paleta `C`. **Varias reciben datos** y se dibujan según el caso: `IlusBroca` (metros, vida, diámetro), `IlusCombustible` (consumos y diámetro elegido), `IlusAIU` (los %), `IlusRendimiento` (días plan vs. real). Llevan `role="img"` y `<title>` para lectores de pantalla.

---

### 4.4 `pages/` — las pantallas

#### [Cotizador.tsx](frontend/src/pages/Cotizador.tsx) — Nivel 1

- Carga con `useDatos`: la cotización activa, tipos, consumos y catálogo.
- `guardar(fn, msg)`: patrón común → llama a la API, pone el resultado con `setDatos`, `refrescar()` para el resto de la app, toast. Si falla, avisa y **relanza** el error (`throw e`) para que `CampoNumero` revierta.
- **Cambiar metros/días/diámetro/tipo** → `api.actualizarCotizacion` → el backend devuelve la cotización recalculada.
- **Cambiar la cantidad de una línea** (`cambiarFactor`): envía **todas** las líneas con el factor nuevo en la elegida (`PUT .../lineas`).
- Solo son editables las reglas `fija`, `por_dia` y `por_metro`; `desgaste` y `combustible` muestran un candado (se calculan solas).
- **Cambiar el precio desde la cotización** (`cambiarPrecio`) actualiza **el catálogo** (no la cotización): coherente con "una sola fuente de precios".
- Tabla agrupada por rubro (`Fragment` con `key` para devolver varias filas por grupo).
- Columna derecha `position: sticky`: el resumen AIU queda visible al hacer scroll.
- `ComposicionPrecio`: barra apilada con el peso de CD, A, I, U e IVA sobre el total.

#### [Control.tsx](frontend/src/pages/Control.tsx) — Nivel 2

- Si no hay ejecución, usa los metros y días **planeados** como punto de partida.
- `guardar`: envía siempre metros, días y **todos** los gastos (los actuales + el cambiado) → el backend reemplaza la ejecución completa.
- `gastosActuales` usa `gastos_manuales` (lo escrito a mano, **sin** el desgaste) para no sumar la broca dos veces.
- `Herramienta`: registrar metros usados y bajas de la broca; muestra vida consumida, metros restantes y diferencia contra lo presupuestado.
- `KpisControl`: sobrecosto (o ahorro), utilidad real, rendimiento y conteo de semáforos.
- `CascadaUtilidad`: barras que muestran cuánto de los imprevistos se usó y cuánto de la utilidad quedó.
- `GraficoComparacion`: barras pareadas presupuestado vs. real, con *tooltip* al pasar el mouse **o al enfocar con teclado** (`tabIndex={0}`, `onFocus`), y `aria-label` con los valores.
- `Hallazgos`: "lectura de la obra" generada con reglas simples (días extra, rubros en rojo, mayor sobrecosto, ahorros, si alcanzaron los imprevistos).

#### [ProyectoDetalle.tsx](frontend/src/pages/ProyectoDetalle.tsx) — Resumen del proyecto (página de inicio `/`)

- `AbrirProyecto`: la ruta `/proyectos/PRY-002` activa ese proyecto y redirige a `/`.
- Cabecera tipo "carpeta abierta", **etapas** (en cotización → en ejecución → terminado) con botón de siguiente paso.
- Tabla de cotizaciones: clic abre el Cotizador; botones para Control, duplicar y borrar (deshabilitado si es la única). `e.stopPropagation()` evita que el clic en un botón también abra la fila.
- KPIs del proyecto, `Consolidado` por rubro (barras presupuestado vs. real) y contexto del caso.
- `/?nueva` abre directamente el formulario de nueva cotización.

#### [Proyectos.tsx](frontend/src/pages/Proyectos.tsx) — la cartera

- Pide proyectos y cotizaciones en paralelo.
- Filtro por etapa (`Pills`) y búsqueda (nombre, cliente, ubicación, código o nombre de cotización).
- **Carpetas**: cada proyecto dibujado como carpeta (SVG de la pestaña + "papeles"), con iniciales, etapa y alertas en rojo.
- "Editadas recientemente": las 8 últimas cotizaciones por `actualizada_en`; con búsqueda, las que coinciden.
- Vista en lista con presupuesto, gasto real, sobrecosto y última edición.
- `useMemo` en los filtros para no recalcular en cada render.
- `/proyectos?nuevo` abre el formulario; el modal de bienvenida solo si no hay proyectos.

#### [Catalogo.tsx](frontend/src/pages/Catalogo.tsx)

Tabla de insumos con precio y vida útil editables (`CampoNumero`), filtro por rubro, búsqueda y formulario `NuevoItem` (el código se genera del nombre: `normalize('NFD')` + quitar tildes, igual idea que en el backend). El aviso dice "todas las cotizaciones se recalcularon".

#### [Parametros.tsx](frontend/src/pages/Parametros.tsx)

- AIU e IVA (los parámetros que empiezan por `pct_`), utilidad por tipo, límites del semáforo (`umbral_`) y tabla de consumo por diámetro con alta y baja.
- `ejecutar(fn, recargar, msg)`: llama a la API, recarga solo esa sección y refresca la app.
- `id="aiu"`, `id="semaforo"`… son las anclas del menú.

#### [Maestros.tsx](frontend/src/pages/Maestros.tsx) — Rubros y tipos

- **Rubros**: lista a la izquierda, detalle a la derecha con sus ítems editables en la fila (nombre, unidad, precio, vida, mover a otro rubro, borrar), subir/bajar orden (intercambio con *destructuring*: `[orden[i], orden[i + d]] = [orden[i + d], orden[i]]`), renombrar y borrar (deshabilitado con explicación si tiene ítems o es el último).
- `FilaItem key={it.codigo + it.actualizado_en}`: cuando el ítem cambia en el servidor, la `key` cambia y la fila se reinicia con los valores nuevos.
- **Tipos de proyecto**: lista con renombrar, % editable (`Porcentaje`) y borrar si no está en uso.

#### [Guia.tsx](frontend/src/pages/Guia.tsx) — Guía de obra

11 pasos (del talud al rendimiento): quién lo hace, qué hace, ilustración y un enlace a dónde aparece en el sistema. Usa los datos de la cotización activa para que las ilustraciones reflejen el caso.

---

### 4.5 Estilos (CSS)

| Archivo | Contenido |
|---|---|
| [global.css](frontend/src/styles/global.css) | **Design system**: tokens (colores, tipografía, radios, sombras, curvas de animación), botones, tarjetas, tablas, badges, inputs, toasts, esqueletos, `Aparece`, responsive |
| [sidebar.css](frontend/src/styles/sidebar.css) | Barra lateral, pastilla deslizante, tooltips, versión móvil (barra inferior) |
| [menu.css](frontend/src/styles/menu.css) | Menú expandido de vidrio, animaciones de entrada/salida, difuminado de la página |
| [proyectos.css](frontend/src/styles/proyectos.css) | Selectores, popovers, etapas, consolidado, cabeceras de documento |
| [cartera.css](frontend/src/styles/cartera.css) | Pantalla Proyectos: carpetas, recientes, lista, modal de bienvenida |

**Convenciones y trucos:**

- **Variables CSS (tokens)** en `:root`: `--marca`, `--semaforo-rojo`, `--tono-lavanda`… Cambiar la paleta es cambiar unas pocas líneas. Los nombres internos de tono (`lavanda`, `rosa`, `amarillo`, `gris`) se conservaron, pero hoy significan azul, terracota, ocre y verde de la marca.
- **Nombres tipo BEM**: `bloque__elemento--modificador` (`carpeta__nombre`, `badge--rojo`) y estados con `is-` (`is-activo`, `is-saliendo`).
- **Efecto vidrio**: `backdrop-filter: blur(28px) saturate(150%)` difumina lo que hay detrás del panel. Como respaldo para navegadores sin soporte, `.app--menu > .main { filter: blur(7px) }` difumina la página misma.
- **Animar la altura de 0 a "auto"** (`Aparece`): no se puede animar `height: auto`, pero sí `grid-template-rows: 0fr → 1fr` con el hijo en `min-height: 0; overflow: hidden`.
- **Animaciones escalonadas** con `--i` por elemento y `animation-delay: calc(var(--i) * 40ms)`.
- **`prefers-reduced-motion`**: en cada archivo, si el usuario pide menos movimiento, las animaciones se reducen a ~1 ms.
- **Responsive**: `@media (max-width: 760px)` la barra lateral pasa a barra inferior y las grillas a una columna.

---

## 5. Conceptos de React que aparecen en el código

| Concepto | Qué es | Ejemplo en el código |
|---|---|---|
| **Componente** | Función que devuelve JSX (HTML dentro de JS) | Todo `components/` y `pages/` |
| **Props** | Parámetros de un componente | `<Kpi label="..." value="..." />` |
| **`useState`** | Estado local; cambiarlo vuelve a dibujar el componente | `const [filtro, setFiltro] = useState('todos')` |
| **Inicialización perezosa** | `useState(() => ...)` ejecuta la función solo la primera vez | `useState(() => localStorage.getItem(...))` en [estado.tsx](frontend/src/lib/estado.tsx#L29) |
| **Actualización funcional** | `setX(x => x + 1)` usa el valor más reciente | `setVersion(v => v + 1)` |
| **`useEffect`** | Código que corre después de pintar (pedir datos, escuchar eventos). Devuelve una función de **limpieza** | `useDatos`, atajos de teclado en `Layout` |
| **Array de dependencias** | El efecto se repite solo si cambia algo de la lista | `[version, ...deps]` |
| **`useLayoutEffect`** | Como `useEffect` pero antes de pintar (para medir el DOM) | Pastilla del menú |
| **`useRef`** | Valor que persiste entre renders **sin** provocar re-render; o referencia a un elemento del DOM | Temporizador del hover; `buscadorRef.current.focus()` |
| **`useMemo`** | Recuerda un valor calculado hasta que cambien sus dependencias | Filtros en `Proyectos`, valor del contexto |
| **`useCallback`** | Recuerda una función (misma identidad entre renders) | `refrescar`, `avisar`, `setCodigo` |
| **`useId`** | Id único y estable | `CampoNumero` |
| **Context** (`createContext` / `useContext`) | Datos compartidos sin pasar props por cada nivel | `EstadoProvider`, `AlertasProvider` |
| **Hook propio** | Función `useAlgo` que combina hooks | `useDatos`, `useEstado`, `useAlertas`, `usePresencia` |
| **`key`** | Identifica elementos en listas; **cambiarla desmonta y monta de nuevo** | `<main key={pathname}>`, `FilaItem key={codigo + actualizado_en}` |
| **Render prop** | `children` es una función | `Miga` en `SelectorProyecto` |
| **Portal** | Renderizar fuera del árbol del DOM del padre | `BienvenidaVacia` |
| **Fragment** | Agrupar sin crear un elemento | `<>...</>`, `<Fragment key>` en el Cotizador |
| **Renderizado condicional** | `cond && <X/>`, `cond ? <A/> : <B/>` | En todas partes |
| **Formularios controlados** | El valor del input vive en el estado (`value` + `onChange`) | `FormNuevoProyecto` |
| **StrictMode** | En desarrollo ejecuta dos veces ciertos efectos para detectar errores | [main.tsx](frontend/src/main.tsx#L25) |

---

## 6. Recorridos completos (de clic a base de datos)

### A. "Cámbialo a 6 pulgadas"

1. En el **Cotizador**, clic en la pastilla `6"` → `Pills.onChange(6)`.
2. `cambiarActividad({ diametro_pulg: 6 })` → `api.actualizarCotizacion('COT-001', { diametro_pulg: 6 })`.
3. `pedir` hace `PATCH /api/cotizaciones/COT-001` con `{"diametro_pulg": 6}`. En desarrollo pasa por el proxy de Vite.
4. FastAPI valida con `CambioActividad` (`Positivo`: > 0).
5. `actualizar_cotizacion`: comprueba que la cotización existe, que el diámetro tiene consumo (`_clave_diametro`), y hace `UPDATE cotizaciones SET diametro_pulg = '6'` + `tocar` dentro de una transacción.
6. Devuelve `obtener_cotizacion` → `servicio.calcular` → lee líneas (JOIN con el catálogo), parámetros y consumos → `calculos.calcular_cotizacion`.
7. En la línea del ACPM, regla `COMBUSTIBLE`: 1 × 120 × **0,70** = 84 gal × $16.500 = **$1.386.000**.
8. Nuevo CD $20.776.000 → total **$26.859.212,80**. Se serializa con redondeo y se responde en JSON.
9. El frontend: `setDatos(nueva)` (se ve al instante), `refrescar()` (se actualizan alertas, listas y menú) y toast "Diámetro cambiado a 6"".

### B. Registrar el gasto real de mano de obra

1. En **Control**, se escribe 4.850.000 en "Gasto real · Mano de obra" y se pulsa Enter.
2. `CampoNumero` valida y llama a `guardar({ gastos: { mano_obra: 4850000 } })`.
3. Se envía `PUT /api/cotizaciones/COT-001/control` con metros, días y **todos** los gastos.
4. Backend: valida que los rubros existan; upsert en `ejecuciones`; borra e inserta `gastos_reales`; `tocar`. Todo en una transacción.
5. `serializar_control` → `servicio.calcular_control` (suma el desgaste registrado al rubro) → `calculos.calcular_control`.
6. Mano de obra: (4.850.000 − 4.290.000) / 4.290.000 = **13,05 %** → **rojo**.
7. El frontend actualiza la tabla, los KPIs, la cascada imprevistos → utilidad; `refrescar()` → las alertas detectan el rubro en rojo y, si es nuevo, muestran un toast.

### C. "El ACPM subió a $18.000"

1. En **Catálogo** se edita el precio → `PUT /api/catalogo/acpm` `{"precio_unitario": 18000, ...}`.
2. Se actualiza **una sola fila** en `items_catalogo`.
3. No se toca ninguna cotización: como las líneas guardan solo la referencia `acpm`, la próxima vez que cualquiera se calcula, el JOIN trae $18.000.
4. `refrescar()` → todas las vistas piden de nuevo → COT-001: combustible 54 × 18.000 = $972.000 → CD **$20.362.000** → total **$26.323.993,60**.

---

## 7. Script de arranque `iniciar.ps1`

[iniciar.ps1](iniciar.ps1) — PowerShell:

1. `$ErrorActionPreference = 'Stop'`: si algo falla, se detiene.
2. `$PSScriptRoot`: la carpeta del script (funciona aunque lo ejecutes desde otro sitio).
3. Si no existe `backend\.venv\Scripts\python.exe`: crea el entorno virtual e instala `requirements.txt`.
4. Si no existe `frontend\node_modules`: `npm install`.
5. Si no existe `frontend\dist\index.html`: `npm run build`.
6. Arranca `uvicorn app.main:app --port 8000` desde `backend/` (`Push-Location`/`Pop-Location` cambian y restauran la carpeta; el `finally` asegura volver aunque detengas con Ctrl+C).

> Si cambias el frontend, hay que volver a compilar (`npm run build`) o borrar `frontend/dist` para que el script lo haga; el script solo compila si `dist` no existe.

---

## 8. Las cifras del caso hechas a mano

### Nivel 1 · COT-001 (120 m · 4" · 6 días · construcción con materiales)

| Rubro | Cálculo | Subtotal |
|---|---|---|
| **Equipos** | Compresor 450.000 × 6 = 2.700.000 · Perforadora 350.000 × 6 = 2.100.000 · Broca 2.400.000 × 120/1.000 = 288.000 | **5.088.000** |
| **Materiales** | Barra 38.000 × 120 = 4.560.000 · Cemento 34.000 × 60 = 2.040.000 · Platinas 45.000 × 20 = 900.000 | **7.500.000** |
| **Mano de obra** | Operador 180.000 × 6 = 1.080.000 · Ayudantes 95.000 × 3 × 6 = 1.710.000 · Residente 250.000 × 6 = 1.500.000 | **4.290.000** |
| **Transporte** | Movilización 800.000 × 2 | **1.600.000** |
| **Combustible** | 120 m × 0,45 gal/m = 54 gal × 16.500 | **891.000** |
| **Alimentación** | 28.000 × 5 personas × 6 días | **840.000** |
| **Diversos** | Peaje 18.000 × 4 | **72.000** |
| **CD** | | **20.281.000** |

| Concepto | Cálculo | Valor |
|---|---|---|
| Administración | 10 % × CD | 2.028.100 |
| Imprevistos | 5 % × CD | 1.014.050 |
| Utilidad | 12 % × CD | 2.433.720 |
| IVA | 19 % × **Utilidad** | 462.406,80 |
| **Total** | CD + A + I + U + IVA | **26.219.276,80** |
| Precio por metro | Total ÷ 120 | 218.494 |

### Nivel 2 · control de COT-001 (120 m reales en 7 días)

| Rubro | Presup. | Real | Diferencia | Desviación | Semáforo |
|---|---|---|---|---|---|
| Equipos | 5.088.000 | 5.500.000 | +412.000 | +8,10 % | 🟡 |
| Materiales | 7.500.000 | 7.350.000 | −150.000 | −2,00 % | 🟢 |
| Mano de obra | 4.290.000 | 4.850.000 | +560.000 | +13,05 % | 🔴 |
| Transporte | 1.600.000 | 1.600.000 | 0 | 0,00 % | 🟢 |
| Combustible | 891.000 | 1.060.000 | +169.000 | +18,97 % | 🔴 |
| Alimentación | 840.000 | 980.000 | +140.000 | +16,67 % | 🔴 |
| Diversos | 72.000 | 72.000 | 0 | 0,00 % | 🟢 |
| **Total** | **20.281.000** | **21.412.000** | **+1.131.000** | **+5,58 %** | 🟡 |

| Paso | Valor |
|---|---|
| Sobrecosto neto | 1.131.000 |
| Imprevistos disponibles | 1.014.050 → se usan **todos** |
| Exceso sobre imprevistos | 1.131.000 − 1.014.050 = **116.950** |
| Utilidad real | 2.433.720 − 116.950 = **2.316.770** |
| Utilidad perdida | 116.950 / 2.433.720 = **4,81 %** |
| Rendimiento | 120/6 = **20** m/día planeado · 120/7 = **17,14** real · **−14,29 %** → 🔴 (lógica invertida) |

### Cambios en vivo típicos

| Cambio | Resultado |
|---|---|
| Diámetro 6" | Combustible 1.386.000 · Total 26.859.212,80 |
| Diámetro 3" | Combustible 594.000 · Total 25.835.315,20 |
| ACPM a 18.000 | CD 20.362.000 · Total 26.323.993,60 |
| Tipo Consultoría (20 %) | Total 28.150.028,00 |
| Tipo Solo mano de obra (30 %) | Total 30.563.467,00 |
| Imprevistos al 7 % | Imprevistos 1.419.670 > sobrecosto → utilidad intacta |

---

## 9. Preguntas probables en la presentación

**¿Por qué `Decimal` y no `float`?**
`float` es binario: `0.1 + 0.2 = 0.30000000000000004`. Al multiplicar y sumar miles de veces pueden aparecer o desaparecer pesos. `Decimal` es exacto en base 10. Además los números se guardan como texto en SQLite y se redondean solo al final, con `ROUND_HALF_UP`.

**¿Dónde están los valores del caso? ¿Hay algo quemado?**
En `datos_semilla.json` → SQLite. El motor no tiene ningún precio ni porcentaje; todo se edita desde Catálogo, Parámetros y Rubros y tipos. (Revisa en la [sección 10](#10-puntos-débiles-y-cosas-que-podrían-preguntarte) los pocos valores por defecto que hay en el frontend.)

**¿Qué pasa si cambio un precio?**
Se actualiza una fila del catálogo. Las cotizaciones guardan la referencia al ítem, así que todas se recalculan al consultarlas.

**¿Cómo agrego un diámetro de 5"?**
En Parámetros → Consumo de combustible. Aparece en el Cotizador sin tocar código (hay una prueba: `test_nuevo_diametro_sin_tocar_codigo`).

**¿Por qué el IVA es solo sobre la utilidad?**
En contratos de obra con AIU en Colombia, el IVA se liquida sobre la utilidad.

**¿Cómo funciona la regla imprevistos → utilidad?**
El sobrecosto neto se cubre primero con los imprevistos; solo lo que los excede se descuenta de la utilidad. Si hay ahorro neto, no se toca nada.

**¿Por qué el sobrecosto es neto?**
El enunciado lo pide "frente a los costos directos presupuestados": compara el total real con el total presupuestado; el ahorro en materiales compensa.

**¿Por qué el rendimiento usa lógica invertida?**
En costos, gastar más es malo (desviación positiva = mala). En rendimiento, perforar menos metros por día es malo (desviación negativa = mala). Se reutiliza la misma función cambiando el signo.

**¿Cómo se prueba que los cálculos son correctos?**
40 pruebas con pytest que fijan las cifras exactas del caso, los límites del semáforo, los cambios en vivo y las protecciones. Cada prueba corre sobre una base de datos temporal nueva.

**¿Qué pasa si dos cosas fallan a la mitad?**
Toda escritura va dentro de `with db.transaccion(con)`: o se guarda todo o nada.

**¿Por qué no usar un ORM (SQLAlchemy)?**
El modelo es pequeño; SQL directo con parámetros `?` es más transparente para auditar y no añade dependencias.

**¿Por qué el frontend no calcula?**
Para que exista una sola versión de cada número. Cada cambio se envía al servidor y la pantalla muestra lo que devuelve.

**¿Cómo se mantienen sincronizadas las pantallas?**
Con el contador `version` del estado global: cualquier cambio llama a `refrescar()` y todas las vistas que dependen de `version` vuelven a pedir sus datos.

**¿Cómo se evita la inyección SQL?**
Los valores van siempre con `?` o `:nombre`. Los únicos textos que se insertan con f-string son nombres de tablas/columnas definidos en el propio código (nunca entrada del usuario).

---

## 10. Puntos débiles y cosas que podrían preguntarte

Conviene conocerlos para responder con seguridad (y para decidir si corregirlos antes de entregar).

### Valores por defecto en el frontend (relevante para "sin valores quemados")

No afectan los cálculos (los hace el backend), pero un evaluador estricto podría señalarlos:

| Dónde | Qué hay | Efecto |
|---|---|---|
| [Cotizador.tsx:85](frontend/src/pages/Cotizador.tsx#L85) | Texto `"Suma de los 7 rubros"` | **Queda mal si se crea o borra un rubro.** Podría ser `` `Suma de los ${cot.rubros.length} rubros` `` |
| [Cotizador.tsx:75](frontend/src/pages/Cotizador.tsx#L75) | `vida_util_m ?? 1000` | Solo para la ilustración mientras carga el catálogo |
| [Control.tsx:46](frontend/src/pages/Control.tsx#L46) | `umbral('umbral_verde', 0)` / `10` | Solo en el subtítulo, mientras cargan los parámetros |
| [Parametros.tsx:28](frontend/src/pages/Parametros.tsx#L28) | `?? 12` para la utilidad | Solo para la ilustración |
| [FormProyecto.tsx:29-31](frontend/src/components/FormProyecto.tsx#L29-L31) | `actividadInicial`: 120 m, 4", 6 días, `construccion_materiales` | Valores iniciales del formulario. Si se borra ese tipo o el diámetro 4", el formulario arranca con una opción inexistente hasta que el usuario elige otra |
| [estado.tsx:29](frontend/src/lib/estado.tsx#L29) y [Layout.tsx:47](frontend/src/components/Layout.tsx#L47) | `'COT-001'` por defecto | Si no existe, `estado.tsx` salta a la primera cotización disponible |
| [Control.tsx:285](frontend/src/pages/Control.tsx#L285) (`Hallazgos`) | Texto "equipos, mano de obra y alimentación" | Texto explicativo fijo |

### Arquitectura

- **Una sola conexión SQLite compartida** (`check_same_thread=False`). Bien para un usuario y una demo; con muchos usuarios simultáneos convendría una conexión por petición o una BD como PostgreSQL.
- **Consultas repetidas (N+1)**: `GET /api/cotizaciones` y `resumen_proyecto` calculan el control de cada cotización una por una, y las alertas piden el control de cada cotización ejecutada. Con decenas está bien; con miles sería lento.
- **No hay histórico de precios**: si cambias un precio, cambian también las cotizaciones ya enviadas al cliente. Está anotado como "siguiente paso" (versiones congeladas) en [arquitectura_y_decisiones.md](doc/arquitectura_y_decisiones.md).
- **Sin usuarios ni permisos**: cualquiera con acceso puede cambiar precios o restaurar el caso.

### Código sin uso

- [SelectorProyecto.tsx](frontend/src/components/SelectorProyecto.tsx): `Miga`, `MigaProyecto`, `ListaProyectos` y `MigaCotizacion` están exportados pero **ninguna pantalla los usa** (quedaron de una versión anterior del encabezado). El compilador no se queja porque están exportados. Si te preguntan, es código muerto que se podría borrar; del archivo solo se usan `ESTADOS`, `PuntoProyecto` y `plural`.

### Detalles menores

- `cambiarFactor` en el Cotizador identifica la línea por `codigo + regla`: si una cotización tuviera dos líneas del mismo ítem con la misma regla, cambiaría ambas.
- En `Herramienta` (Control), "le quedan X m" usa el resto de la división (`%`): si se usó más de una broca, muestra lo que le queda a la broca en curso.
- El script `iniciar.ps1` no recompila el frontend si `dist/` ya existe.
