// Barra estática = el menú desplegado, cerrado.
// Tiene las mismas filas que la columna de navegación del menú (marca, buscador,
// proyectos, secciones agrupadas, pie) con las mismas alturas: cada ícono ocupa
// el mismo punto en ambos estados y al desplegarse solo aparecen los textos.

import { Fragment, useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronRight, FolderKanban, PanelLeftOpen, RotateCcw, Search } from 'lucide-react'
import { useAlertas } from '../lib/alertas'
import { Logo } from './Logo'
import { useEstado } from '../lib/estado'
import { GRUPOS, RUTAS, posicionEnBarra } from '../lib/rutas'

/** Tiempo con el cursor sobre la barra para desplegar el menú completo. */
const ESPERA_DESPLIEGUE = 2000

export function BarraLateral({ onAbrirMenu, onRestaurar, menuAbierto }: {
  onAbrirMenu: () => void
  onRestaurar: () => void
  menuAbierto: boolean
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { proyecto } = useEstado()
  const { sinLeer, criticasSinLeer, abierto: alertasAbiertas, setAbierto: setAlertas } = useAlertas()
  const enProyectos = pathname.startsWith('/proyectos')

  // Despliegue por hover: tras 2 s con el cursor encima se abre el menú (sin indicador visual).
  // Al cerrarse el menú, no vuelve a abrirse hasta que el cursor salga y entre de nuevo.
  const temporizador = useRef<number | undefined>(undefined)
  const bloqueado = useRef(false)

  const cancelar = () => {
    window.clearTimeout(temporizador.current)
  }

  const alEntrar = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || menuAbierto || bloqueado.current) return
    if (window.matchMedia('(max-width: 760px)').matches) return
    window.clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(onAbrirMenu, ESPERA_DESPLIEGUE)
  }

  const alSalir = () => { bloqueado.current = false; cancelar() }

  useEffect(() => {
    if (menuAbierto) { cancelar(); bloqueado.current = true }
  }, [menuAbierto])

  useEffect(() => () => window.clearTimeout(temporizador.current), [])

  // La pastilla se ubica por índice y por los separadores de grupo que tiene encima.
  const pos = posicionEnBarra(pathname)

  return (
    <aside className="sidebar" aria-label="Navegación principal"
      onPointerEnter={alEntrar} onPointerLeave={alSalir} onPointerDown={cancelar}>
      {/* Pestaña escondida detrás de la barra: asoma al pasar el cursor y despliega el menú */}
      <button className="sidebar__pestana" onClick={onAbrirMenu} aria-label="Desplegar menú (Ctrl K)" tabIndex={-1}>
        <ChevronRight size={18} strokeWidth={2} />
      </button>

      <div className="sidebar__panel">

        {/* Fila 1 · marca */}
        <button className="sidebar__fila sidebar__fila--marca sidebar__boton" onClick={onAbrirMenu} aria-label="Abrir menú (Ctrl K)">
          <Logo size={30} className="sidebar__logo" />
          <span className="tip">Ingeniería · menú <kbd className="navx__kbd">Ctrl K</kbd></span>
        </button>

        {/* Fila 2 · buscador (en el menú: campo de búsqueda) */}
        <div className="sidebar__fila sidebar__fila--titulo">
          <button className="sidebar__link sidebar__link--buscar" onClick={onAbrirMenu} aria-label="Buscar en el sistema">
            <Search size={18} strokeWidth={1.5} />
            <span className="tip">Buscar <kbd className="navx__kbd">Ctrl K</kbd></span>
          </button>
        </div>

        {/* Fila 3 · proyectos; el punto es el color del proyecto activo */}
        <div className="sidebar__fila sidebar__fila--buscar">
          <button className={`sidebar__proyectos ${enProyectos ? 'is-activo' : ''}`} onClick={() => navigate('/proyectos')}
            aria-label={`Proyectos${proyecto ? `. Activo: ${proyecto.nombre}` : ''}`} aria-current={enProyectos ? 'page' : undefined}>
            <FolderKanban size={18} strokeWidth={1.5} />
            {proyecto && <span className={`sidebar__proyectos-punto pry-punto pry-punto--${proyecto.color}`} aria-hidden />}
            <span className="tip">Proyectos{proyecto && <span className="muted">· {proyecto.nombre}</span>}</span>
          </button>
        </div>

        {/* Fila 4 · secciones: proyecto activo | empresa */}
        <nav className="sidebar__nav">
          <div className="sidebar__grupo" style={{ '--i': pos?.i ?? 0, '--g': pos?.g ?? 0 } as CSSProperties}>
            {pos && <span className="sidebar__pastilla" aria-hidden />}
            {GRUPOS.map((g, gi) => (
              <Fragment key={g.id}>
                {gi > 0 && <span className="sidebar__separador" aria-hidden />}
                {RUTAS.filter(r => r.grupo === g.id).map(({ to, texto, Icono }) => (
                  <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`} aria-label={texto}>
                    <Icono size={18} strokeWidth={1.5} />
                    <span className="tip">{texto}<span className="muted">· {g.texto.toLowerCase()}</span></span>
                  </NavLink>
                ))}
              </Fragment>
            ))}
          </div>
        </nav>

        {/* Fila 5 · pie (en el menú: Alertas, Restaurar, Cerrar menú) */}
        <div className="sidebar__pie">
          <button data-campana className={`sidebar__link sidebar__link--pie sidebar__campana ${alertasAbiertas ? 'is-abierta' : ''} ${criticasSinLeer > 0 ? 'is-urgente' : ''}`}
            onClick={() => setAlertas(a => !a)} aria-expanded={alertasAbiertas} aria-label={`Alertas de obra: ${sinLeer} sin leer`}>
            <Bell size={18} strokeWidth={1.5} key={sinLeer} className={sinLeer > 0 ? 'campana-sacude' : ''} />
            {sinLeer > 0 && <span className={`sidebar__contador ${criticasSinLeer > 0 ? '' : 'sidebar__contador--suave'}`} key={`n${sinLeer}`}>{sinLeer > 9 ? '9+' : sinLeer}</span>}
            {!alertasAbiertas && <span className="tip">Alertas de obra{sinLeer > 0 && <span className="muted">· {sinLeer} sin leer</span>}</span>}
          </button>
          <button className="sidebar__link sidebar__link--pie" onClick={onRestaurar} aria-label="Restaurar caso">
            <RotateCcw size={18} strokeWidth={1.5} />
            <span className="tip">Restaurar caso</span>
          </button>
          <button className="sidebar__link sidebar__link--pie" onClick={onAbrirMenu} aria-label="Abrir menú">
            <PanelLeftOpen size={18} strokeWidth={1.5} />
            <span className="tip">Abrir menú <kbd className="navx__kbd">Ctrl K</kbd></span>
          </button>
        </div>
      </div>
    </aside>
  )
}
