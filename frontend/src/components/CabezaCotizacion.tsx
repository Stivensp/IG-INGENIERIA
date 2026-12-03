// Encabezado "documento" del Cotizador y de Control de obra.
// Se distingue del resumen del proyecto (que es una carpeta): va en una tarjeta con
// franja de color por tipo, dice qué es (Cotización / Control de obra), muestra la
// ruta Proyectos › Proyecto › COT-xxx y permite saltar entre las dos vistas.

import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Activity, Calculator, ChevronRight } from 'lucide-react'
import { useEstado } from '../lib/estado'
import { PuntoProyecto } from './SelectorProyecto'

type Modo = 'cotizador' | 'control'

const MODOS: Record<Modo, { tipo: string; nivel: string; Icono: typeof Calculator }> = {
  cotizador: { tipo: 'Cotización', nivel: 'Nivel 1 · presupuesto', Icono: Calculator },
  control: { tipo: 'Control de obra', nivel: 'Nivel 2 · presupuesto vs. real', Icono: Activity },
}

export function CabezaCotizacion({ modo, codigo, titulo, descripcion, acciones }: {
  modo: Modo
  codigo: string
  titulo: ReactNode
  descripcion?: ReactNode
  acciones?: ReactNode
}) {
  const { proyecto } = useEstado()
  const { tipo, nivel, Icono } = MODOS[modo]

  return (
    <header className={`doc-cabeza doc-cabeza--${modo}`}>
      <nav className="doc-cabeza__ruta" aria-label="Ubicación">
        <Link to="/proyectos">Proyectos</Link>
        <ChevronRight size={13} aria-hidden />
        {proyecto && <Link to="/" className="doc-cabeza__proyecto"><PuntoProyecto color={proyecto.color} />{proyecto.nombre}</Link>}
        <ChevronRight size={13} aria-hidden />
        <span className="doc-cabeza__codigo">{codigo}</span>
      </nav>

      <div className={`doc-cabeza__tarjeta tono-${proyecto?.color ?? 'gris'}`}>
        <span className="doc-cabeza__icono" aria-hidden><Icono size={22} strokeWidth={1.6} /></span>
        <div className="doc-cabeza__texto">
          <span className="doc-cabeza__tipo">{tipo} <span>· {nivel}</span></span>
          <h1>{titulo}</h1>
          {descripcion && <p>{descripcion}</p>}
        </div>
        <div className="doc-cabeza__lado">
          {/* Las dos vistas de la misma cotización */}
          <div className="doc-cabeza__vistas" role="tablist" aria-label="Vista de la cotización">
            <NavLink to="/cotizacion" role="tab" className={({ isActive }) => isActive ? 'is-activa' : ''}><Calculator size={14} />Cotización</NavLink>
            <NavLink to="/control" role="tab" className={({ isActive }) => isActive ? 'is-activa' : ''}><Activity size={14} />Control de obra</NavLink>
          </div>
          {acciones && <div className="doc-cabeza__acciones">{acciones}</div>}
        </div>
      </div>
    </header>
  )
}
