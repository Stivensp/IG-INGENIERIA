// Ruta de contexto del encabezado: Proyecto ▾ › Cotización ▾ › Página.
// Cada parte se abre en un panel de vidrio para cambiarla ahí mismo:
// el proyecto (con buscador) y la cotización dentro del proyecto.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronDown, Copy, LayoutList, Plus, Search, X } from 'lucide-react'
import { api, type ProyectoResumen } from '../lib/api'
import { useEstado } from '../lib/estado'
import { pesosCortos } from '../lib/formato'
import { usePresencia } from './ui'

export const ESTADOS: Record<ProyectoResumen['estado'], string> = {
  cotizacion: 'En cotización',
  en_ejecucion: 'En ejecución',
  terminado: 'Terminado',
}

export function PuntoProyecto({ color, grande = false }: { color: ProyectoResumen['color']; grande?: boolean }) {
  return <span className={`pry-punto pry-punto--${color} ${grande ? 'pry-punto--grande' : ''}`} aria-hidden />
}

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Miga desplegable: botón con etiqueta pequeña + valor, y un panel que se cierra con Esc o clic fuera. */
function Miga({ etiqueta, valor, icono, ancho, abrirAlCargar = false, clase = '', titulo, children }: {
  etiqueta: string
  clase?: string
  titulo?: string
  valor: ReactNode
  icono?: ReactNode
  ancho: number
  abrirAlCargar?: boolean
  children: (cerrar: () => void) => ReactNode
}) {
  const [abierto, setAbierto] = useState(abrirAlCargar)
  const raiz = useRef<HTMLDivElement>(null)
  const [montado, saliendo] = usePresencia(abierto, 180)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) setAbierto(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla) }
  }, [abierto])

  return (
    <div className={`miga ${clase}`} ref={raiz}>
      <button className={`miga__boton ${abierto ? 'is-abierto' : ''}`} onClick={() => setAbierto(a => !a)} title={titulo}
        aria-haspopup="dialog" aria-expanded={abierto}>
        {icono}
        <span className="miga__texto">
          <span className="miga__etiqueta">{etiqueta}</span>
          <span className="miga__valor">{valor}</span>
        </span>
        <ChevronDown size={14} strokeWidth={1.75} className="miga__chev" aria-hidden />
      </button>
      {montado && (
        <div className={`pry-pop ${saliendo ? 'is-saliendo' : ''}`} role="dialog" aria-label={`Cambiar ${etiqueta.toLowerCase()}`} style={{ width: `min(${ancho}px, calc(100vw - 24px))` }}>
          {children(() => setAbierto(false))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Proyecto

/** Selector del proyecto activo: destacado con el color del proyecto, presente en todas las páginas. */
export function MigaProyecto({ conCotizacion = false }: { conCotizacion?: boolean }) {
  const { proyecto, proyectos, setProyecto, codigo } = useEstado()
  const navigate = useNavigate()
  if (!proyecto) return null
  return (
    <Miga etiqueta="Trabajando en" ancho={440} clase={`miga--proyecto tono-${proyecto.color}`}
      titulo="Cambiar de proyecto"
      valor={<>{proyecto.nombre}{conCotizacion && <span className="miga__cot">{codigo}</span>}</>}
      icono={<span className="miga__sello"><PuntoProyecto color={proyecto.color} /></span>}
      abrirAlCargar={new URLSearchParams(window.location.search).has('selector')}>
      {cerrar => <ListaProyectos activo={proyecto} proyectos={proyectos}
        onElegir={p => { setProyecto(p.codigo); cerrar() }}
        onIr={to => { cerrar(); navigate(to) }} />}
    </Miga>
  )
}

function ListaProyectos({ activo, proyectos, onElegir, onIr }: {
  activo: ProyectoResumen
  proyectos: ProyectoResumen[]
  onElegir: (p: ProyectoResumen) => void
  onIr: (to: string) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [foco, setFoco] = useState(0)
  const q = busqueda.trim().toLowerCase()
  const lista = useMemo(() => proyectos.filter(p =>
    !q || [p.nombre, p.cliente, p.ubicacion, p.codigo, ...p.actividades.map(a => a.nombre)]
      .some(t => t.toLowerCase().includes(q))), [proyectos, q])

  return (
    <>
      <label className="pry-pop__buscar">
        <Search size={15} strokeWidth={1.5} aria-hidden />
        <input autoFocus value={busqueda} placeholder="Buscar proyecto, cliente o cotización" aria-label="Buscar proyecto"
          onChange={e => { setBusqueda(e.target.value); setFoco(0) }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setFoco(f => Math.min(f + 1, lista.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setFoco(f => Math.max(f - 1, 0)) }
            if (e.key === 'Enter' && lista[foco]) onElegir(lista[foco])
          }} />
        {busqueda && <button className="pry-pop__limpiar" onClick={() => setBusqueda('')} aria-label="Limpiar"><X size={12} /></button>}
      </label>

      <div className="pry-pop__titulo meta">{plural(lista.length, 'proyecto', 'proyectos')}</div>

      <div className="pry-pop__lista" role="listbox" aria-label="Proyectos">
        {lista.length === 0 && <div className="pry-pop__vacio muted small">Ningún proyecto coincide con “{busqueda}”.</div>}
        {lista.map((p, i) => {
          const es = p.codigo === activo.codigo
          return (
            <button key={p.codigo} role="option" aria-selected={es}
              className={`pry-opcion ${es ? 'is-activo' : ''} ${i === foco ? 'is-foco' : ''}`}
              style={{ '--i': i } as CSSProperties} onMouseEnter={() => setFoco(i)} onClick={() => onElegir(p)}>
              <PuntoProyecto color={p.color} grande />
              <span className="pry-opcion__cuerpo">
                <span className="pry-opcion__nombre">{p.nombre}</span>
                <span className="pry-opcion__sub">{p.cliente || p.codigo} · {plural(p.n_actividades, 'cotización', 'cotizaciones')}</span>
              </span>
              <span className="pry-opcion__lado">
                <span className="num pry-opcion__total">{pesosCortos(p.total)}</span>
                <span className={`pry-estado pry-estado--${p.estado}`}>{ESTADOS[p.estado]}</span>
              </span>
              {p.rojos > 0 && <span className="pry-opcion__alerta" title={`${p.rojos} rubros en rojo`}>{p.rojos}</span>}
              {es && <Check size={15} strokeWidth={2} className="pry-opcion__check" aria-hidden />}
            </button>
          )
        })}
      </div>

      <div className="pry-pop__pie">
        <button className="pry-pop__accion" onClick={() => onIr('/proyectos')}>
          <LayoutList size={15} strokeWidth={1.5} /> Todos los proyectos
        </button>
        <button className="btn btn--primary btn--sm" onClick={() => onIr('/proyectos?nuevo')}>
          <Plus size={14} /> Nuevo proyecto
        </button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Cotización

export function MigaCotizacion() {
  const { codigo, setCodigo, cotizaciones, proyecto, refrescar, avisar } = useEstado()
  const navigate = useNavigate()
  const actual = cotizaciones.find(c => c.codigo === codigo)
  if (!actual || !proyecto) return null

  const duplicar = async (cerrar: () => void) => {
    try {
      const { codigo: nuevo } = await api.duplicar(codigo)
      setCodigo(nuevo)
      refrescar()
      avisar(`Cotización ${nuevo} creada en ${proyecto.nombre}`)
      cerrar()
    } catch (e) { avisar((e as Error).message, true) }
  }

  return (
    <Miga etiqueta="Cotización" valor={<><span className="miga__codigo">{actual.codigo}</span> {actual.nombre}</>} ancho={420}>
      {cerrar => (
        <>
          <div className="pry-pop__titulo meta">{plural(cotizaciones.length, 'cotización', 'cotizaciones')} en {proyecto.nombre}</div>
          <div className="pry-pop__lista" role="listbox" aria-label="Cotizaciones del proyecto">
            {cotizaciones.map((c, i) => {
              const es = c.codigo === codigo
              return (
                <button key={c.codigo} role="option" aria-selected={es} className={`pry-opcion ${es ? 'is-activo' : ''}`}
                  style={{ '--i': i } as CSSProperties} onClick={() => { setCodigo(c.codigo); cerrar() }}>
                  <span className="badge">{c.codigo}</span>
                  <span className="pry-opcion__cuerpo">
                    <span className="pry-opcion__nombre">{c.nombre}</span>
                    <span className="pry-opcion__sub">{c.error ?? c.tipo_proyecto_nombre}</span>
                  </span>
                  <span className="num pry-opcion__total">{c.total !== undefined ? pesosCortos(c.total) : '—'}</span>
                  {es && <Check size={15} strokeWidth={2} className="pry-opcion__check" aria-hidden />}
                </button>
              )
            })}
          </div>
          <div className="pry-pop__pie">
            <button className="pry-pop__accion" onClick={() => duplicar(cerrar)}>
              <Copy size={15} strokeWidth={1.5} /> Duplicar esta
            </button>
            <button className="btn btn--primary btn--sm" onClick={() => { cerrar(); navigate('/?nueva') }}>
              <Plus size={14} /> Nueva cotización
            </button>
          </div>
        </>
      )}
    </Miga>
  )
}
