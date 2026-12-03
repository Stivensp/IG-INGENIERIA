# Ethos IA · Cotizador y control de obra

Sistema para cotizar una actividad de obra (Nivel 1) y comparar lo presupuestado contra lo realmente gastado (Nivel 2), construido para el reto técnico de Ethos IA Consultores.

Caso: perforación de 120 m para anclajes de un talud, diámetro 4", 6 días, construcción con materiales.

| Resultado | Valor |
|---|---|
| Costos directos | $ 20.281.000 |
| **Valor total de la cotización** | **$ 26.219.276,80** |
| Sobrecosto real | $ 1.131.000 (5,58 %) |
| **Utilidad real** | **$ 2.316.770** (se pierden $ 116.950) |
| **Rendimiento** | 20 → **17,14 m/día** (−14,29 %) |

---

## Cómo ejecutarlo

Requisitos: **Python 3.11+** y **Node.js 20+**.

### Opción rápida (Windows)

```powershell
./iniciar.ps1
```

Instala lo necesario la primera vez, compila la interfaz y abre **http://localhost:8000**.

### Paso a paso

```bash
# 1. Backend
cd backend
python -m venv .venv
.venv/Scripts/activate          # Windows  (Linux/Mac: source .venv/bin/activate)
pip install -r requirements.txt

# 2. Interfaz (compilada una vez; el backend la sirve)
cd ../frontend
npm install
npm run build

# 3. Arrancar (desde backend/)
cd ../backend
python -m uvicorn app.main:app --port 8000
```

Abrir **http://localhost:8000**. La documentación interactiva de la API está en **http://localhost:8000/docs**.

**Modo desarrollo** (recarga en caliente): backend con `uvicorn app.main:app --reload --port 8000` y, en otra terminal, `npm run dev` en `frontend/` → http://localhost:5173.

### Pruebas

```bash
cd backend
.venv/Scripts/python -m pytest -q
```

40 pruebas automáticas:

- **Clave del caso** (`test_calculos.py`): subtotales, broca, AIU, IVA, total, cambios de diámetro (3", 4", 6"), tipos de proyecto, cambio de precio en catálogo, diámetro nuevo sin tocar código, parámetros editables, semáforo por rubro y en sus límites, sobrecosto, utilidad real, imprevistos suficientes, rendimiento, restaurar y validaciones.
- **Proyectos** (`test_proyectos.py`): consolidado, creación de actividades, duplicar, editar, borrar, cartera vacía y migración de bases antiguas.
- **Maestros** (`test_maestros.py`): crear, editar, ordenar y borrar rubros, ítems y tipos de proyecto; no se borra lo que está en uso.
- **Desgaste real** (`test_desgaste.py`): fórmula de la broca usada o dañada y su suma al gasto real del rubro.

---

## Qué hace

| Pantalla | Para qué |
|---|---|
| **Proyectos** | Cartera de obras. Cada proyecto agrupa varias cotizaciones y consolida su presupuesto, gasto real y alertas. |
| **Resumen del proyecto** | Página de inicio: presupuesto consolidado del proyecto activo, sus cotizaciones (abrir, duplicar, crear), gasto real y consolidado por rubro. |
| **Cotizador** | Metros, días, diámetro y tipo de proyecto → detalle por rubro, AIU, IVA y total. Todo se recalcula al cambiar cualquier dato. |
| **Control de obra** | Gasto real por rubro, días y metros reales → desviaciones, semáforo, imprevistos consumidos, utilidad real y rendimiento. Registro opcional del uso real de herramientas con vida útil (la broca): su desgaste se suma solo al gasto del rubro. |
| **Catálogo de precios** | Fuente única de precios. Cambiar un precio recalcula todas las cotizaciones. |
| **Rubros y tipos** | Crear, renombrar, ordenar y borrar rubros; editar y mover sus ítems; crear y editar tipos de proyecto con su % de utilidad. No deja borrar lo que está en uso. |
| **Parámetros** | % de AIU e IVA, utilidad por tipo de proyecto, consumo de combustible por diámetro y límites del semáforo. |
| **Guía de obra** | Explicación ilustrada de lo que hace cada ingeniero en el proyecto y dónde aparece en el sistema. |

**Alertas** — la campana revisa todas las obras y avisa de rubros en rojo o amarillo, sobrecostos que superan los imprevistos, utilidad perdida, rendimiento bajo y obras en ejecución sin gasto registrado.

**Carpetas** — cada proyecto es una carpeta cuyo color indica su etapa: azul en cotización, ocre en ejecución y verde terminado. Si no hay ninguna, un modal explica el flujo y ofrece crear la primera.

**Navegación** — jerarquía Empresa → Proyecto → Cotización. La ruta del encabezado (`Proyecto ▾ › Cotización ▾ › Página`) muestra siempre el contexto y permite cambiar de proyecto o de cotización ahí mismo. La barra estática agrupa las secciones del *proyecto activo* (Resumen, Cotizador, Control) y las de la *empresa* (Catálogo, Parámetros, Guía).

El catálogo de precios y los parámetros son de toda la empresa: aplican a todos los proyectos. Las bases creadas antes de existir los proyectos se migran solas al iniciar (sus cotizaciones quedan en PRY-001).

**Restaurar caso** (arriba a la derecha) devuelve todos los datos a los valores originales del reto.

---

## Arquitectura

```
ETHOS IA/
├── backend/                  Python · FastAPI · SQLite
│   ├── app/
│   │   ├── calculos.py       Motor de cálculo puro (Decimal, sin BD ni valores del negocio)
│   │   ├── servicio.py       Lee la BD → motor → respuesta JSON
│   │   ├── db.py             Esquema SQLite y carga de la semilla
│   │   ├── main.py           API REST + sirve la interfaz compilada
│   │   └── datos_semilla.json  ÚNICA fuente de los datos del caso
│   └── tests/                Pruebas con la clave del caso
├── frontend/                 React · TypeScript · Vite · Lucide · Inter
│   └── src/
│       ├── pages/            Proyectos, Resumen, Cotizador, Control, Catálogo, Rubros y tipos, Parámetros, Guía
│       ├── components/       Layout, componentes UI, ilustraciones SVG
│       ├── lib/              Cliente API, estado global, alertas, formato COP
│       └── styles/           Design system (tokens y componentes)
└── doc/                      Análisis del reto, decisiones de diseño y mapa de arquitectura
```

Detalle de decisiones en [doc/arquitectura_y_decisiones.md](doc/arquitectura_y_decisiones.md) · mapa interactivo en [doc/arquitectura.html](doc/arquitectura.html).
