// Menú expandido de navegación: panel de vidrio esmerilado que flota sobre la
// página (difuminada al fondo), con buscador, secciones desplegables y tarjetas
// de acceso rápido con datos vivos de la obra.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  X, Search, FolderKanban, Calculator, Activity, Package, Plus, ChevronRight, Sparkles, RotateCcw, Bell, FileText, PanelLeftClose, CornerDownLeft, Check,
} from 'lucide-react'
import { api, type ControlRespuesta, type ItemCatalogo } from '../lib/api'
import { useAlertas } from '../lib/alertas'
import { useEstado } from '../lib/estado'
import { GRUPOS, RUTAS, rutaDe, type Ruta } from '../lib/rutas'
import { PuntoProyecto } from './SelectorProyecto'
import { Logo } from './Logo'
import { pesosCortos, pctSigno, numero, pct } from '../lib/formato'

interface Props {
  abierto: boolean
  onCerrar: () => void
  onRestaurar: () => void
}

const DURACION_SALIDA = 420 // debe coincidir con navx-plegar en menu.css

export function MenuNavegacion({ abierto, onCerrar, onRestaurar }: Props) {
  // Mantiene el panel montado mientras corre la animación de salida.
  const [montado, setMontado] = useState(abierto)
  const [saliendo, setSaliendo] = useState(false)

  useEffect(() => {
    if (abierto) { setMontado(true); setSaliendo(false); return }
    if (!montado) return
    setSaliendo(true)
    const t = setTimeout(() => { setMontado(false); setSaliendo(false) }, DURACION_SALIDA)
    return () => clearTimeout(t)
  }, [abierto, montado])

  if (!montado) return null
  return <Panel saliendo={saliendo} onCerrar={onCerrar} onRestaurar={onRestaurar} />
}

function Panel({ saliendo, onCerrar, onRestaurar }: { saliendo: boolean; onCerrar: () => void; onRestaurar: () => void }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { codigo, setCodigo, cotizaciones, proyecto, proyectos, setProyecto } = useEstado()
  const { sinLeer, criticasSinLeer, setAbierto: setAlertas } = useAlertas()
  const [busqueda, setBusqueda] = useState('')
  const [desplegados, setDesplegados] = useState<Record<string, boolean>>({})
  const [control, setControl] = useState<ControlRespuesta | null>(null)
  const [catalogo, setCatalogo] = useState<ItemCatalogo[] | null>(null)
  const buscadorRef = useRef<HTMLInputElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)
  const [pastilla, setPastilla] = useState<{ top: number; height: number } | null>(null)

  // Datos vivos para las tarjetas de la derecha.
  useEffect(() => {
    api.control(codigo).then(setControl).catch(() => {})
    api.catalogo().then(setCatalogo).catch(() => {})
  }, [codigo])

  // Foco en el buscador, Esc para cerrar y bloqueo del scroll de la página.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    const t = setTimeout(() => buscadorRef.current?.focus(), 60)
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', tecla)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', tecla)
      document.body.style.overflow = overflow
      anterior?.focus?.()
    }
  }, [onCerrar])

  // Subelementos de cada ruta (las cotizaciones son dinámicas).
  // Las filas coinciden con los íconos de la barra estática (mismo orden y grupos).
  const secciones = (r: Ruta): { texto: string; hash: string; codigo?: string }[] =>
    r.to === '/cotizacion'
      ? cotizaciones.map(c => ({ texto: `${c.codigo} · ${c.nombre}`, hash: '', codigo: c.codigo }))
      : (r.secciones ?? []).map(s => ({ ...s }))

  const q = busqueda.trim().toLowerCase()
  const visibles = useMemo(() => RUTAS
    .map(r => {
      const subs = secciones(r)
      const coincideRuta = !q || r.texto.toLowerCase().includes(q) || r.descripcion.toLowerCase().includes(q)
      const subsCoinciden = q ? subs.filter(s => s.texto.toLowerCase().includes(q)) : subs
      if (!coincideRuta && subsCoinciden.length === 0) return null
      return { ruta: r, subs: coincideRuta ? subs : subsCoinciden, forzarAbierto: !!q && !coincideRuta }
    })
    .filter(Boolean) as { ruta: Ruta; subs: ReturnType<typeof secciones>; forzarAbierto: boolean }[],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [q, cotizaciones])

  // Elegir una opción navega pero NO cierra el menú: la página cambia detrás y la
  // pastilla se mueve hasta donde quedaste. Se cierra con la X, Esc o clic fuera.
  const ir = (to: string, hash = '', cot?: string) => {
    if (cot) setCodigo(cot)
    navigate(hash ? `${to}#${hash}` : to)
  }
  const rutaActual = rutaDe(pathname)
  const rutaActiva = rutaActual?.to ?? pathname
  const actual = cotizaciones.find(c => c.codigo === codigo)
  const pagina = pathname.startsWith('/proyectos') ? 'Proyectos' : rutaActual?.texto ?? ''
  const contexto = rutaActual?.grupo === 'proyecto' && proyecto
    ? [proyecto.nombre, pathname !== '/' ? actual?.codigo : null].filter(Boolean).join(' · ')
    : pathname.startsWith('/proyectos') ? 'Todos los proyectos' : 'Empresa · aplica a todos los proyectos'

  // La pastilla blanca se desliza hasta el elemento activo.
  useLayoutEffect(() => {
    const el = listaRef.current?.querySelector<HTMLElement>('[data-activo="true"]')
    setPastilla(el ? { top: el.offsetTop, height: el.offsetHeight } : null)
  }, [rutaActiva, desplegados, q, visibles.length, codigo])

  const ctrl = control?.control
  const cot = control?.cotizacion
  const rojos = ctrl?.conteo_semaforos.rojo ?? 0

  let i = 0 // índice para el escalonado de la animación
  const escalon = () => ({ '--i': i++ } as CSSProperties)

  return (
    <div className={`navx ${saliendo ? 'navx--saliendo' : ''}`} role="dialog" aria-modal="true" aria-label="Menú de navegación">
      <div className="navx__velo" onClick={onCerrar} aria-hidden />

      <div className="navx__panel">
        {/* ----------------------------------------------------- Columna de navegación */}
        <div className="navx__col navx__col--nav">
          <div className="navx__marca" style={escalon()}>
            {/* Caja del ancho de la barra estática: el logo queda en el mismo punto y tamaño */}
            <span className="navx__logo-caja"><Logo size={30} className="navx__logo" /></span>
            <span className="navx__texto navx__texto--marca">Ingeniería</span>
          </div>

          <div className="navx__titulo navx__titulo--buscar" style={escalon()}>
            <label className="navx__buscar">
            <Search size={16} strokeWidth={1.5} aria-hidden />
            <input ref={buscadorRef} placeholder="Buscar en el sistema" value={busqueda}
              onChange={e => setBusqueda(e.target.value)} aria-label="Buscar en el sistema"
              onKeyDown={e => {
                if (e.key !== 'Enter' || !visibles.length) return
                const v = visibles[0]
                if (v.forzarAbierto && v.subs[0]) ir(v.ruta.to, v.subs[0].hash, v.subs[0].codigo)
                else ir(v.ruta.to)
              }} />
            {busqueda ? (
              <button className="navx__limpiar" onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda"><X size={13} /></button>
            ) : <kbd className="navx__kbd">Ctrl K</kbd>}
          </label>
          </div>

          {/* Proyectos: misma fila que la carpeta de la barra estática */}
          <div className="navx__fila-proyectos" style={escalon()}>
            <button className={`navx__link navx__proyectos-link ${pathname.startsWith('/proyectos') ? 'is-activo' : ''}`} onClick={() => ir('/proyectos')}>
              <FolderKanban size={18} strokeWidth={1.5} aria-hidden />
              <span>Proyectos</span>
              {proyecto && <span className="navx__proyecto-actual"><PuntoProyecto color={proyecto.color} /> {proyecto.nombre}</span>}
            </button>
          </div>

          <div className="navx__lista" ref={listaRef} role="list">
            {pastilla && <span className="navx__pastilla" style={{ transform: `translateY(${pastilla.top}px)`, height: pastilla.height }} aria-hidden />}

            {visibles.length === 0 && (
              <div className="navx__vacio" style={escalon()}>
                <Search size={18} strokeWidth={1.5} />
                <span>Nada coincide con “{busqueda}”</span>
              </div>
            )}

            {visibles.map(({ ruta, subs, forzarAbierto }, n) => {
              const activo = ruta.to === rutaActiva
              const abiertoSub = forzarAbierto || !!desplegados[ruta.to]
              // Título de grupo al empezar uno nuevo (el primero lo nombra la fila de Proyectos)
              const grupoNuevo = n > 0 && visibles[n - 1].ruta.grupo !== ruta.grupo
              const grupo = GRUPOS.find(g => g.id === ruta.grupo)
              return (
                <div key={ruta.to} role="listitem" className="navx__grupo">
                  {grupoNuevo && <div className="navx__grupo-titulo" style={escalon()}>{grupo?.texto}</div>}
                  <div className={`navx__item ${activo ? 'is-activo' : ''} `} data-activo={activo} style={escalon()}>
                    <button className="navx__link" onClick={() => ir(ruta.to)} aria-current={activo ? 'page' : undefined}>
                      <ruta.Icono size={18} strokeWidth={1.5} aria-hidden />
                      <span>{ruta.texto}</span>
                    </button>
                    {subs.length > 0 && !forzarAbierto ? (
                      <button className={`navx__accion ${abiertoSub ? 'is-abierto' : ''} ${activo ? 'navx__accion--activa' : ''}`} aria-expanded={abiertoSub}
                        aria-label={`${abiertoSub ? 'Ocultar' : 'Mostrar'} secciones de ${ruta.texto}`}
                        onClick={() => setDesplegados(d => ({ ...d, [ruta.to]: !d[ruta.to] }))}>
                        <Plus size={15} strokeWidth={1.5} />
                      </button>
                    ) : activo ? (
                      <button className="navx__accion navx__accion--cerrar" onClick={onCerrar} aria-label="Cerrar menú y seguir aquí">
                        <X size={14} strokeWidth={1.75} />
                      </button>
                    ) : null}
                  </div>
                  <div className={`navx__subs ${abiertoSub ? 'is-abierto' : ''}`}>
                    <div>
                      {subs.map(s => (
                        <button key={s.hash + (s.codigo ?? '')}
                          className={`navx__sub ${s.codigo === codigo && ruta.to === '/cotizacion' ? 'is-actual' : ''}`}
                          onClick={() => ir(ruta.to, s.hash, s.codigo)} tabIndex={abiertoSub ? 0 : -1}>
                          {s.texto}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="navx__pie">
            <button data-campana className="navx__link" style={escalon()} onClick={() => { onCerrar(); setAlertas(true) }}>
              <Bell size={18} strokeWidth={1.5} aria-hidden />
              <span>Alertas de obra</span>
              {sinLeer > 0 && <span className={`navx__contador ${criticasSinLeer > 0 ? '' : 'navx__contador--suave'}`}>{sinLeer}</span>}
            </button>
            <button className="navx__link" style={escalon()} onClick={() => { onCerrar(); onRestaurar() }}>
              <RotateCcw size={18} strokeWidth={1.5} aria-hidden />
              <span>Restaurar caso</span>
            </button>
            <button className="navx__link" style={escalon()} onClick={onCerrar}>
              <PanelLeftClose size={18} strokeWidth={1.5} aria-hidden />
              <span>Cerrar menú</span>
              <kbd className="navx__kbd" style={{ marginLeft: 'auto' }}>Esc</kbd>
            </button>
          </div>
        </div>

        {/* ----------------------------------------------------- Columna de tarjetas */}
        <div className="navx__col navx__col--tarjetas">
          <div className="navx__barra" style={escalon()}>
            {/* Dónde estás parado: cambia con cada clic, sin cerrar el menú */}
            <span className="navx__ubicacion" aria-live="polite">
              <span className="meta">Estás en</span>
              <strong key={pagina + contexto}>{pagina}</strong>
              <span className="navx__ubicacion-ctx">{contexto}</span>
            </span>
            <button className="navx__icono" onClick={onCerrar} aria-label="Cerrar menú"><X size={17} strokeWidth={1.5} /></button>
          </div>

          <button className="navx__tarjeta navx__tarjeta--insight" style={escalon()} onClick={() => ir('/control')}>
            <div className="row-between">
              <span className="navx__tarjeta-titulo"><Sparkles size={14} strokeWidth={1.5} /> Lectura de obra</span>
              <ChevronRight size={16} strokeWidth={1.5} className="navx__chev" />
            </div>
            {ctrl && cot ? (
              <p>
                La utilidad real de {cot.codigo} es <strong>{pesosCortos(ctrl.utilidad_real)}</strong>
                {ctrl.utilidad_perdida > 0 ? <>, <strong>{pct(ctrl.utilidad_perdida_pct)}</strong> menos de lo presupuestado</> : ', intacta'}.
                {' '}Rendimiento <strong>{numero(ctrl.rendimiento.real)} m/día</strong> ({pctSigno(ctrl.rendimiento.desviacion_pct)}).
              </p>
            ) : <p className="muted">Sin ejecución registrada todavía.</p>}
            {ctrl && (
              <div className="navx__matriz" aria-label="Semáforo por rubro">
                {ctrl.rubros.map(r => <span key={r.codigo} className={`navx__celda navx__celda--${r.semaforo}`} title={`${r.nombre}: ${pctSigno(r.desviacion_pct)}`} />)}
              </div>
            )}
          </button>

          {/* Cambio rápido de proyecto: sección sin caja, solo filas */}
          <section className="navx__seccion" style={escalon()} aria-label="Proyectos">
            <div className="navx__seccion-cabeza">
              <span className="navx__seccion-titulo">Proyectos</span>
              <button className="navx__ver" onClick={() => ir('/proyectos')}>Ver todos <ChevronRight size={13} /></button>
            </div>
            {proyectos.slice(0, 4).map(p => (
              <button key={p.codigo} className={`navx__proyecto ${p.codigo === proyecto?.codigo ? 'is-actual' : ''}`}
                onClick={() => { if (p.codigo !== proyecto?.codigo) setProyecto(p.codigo) }}>
                <PuntoProyecto color={p.color} />
                <span className="navx__proyecto-nombre">{p.nombre}</span>
                <span className="navx__proyecto-total num">{pesosCortos(p.total)}</span>
                {p.codigo === proyecto?.codigo && <Check size={14} strokeWidth={2} />}
              </button>
            ))}
          </section>

          {/* Atajos: una sola lista en vez de tres tarjetas */}
          <section className="navx__seccion" style={escalon()} aria-label="Atajos">
            <div className="navx__seccion-cabeza">
              <span className="navx__seccion-titulo">Atajos</span>
            </div>
            <div className="navx__atajos">
              {[
                { t: 'Cotización', d: cot ? `${cot.codigo} · ${pesosCortos(cot.total)}` : '—', to: '/cotizacion', I: Calculator, tono: 'rosa' },
                { t: 'Control de obra', d: ctrl ? `${rojos} ${rojos === 1 ? 'rubro' : 'rubros'} en rojo` : 'Sin gasto real', to: '/control', I: Activity, tono: 'lavanda' },
                { t: 'Catálogo', d: catalogo ? `${catalogo.length} insumos` : '—', to: '/catalogo', I: Package, tono: 'amarillo' },
              ].map(c => (
                <button key={c.t} className="navx__atajo" onClick={() => ir(c.to)}>
                  <span className={`navx__atajo-icono navx__atajo-icono--${c.tono}`}><c.I size={15} strokeWidth={1.75} /></span>
                  <span className="navx__atajo-texto">
                    <span className="navx__atajo-titulo">{c.t}</span>
                    <span className="navx__atajo-sub">{c.d}</span>
                  </span>
                  <ChevronRight size={15} strokeWidth={1.5} className="navx__chev" />
                </button>
              ))}
            </div>
          </section>

          <div className="navx__ayuda meta" style={escalon()}>
            <FileText size={11} /> Enter abre el primer resultado <CornerDownLeft size={11} />
          </div>
        </div>
      </div>
    </div>
  )
}
