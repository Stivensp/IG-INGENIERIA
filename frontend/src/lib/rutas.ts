import { LayoutGrid, Calculator, Activity, Package, SlidersHorizontal, BookOpen, FolderKanban, Layers, type LucideIcon } from 'lucide-react'

export interface SubRuta { texto: string; hash: string }
export interface Ruta {
  to: string
  texto: string
  Icono: LucideIcon
  descripcion: string
  /** Secciones de la página (anclas) que se despliegan con "+" en el menú. */
  secciones?: SubRuta[]
  /** proyecto: trabaja sobre el proyecto activo · empresa: aplica a todos los proyectos. */
  grupo: Grupo
}

export type Grupo = 'proyecto' | 'empresa'
export const GRUPOS: { id: Grupo; texto: string }[] = [
  { id: 'proyecto', texto: 'Proyecto activo' },
  { id: 'empresa', texto: 'Empresa' },
]

export const PASOS_GUIA = [
  'El problema: un talud inestable',
  'Visita técnica y cantidades',
  'Catálogo de insumos',
  'La cuadrilla',
  'Compresor y perforadora',
  'Desgaste de la broca',
  'Combustible según diámetro',
  'Instalación del anclaje',
  'AIU + IVA',
  'Bitácora y semáforo',
  'Rendimiento',
]

/** Proyectos: fuera de la barra (que muestra las secciones del proyecto activo);
 *  se llega desde el selector del encabezado y desde el menú desplegado. */
export const RUTA_PROYECTOS: Ruta = {
  to: '/proyectos', texto: 'Proyectos', Icono: FolderKanban, descripcion: 'Todas las obras y su presupuesto consolidado', grupo: 'empresa',
}

/** Ruta de la barra/menú que corresponde a una URL (las de proyecto incluyen /proyectos/PRY-001). */
export function rutaDe(pathname: string): Ruta | undefined {
  if (pathname.startsWith('/proyectos')) return RUTA_PROYECTOS
  return RUTAS.find(r => r.to === pathname)
}

export const RUTAS: Ruta[] = [
  { to: '/', texto: 'Resumen del proyecto', Icono: LayoutGrid, descripcion: 'Presupuesto, cotizaciones y alertas del proyecto', grupo: 'proyecto' },
  { to: '/cotizacion', texto: 'Cotizador', Icono: Calculator, descripcion: 'Nivel 1 · valor de la cotización', grupo: 'proyecto' },
  { to: '/control', texto: 'Control de obra', Icono: Activity, descripcion: 'Nivel 2 · presupuesto vs. real', grupo: 'proyecto' },
  { to: '/catalogo', texto: 'Catálogo de precios', Icono: Package, descripcion: 'Fuente única de precios', grupo: 'empresa' },
  {
    to: '/rubros', texto: 'Rubros y tipos', Icono: Layers, descripcion: 'Rubros del presupuesto y tipos de proyecto', grupo: 'empresa',
    secciones: [
      { texto: 'Rubros', hash: 'rubros' },
      { texto: 'Tipos de proyecto', hash: 'tipos' },
    ],
  },
  {
    to: '/parametros', texto: 'Parámetros', Icono: SlidersHorizontal, descripcion: 'AIU, utilidad, combustible, semáforo', grupo: 'empresa',
    secciones: [
      { texto: 'AIU e IVA', hash: 'aiu' },
      { texto: 'Utilidad por tipo', hash: 'utilidad' },
      { texto: 'Límites del semáforo', hash: 'semaforo' },
      { texto: 'Consumo de combustible', hash: 'combustible' },
    ],
  },
  {
    to: '/guia', texto: 'Guía de obra', Icono: BookOpen, descripcion: 'Qué hace cada ingeniero', grupo: 'empresa',
    secciones: PASOS_GUIA.map((t, i) => ({ texto: t, hash: `paso-${i + 1}` })),
  },
]

/** Posición de una ruta en la barra: índice global y cuántos separadores de grupo hay antes. */
export function posicionEnBarra(to: string): { i: number; g: number } | null {
  const i = RUTAS.findIndex(r => r.to === to)
  if (i < 0) return null
  return { i, g: GRUPOS.findIndex(g => g.id === RUTAS[i].grupo) }
}
