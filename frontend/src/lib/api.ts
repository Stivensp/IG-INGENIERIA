// Cliente HTTP del backend. Todos los cálculos ocurren en el servidor:
// el frontend solo muestra resultados y envía cambios.

export type SemaforoColor = 'verde' | 'amarillo' | 'rojo'
export type Regla = 'fija' | 'por_dia' | 'por_metro' | 'desgaste' | 'combustible'

export interface Rubro { codigo: string; nombre: string; orden: number; items?: number }

export interface ItemCatalogo {
  codigo: string
  nombre: string
  rubro: string
  rubro_nombre: string
  unidad: string
  precio_unitario: number
  vida_util_m: number | null
  actualizado_en: string
  usos: number
}

export interface Parametro { clave: string; valor: number; nombre: string; descripcion: string }
export interface TipoProyecto { codigo: string; nombre: string; pct_utilidad: number; cotizaciones?: number }
export interface Consumo { diametro_pulg: number; galones_por_metro: number }

export interface LineaCalculada {
  codigo: string
  nombre: string
  rubro: string
  unidad: string
  regla: Regla
  factor: number
  cantidad: number
  precio_unitario: number
  subtotal: number
  detalle: string
  nota: string
}

export interface Cotizacion {
  codigo: string
  nombre: string
  cliente: string
  descripcion: string
  proyecto: string | null
  proyecto_nombre: string | null
  actividad: {
    metros: number
    diametro_pulg: number
    dias: number
    tipo_proyecto: string
    tipo_proyecto_nombre: string
    galones_por_metro: number | null
  }
  lineas: LineaCalculada[]
  rubros: { codigo: string; nombre: string; subtotal: number; participacion_pct: number }[]
  porcentajes: { administracion: number; imprevistos: number; utilidad: number; iva: number }
  costos_directos: number
  administracion: number
  imprevistos: number
  utilidad: number
  iva: number
  total: number
  precio_por_metro: number
}

export interface CotizacionResumen {
  codigo: string
  nombre: string
  proyecto: string | null
  creada_en?: string
  /** Última edición (UTC, "AAAA-MM-DD HH:MM:SS"). */
  actualizada_en?: string
  metros?: number
  dias?: number
  diametro_pulg?: number
  ejecutada?: boolean
  semaforo?: SemaforoColor | null
  sobrecosto_pct?: number | null
  cliente?: string
  tipo_proyecto_nombre?: string
  total?: number
  costos_directos?: number
  error: string | null
}

export interface ComparacionRubro {
  codigo: string
  nombre: string
  presupuestado: number
  real: number
  diferencia: number
  desviacion_pct: number
  semaforo: SemaforoColor
}

export interface ControlObra {
  rubros: ComparacionRubro[]
  presupuestado_total: number
  real_total: number
  sobrecosto: number
  sobrecosto_pct: number
  semaforo_total: SemaforoColor
  imprevistos: number
  imprevistos_usados: number
  imprevistos_sobrantes: number
  exceso_sobre_imprevistos: number
  utilidad_presupuestada: number
  utilidad_real: number
  utilidad_perdida: number
  utilidad_perdida_pct: number
  conteo_semaforos: Record<SemaforoColor, number>
  rendimiento: {
    planeado: number
    real: number
    diferencia: number
    desviacion_pct: number
    semaforo: SemaforoColor
  }
}

/** Herramienta con vida útil (la broca): lo presupuestado y, si se registró, su uso real. */
export interface DesgasteHerramienta {
  item: string
  nombre: string
  rubro: string
  unidad: string
  precio_unitario: number
  factor: number
  vida_util_m: number
  presupuestado: number
  metros_presupuestados: number
  registrado: boolean
  metros_usados: number | null
  bajas: number
  real: number | null
  vida_consumida_pct: number | null
}

export interface ControlRespuesta {
  cotizacion: Cotizacion
  ejecucion: { metros_reales: number; dias_reales: number } | null
  control: ControlObra | null
  /** Gasto real escrito a mano por rubro (sin el desgaste de herramientas, que se suma solo). */
  gastos_manuales: Record<string, number>
  desgaste: DesgasteHerramienta[]
}

// ------------------------------------------------------------------ Proyectos

export type EstadoProyecto = 'cotizacion' | 'en_ejecucion' | 'terminado'
export type ColorProyecto = 'rosa' | 'lavanda' | 'amarillo' | 'gris'

/** El color de un proyecto lo define su etapa: todos los de una misma etapa se ven iguales
 *  y cambian al cambiar de etapa (azul = en cotización, ocre = en ejecución, verde = terminado). */
export const TONO_ETAPA: Record<EstadoProyecto, ColorProyecto> = { cotizacion: 'lavanda', en_ejecucion: 'amarillo', terminado: 'gris' }
const colorPorEtapa = <T extends { estado: EstadoProyecto; color: ColorProyecto }>(p: T): T => ({ ...p, color: TONO_ETAPA[p.estado] ?? p.color })

export interface ProyectoResumen {
  codigo: string
  nombre: string
  cliente: string
  ubicacion: string
  descripcion: string
  estado: EstadoProyecto
  color: ColorProyecto
  creado_en: string
  n_actividades: number
  n_ejecutadas: number
  total: number
  costos_directos: number
  utilidad: number
  rojos: number
  ejecucion: {
    presupuestado: number
    real: number
    sobrecosto: number
    sobrecosto_pct: number
    semaforo: SemaforoColor
    utilidad_presupuestada: number
    utilidad_real: number
  } | null
  actividades: { codigo: string; nombre: string }[]
}

export interface ActividadProyecto {
  codigo: string
  nombre: string
  error: string | null
  metros: number
  diametro_pulg: number
  dias: number
  tipo_proyecto_nombre: string
  costos_directos: number
  total: number
  ejecutada: boolean
  semaforo: SemaforoColor | null
  sobrecosto_pct: number | null
  rojos: number
}

export interface ProyectoDetalle extends Omit<ProyectoResumen, 'actividades'> {
  actividades: ActividadProyecto[]
  rubros: { codigo: string; nombre: string; presupuestado: number; real: number | null; participacion_pct: number }[]
}

export interface NuevaActividad {
  nombre: string
  metros: number
  diametro_pulg: number
  dias: number
  tipo_proyecto: string
  plantilla?: string
}

export interface DatosProyecto {
  nombre: string
  cliente: string
  ubicacion: string
  descripcion: string
  estado: EstadoProyecto
  color: ColorProyecto
}

export class ApiError extends Error {}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${ruta}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    })
  } catch {
    throw new ApiError('No hay conexión con el servidor. ¿Está corriendo el backend?')
  }
  if (!res.ok) {
    let mensaje = `Error ${res.status}`
    try {
      const cuerpo = await res.json()
      if (typeof cuerpo.detail === 'string') mensaje = cuerpo.detail
      else if (Array.isArray(cuerpo.detail)) mensaje = 'Revisa los valores: deben ser números válidos y dentro del rango permitido.'
    } catch { /* respuesta sin JSON */ }
    throw new ApiError(mensaje)
  }
  return res.json() as Promise<T>
}

const json = (body: unknown) => JSON.stringify(body)

export const api = {
  rubros: () => pedir<Rubro[]>('/rubros'),
  crearRubro: (nombre: string) => pedir<{ codigo: string }>('/rubros', { method: 'POST', body: json({ nombre }) }),
  actualizarRubro: (codigo: string, nombre: string) => pedir(`/rubros/${codigo}`, { method: 'PATCH', body: json({ nombre }) }),
  ordenarRubros: (codigos: string[]) => pedir('/rubros/orden', { method: 'PUT', body: json({ codigos }) }),
  borrarRubro: (codigo: string) => pedir(`/rubros/${codigo}`, { method: 'DELETE' }),
  catalogo: () => pedir<ItemCatalogo[]>('/catalogo'),
  actualizarItem: (codigo: string, precio_unitario: number, vida_util_m?: number | null) =>
    pedir(`/catalogo/${codigo}`, { method: 'PUT', body: json({ precio_unitario, vida_util_m: vida_util_m ?? null }) }),
  editarItem: (codigo: string, cambio: { nombre?: string; unidad?: string; rubro?: string }) =>
    pedir(`/catalogo/${codigo}`, { method: 'PATCH', body: json(cambio) }),
  borrarItem: (codigo: string) => pedir(`/catalogo/${codigo}`, { method: 'DELETE' }),
  crearItem: (item: Omit<ItemCatalogo, 'rubro_nombre' | 'actualizado_en' | 'usos'>) =>
    pedir('/catalogo', { method: 'POST', body: json(item) }),

  parametros: () => pedir<Parametro[]>('/parametros'),
  actualizarParametro: (clave: string, valor: number) =>
    pedir(`/parametros/${clave}`, { method: 'PUT', body: json({ valor }) }),

  tipos: () => pedir<TipoProyecto[]>('/tipos-proyecto'),
  actualizarTipo: (codigo: string, pct_utilidad: number) =>
    pedir(`/tipos-proyecto/${codigo}`, { method: 'PUT', body: json({ pct_utilidad }) }),
  crearTipo: (nombre: string, pct_utilidad: number) =>
    pedir<{ codigo: string }>('/tipos-proyecto', { method: 'POST', body: json({ nombre, pct_utilidad }) }),
  editarTipo: (codigo: string, cambio: { nombre?: string; pct_utilidad?: number }) =>
    pedir(`/tipos-proyecto/${codigo}`, { method: 'PATCH', body: json(cambio) }),
  borrarTipo: (codigo: string) => pedir(`/tipos-proyecto/${codigo}`, { method: 'DELETE' }),

  combustible: () => pedir<Consumo[]>('/combustible'),
  guardarConsumo: (c: Consumo) => pedir('/combustible', { method: 'PUT', body: json(c) }),
  borrarConsumo: (diametro: number) => pedir(`/combustible/${diametro}`, { method: 'DELETE' }),

  cotizaciones: () => pedir<CotizacionResumen[]>('/cotizaciones'),
  cotizacion: (codigo: string) => pedir<Cotizacion>(`/cotizaciones/${codigo}`),
  actualizarCotizacion: (codigo: string, cambio: Partial<{ metros: number; diametro_pulg: number; dias: number; tipo_proyecto: string; nombre: string; cliente: string }>) =>
    pedir<Cotizacion>(`/cotizaciones/${codigo}`, { method: 'PATCH', body: json(cambio) }),
  reemplazarLineas: (codigo: string, lineas: { item: string; regla: Regla; factor: number; nota: string }[]) =>
    pedir<Cotizacion>(`/cotizaciones/${codigo}/lineas`, { method: 'PUT', body: json(lineas) }),
  duplicar: (codigo: string) => pedir<{ codigo: string }>(`/cotizaciones/${codigo}/duplicar`, { method: 'POST' }),
  borrar: (codigo: string) => pedir(`/cotizaciones/${codigo}`, { method: 'DELETE' }),

  control: (codigo: string) => pedir<ControlRespuesta>(`/cotizaciones/${codigo}/control`),
  guardarEjecucion: (codigo: string, datos: { metros_reales: number; dias_reales: number; gastos: Record<string, number> }) =>
    pedir<ControlRespuesta>(`/cotizaciones/${codigo}/control`, { method: 'PUT', body: json(datos) }),
  registrarDesgaste: (codigo: string, item: string, metros_usados: number, bajas: number) =>
    pedir<ControlRespuesta>(`/cotizaciones/${codigo}/desgaste/${item}`, { method: 'PUT', body: json({ metros_usados, bajas }) }),
  quitarDesgaste: (codigo: string, item: string) =>
    pedir<ControlRespuesta>(`/cotizaciones/${codigo}/desgaste/${item}`, { method: 'DELETE' }),

  proyectos: () => pedir<ProyectoResumen[]>('/proyectos').then(ps => ps.map(colorPorEtapa)),
  proyecto: (codigo: string) => pedir<ProyectoDetalle>(`/proyectos/${codigo}`).then(colorPorEtapa),
  crearProyecto: (datos: DatosProyecto & { actividad: NuevaActividad }) =>
    pedir<{ codigo: string; actividad: string }>('/proyectos', { method: 'POST', body: json(datos) }),
  actualizarProyecto: (codigo: string, cambio: Partial<DatosProyecto>) =>
    pedir<ProyectoDetalle>(`/proyectos/${codigo}`, { method: 'PATCH', body: json(cambio) }),
  borrarProyecto: (codigo: string) => pedir(`/proyectos/${codigo}`, { method: 'DELETE' }),
  crearActividad: (proyecto: string, a: NuevaActividad) =>
    pedir<{ codigo: string }>(`/proyectos/${proyecto}/actividades`, { method: 'POST', body: json(a) }),

  restaurar: () => pedir('/restaurar', { method: 'POST' }),
}
