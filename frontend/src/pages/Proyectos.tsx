// Proyectos: la cartera de obras como un explorador de carpetas.
//  · Arriba, el título con el resumen de la cartera, la búsqueda y "Nuevo proyecto".
//  · "Editadas recientemente": las últimas cotizaciones tocadas, de cualquier proyecto
//    (al buscar, muestra las cotizaciones que coinciden).
//  · Carpetas: un proyecto = una carpeta. Un clic entra a la carpeta: el proyecto
//    queda activo y se abre su resumen (sus cotizaciones, etapa y consolidado).

import { useMemo, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, Calculator, Check, Folder, Plus, Search, X } from 'lucide-react'
import { api, type CotizacionResumen, type EstadoProyecto, type ProyectoResumen } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { haceCuanto, pctSigno, pesosCortos } from '../lib/formato'
import { Aparece, Cargando, Pills, SemaforoBadge } from '../components/ui'
import { ESTADOS, plural } from '../components/SelectorProyecto'
import { FormNuevoProyecto } from '../components/FormProyecto'
import { BienvenidaVacia } from '../components/BienvenidaVacia'

type Filtro = 'todos' | EstadoProyecto


const iniciales = (nombre: string) =>
  nombre.split(/\s+/).filter(p => p.length > 2).slice(0, 2).map(p => p[0].toUpperCase()).join('') || nombre.slice(0, 2).toUpperCase()

export default function Proyectos() {
  const { search } = useLocation()
  const navigate = useNavigate()
  const { proyecto: activo, setProyecto, refrescar, avisar } = useEstado()
  const { datos } = useDatos(async () => {
    const [prys, cots] = await Promise.all([api.proyectos(), api.cotizaciones()])
    return [prys, cots] as const
  }, [])
  const [creando, setCreando] = useState(() => new URLSearchParams(search).has('nuevo'))
  const [bienvenidaCerrada, setBienvenidaCerrada] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busqueda, setBusqueda] = useState('')

  const q = busqueda.trim().toLowerCase()
  const [proyectos, cotizaciones] = datos ?? [[], []]
  const porCodigo = useMemo(() => new Map(proyectos.map(p => [p.codigo, p])), [proyectos])

  const carpetas = useMemo(() => proyectos.filter(p =>
    (filtro === 'todos' || p.estado === filtro) &&
    (!q || [p.nombre, p.cliente, p.ubicacion, p.codigo, ...p.actividades.map(a => a.nombre)]
      .some(t => t.toLowerCase().includes(q)))), [proyectos, filtro, q])

  // Sin búsqueda: las más recientes. Con búsqueda: las cotizaciones que coinciden.
  const recientes = useMemo(() => [...cotizaciones]
    .filter(c => !c.error)
    .filter(c => !q || [c.nombre, c.codigo, porCodigo.get(c.proyecto ?? '')?.nombre ?? ''].some(t => t.toLowerCase().includes(q)))
    .sort((a, b) => (b.actualizada_en ?? '').localeCompare(a.actualizada_en ?? ''))
    .slice(0, 8), [cotizaciones, q, porCodigo])

  if (!datos) return <><Cargando alto={96} /><Cargando alto={220} /><Cargando alto={240} /></>

  const presupuesto = proyectos.reduce((s, p) => s + p.total, 0)
  const ejecutado = proyectos.reduce((s, p) => s + (p.ejecucion?.real ?? 0), 0)
  const ultimaEdicion = (p: ProyectoResumen) => cotizaciones.filter(c => c.proyecto === p.codigo)
    .map(c => c.actualizada_en ?? '').sort().at(-1)
  const cuenta = (e: Filtro) => e === 'todos' ? proyectos.length : proyectos.filter(p => p.estado === e).length

  /** Abre una cotización: activa su proyecto y va a la página indicada. */
  const abrir = (c: CotizacionResumen, to: '/cotizacion' | '/control' = '/cotizacion') => {
    if (c.proyecto) setProyecto(c.proyecto, c.codigo)
    navigate(to)
  }
  /** Entrar a la carpeta: el proyecto queda activo y se abre su resumen. */
  const entrar = (p: ProyectoResumen) => {
    setProyecto(p.codigo)
    navigate('/')
  }

  return (
    <div className="cartera">
      {/* ------------------------------------------------ Encabezado */}
      <section className="cartera__cabeza">
        <div className="cartera__encabezado">
          <h1>Proyectos</h1>
          <p className="cartera__resumen">
            {plural(proyectos.length, 'proyecto', 'proyectos')} · {plural(cotizaciones.length, 'cotización', 'cotizaciones')}
            {' · '}<span className="cartera__cifra"><strong>{pesosCortos(presupuesto)}</strong> presupuestado</span>
            {ejecutado > 0 && <>{' · '}<span className="cartera__cifra"><strong>{pesosCortos(ejecutado)}</strong> de gasto real</span></>}
          </p>
        </div>
        <div className="cartera__acciones">
          <label className="cartera__buscar">
            <Search size={15} strokeWidth={1.5} aria-hidden />
            <input placeholder="Buscar proyecto o cotización" value={busqueda} onChange={e => setBusqueda(e.target.value)} aria-label="Buscar" />
            {busqueda && <button onClick={() => setBusqueda('')} aria-label="Limpiar"><X size={12} /></button>}
          </label>
          {!creando && <button className="btn btn--primary" onClick={() => setCreando(true)}><Plus size={16} />Nuevo proyecto</button>}
        </div>
      </section>

      <Aparece abierto={creando}>
        <FormNuevoProyecto
          onCerrar={() => { setCreando(false); navigate('/proyectos', { replace: true }) }}
          onCreado={(pry, act) => {
            setCreando(false)
            refrescar()
            avisar('Proyecto creado')
            setProyecto(pry, act)
            navigate('/')
          }} />
      </Aparece>

      {/* ------------------------------------------------ Carpetas de proyectos */}
      <section className="cartera__seccion cartera__seccion--carpetas">
        <div className="cartera__titulo-fila">
          <h2 className="cartera__titulo">Carpetas</h2>
          <Pills etiqueta="Filtrar por etapa" valor={filtro} onChange={setFiltro}
            opciones={(['todos', 'cotizacion', 'en_ejecucion', 'terminado'] as Filtro[]).map(e => ({
              valor: e, texto: <>{e === 'todos' ? 'Todos' : ESTADOS[e]} <span className="cartera__n">{cuenta(e)}</span></>,
            }))} />
          <span className="cartera__ayuda">Clic en una carpeta para entrar y trabajar en ese proyecto</span>
        </div>

        <div className="carpetas">
          {carpetas.map((p, i) => {
            const esActivo = p.codigo === activo?.codigo
            return (
              <button key={p.codigo} className={`carpeta tono-${p.color} ${esActivo ? 'is-activa' : ''}`}
                title={esActivo ? 'Proyecto activo · entrar' : `Entrar a ${p.nombre}`}
                style={{ '--i': i } as CSSProperties} onClick={() => entrar(p)}>
                <span className="carpeta__fondo" aria-hidden>
                  <svg className="carpeta__pestana" viewBox="0 0 124 18" preserveAspectRatio="none">
                    <path d="M0 18V10C0 4.5 4.5 0 10 0H80C88 0 91.5 3.6 96 9.2C100 14.2 104 18 113 18Z" />
                  </svg>
                </span>
                <span className="carpeta__papel carpeta__papel--atras" aria-hidden />
                <span className="carpeta__papel carpeta__papel--frente" aria-hidden><i /><i /><i /></span>
                <span className="carpeta__frente">
                  <span className="carpeta__arriba">
                    <span className="carpeta__sello">{iniciales(p.nombre)}</span>
                    {esActivo && <span className="carpeta__activo"><Check size={11} strokeWidth={2.5} /> Activo</span>}
                  </span>
                  <span className="carpeta__nombre">{p.nombre}</span>
                  <span className="carpeta__meta">{plural(p.n_actividades, 'cotización', 'cotizaciones')}, {pesosCortos(p.total)}</span>
                  <span className="carpeta__abajo">
                    <span className={`pry-estado pry-estado--${p.estado}`}>{ESTADOS[p.estado]}</span>
                    {p.rojos > 0
                      ? <span className="carpeta__alerta" title={`${plural(p.rojos, 'rubro', 'rubros')} en rojo`}>{p.rojos} en rojo</span>
                      : <span className="carpeta__pila" aria-label={`Cotizaciones: ${p.actividades.map(a => a.codigo).join(', ')}`}>
                          {p.actividades.slice(0, 3).map(a => <span key={a.codigo}>{a.codigo.slice(-2)}</span>)}
                          {p.actividades.length > 3 && <span className="carpeta__pila-mas">+{p.actividades.length - 3}</span>}
                        </span>}
                  </span>
                </span>
              </button>
            )
          })}
          {!creando && !q && (
            <button className="carpeta carpeta--nueva" style={{ '--i': carpetas.length } as CSSProperties} onClick={() => setCreando(true)}>
              <span className="carpeta__frente">
                <span className="carpeta__mas"><Plus size={20} strokeWidth={1.5} /></span>
                <span className="carpeta__nombre">Nuevo proyecto</span>
                <span className="carpeta__meta">{proyectos.length ? 'Arranca con una cotización copiada de otra' : 'Empieza aquí tu primera obra'}</span>
              </span>
            </button>
          )}
          {carpetas.length === 0 && proyectos.length > 0 && <p className="muted small">Ningún proyecto coincide con la búsqueda o el filtro.</p>}
        </div>
      </section>

      {/* ------------------------------------------------ Editadas recientemente / resultados */}
      {(recientes.length > 0 || q) && (
        <section className="cartera__seccion cartera__seccion--recientes">
          <h2 className="cartera__titulo">{q ? 'Cotizaciones que coinciden' : 'Editadas recientemente'}</h2>
          {recientes.length === 0 && <p className="muted small">Ninguna cotización coincide.</p>}
          <div className="recientes">
            {recientes.map((c, i) => {
              const p = porCodigo.get(c.proyecto ?? '')
              return (
                <article key={c.codigo} className="reciente" style={{ '--i': i } as CSSProperties}>
                  <button className={`reciente__vista tono-${p?.color ?? 'gris'}`} onClick={() => abrir(c)} aria-label={`Abrir ${c.nombre} en el Cotizador`}>
                    <span className="reciente__hoja">
                      <span className={`reciente__sello reciente__sello--${p?.color ?? 'gris'}`}><Calculator size={14} strokeWidth={1.75} /></span>
                      <span className="reciente__total num">{pesosCortos(c.total ?? 0)}</span>
                      <span className="reciente__nombre">{c.codigo}</span>
                      <i /><i /><i style={{ width: '55%' }} />
                    </span>
                    <span className="reciente__ver">Abrir</span>
                  </button>
                  <div className="reciente__pie">
                    <div className="reciente__texto">
                      <strong>{c.nombre}</strong>
                      <span>{p?.nombre ?? c.codigo} · editada {haceCuanto(c.actualizada_en)}</span>
                    </div>
                    <button className="icon-btn icon-btn--plain" title="Abrir en Control de obra" aria-label={`Abrir ${c.codigo} en Control de obra`}
                      onClick={() => abrir(c, '/control')}><Activity size={16} /></button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}
      {/* ------------------------------------------------ Todos los proyectos (lista) */}
      {carpetas.length > 0 && (
        <section className="cartera__seccion">
          <div className="cartera__titulo-fila">
            <h2 className="cartera__titulo">Todos los proyectos</h2>
            <span className="cartera__ayuda">Vista en lista · clic para entrar</span>
          </div>
          <div className="archivos">
            <table className="archivos__tabla">
              <thead>
                <tr>
                  <th>Proyecto</th>
                  <th>Etapa</th>
                  <th className="num">Presupuesto</th>
                  <th>Gasto real</th>
                  <th>Sobrecosto</th>
                  <th>Editado</th>
                  <th aria-label="Entrar" />
                </tr>
              </thead>
              <tbody>
                {carpetas.map(p => {
                  const ej = p.ejecucion
                  return (
                    <tr key={p.codigo} onClick={() => entrar(p)} className={p.codigo === activo?.codigo ? 'is-abierta' : ''}>
                      <td>
                        <span className="archivos__nombre">
                          <span className={`archivos__icono archivos__icono--${p.color}`}><Folder size={15} strokeWidth={1.75} /></span>
                          <span>
                            <strong>{p.nombre}</strong>
                            <span className="archivos__sub">{p.codigo}{p.cliente ? ` · ${p.cliente}` : ''} · {plural(p.n_actividades, 'cotización', 'cotizaciones')}</span>
                          </span>
                        </span>
                      </td>
                      <td><span className={`pry-estado pry-estado--${p.estado}`}>{ESTADOS[p.estado]}</span></td>
                      <td className="num"><strong>{pesosCortos(p.total)}</strong></td>
                      <td>{ej
                        ? <span className="lista__gasto">
                            <span>{pesosCortos(ej.real)}</span>
                            <span className="indicador__barra indicador__barra--mini"><span style={{ width: `${Math.min(100, (ej.real / ej.presupuestado) * 100)}%` }} /></span>
                          </span>
                        : <span className="muted small">Sin registrar</span>}</td>
                      <td>{ej ? <SemaforoBadge valor={ej.semaforo} texto={pctSigno(ej.sobrecosto_pct)} /> : <span className="muted small">—</span>}</td>
                      <td><span className="archivos__sub">{haceCuanto(ultimaEdicion(p))}</span></td>
                      <td><span className="icon-btn archivos__abrir"><ArrowRight size={15} /></span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Solo cuando no hay ninguna carpeta: explica el flujo y ofrece crear la primera */}
      <BienvenidaVacia abierto={proyectos.length === 0 && !creando && !bienvenidaCerrada}
        onCrear={() => setCreando(true)} onCerrar={() => setBienvenidaCerrada(true)} />
    </div>
  )
}
