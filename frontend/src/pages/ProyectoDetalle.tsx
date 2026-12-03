// Resumen del proyecto activo (página de inicio): presupuesto consolidado de sus
// cotizaciones, gasto real de las ejecutadas, lista de cotizaciones (abrir en el
// Cotizador o en Control, duplicar, borrar) y edición de los datos del proyecto.

import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Calculator, Activity, Copy, Trash2, Plus, Pencil, X, MapPin, Package, SlidersHorizontal, ArrowRight, ArrowLeft, Check, ChevronRight, FolderOpen } from 'lucide-react'
import { api, type DatosProyecto, type EstadoProyecto, type NuevaActividad, type ProyectoDetalle as Detalle } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { numero, pesos, pesosCortos, pctSigno } from '../lib/formato'
import { Aparece, Card, Cargando, Contexto, Kpi, Kpis, SemaforoBadge } from '../components/ui'
import { IlusTalud } from '../components/ilustraciones'
import { ESTADOS, plural } from '../components/SelectorProyecto'
import { CamposActividad, actividadInicial, actividadValida } from '../components/FormProyecto'

/** /proyectos/PRY-002: activa ese proyecto y muestra su resumen. */
export function AbrirProyecto() {
  const { codigo = '' } = useParams()
  const { proyectos, proyecto, setProyecto } = useEstado()
  const existe = proyectos.some(p => p.codigo === codigo)
  useEffect(() => { if (existe) setProyecto(codigo) }, [existe, codigo, setProyecto])
  if (!proyectos.length) return <Cargando alto={120} />
  if (!existe) return <Navigate to="/proyectos" replace />
  if (proyecto?.codigo !== codigo) return <Cargando alto={120} />
  return <Navigate to="/" replace />
}

const ETAPAS: EstadoProyecto[] = ['cotizacion', 'en_ejecucion', 'terminado']
const DESCRIPCION_ETAPA: Record<EstadoProyecto, string> = {
  cotizacion: 'Se arma y ajusta la oferta',
  en_ejecucion: 'Obra en curso: se registra el gasto real',
  terminado: 'Obra cerrada',
}
const SIGUIENTE: Record<EstadoProyecto, { a: EstadoProyecto; texto: string } | null> = {
  cotizacion: { a: 'en_ejecucion', texto: 'Iniciar ejecución' },
  en_ejecucion: { a: 'terminado', texto: 'Marcar terminado' },
  terminado: { a: 'en_ejecucion', texto: 'Reabrir obra' },
}

export default function ResumenProyecto() {
  const { proyecto } = useEstado()
  if (!proyecto) return <><Cargando alto={80} /><Cargando alto={110} /><Cargando alto={300} /></>
  return <Resumen codigo={proyecto.codigo} />
}

function Resumen({ codigo }: { codigo: string }) {
  const { search } = useLocation()
  const navigate = useNavigate()
  const { setProyecto, codigo: cotActiva, refrescar, avisar } = useEstado()
  const { datos: p } = useDatos(() => api.proyecto(codigo), [codigo])
  const [editando, setEditando] = useState(false)
  const [agregando, setAgregando] = useState(() => new URLSearchParams(search).has('nueva'))

  if (!p || p.codigo !== codigo) return <><Cargando alto={80} /><Cargando alto={110} /><Cargando alto={300} /></>

  const ej = p.ejecucion

  const abrir = (cot: string, to: '/cotizacion' | '/control') => {
    setProyecto(p.codigo, cot)
    navigate(to)
  }

  const accion = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); refrescar(); avisar(ok) } catch (e) { avisar((e as Error).message, true) }
  }

  const borrarProyecto = async () => {
    if (!confirm(`¿Borrar el proyecto "${p.nombre}" y sus ${plural(p.n_actividades, 'cotización', 'cotizaciones')}? No se puede deshacer.`)) return
    try {
      await api.borrarProyecto(p.codigo)
      avisar('Proyecto borrado')
      refrescar()
      navigate('/proyectos')
    } catch (e) { avisar((e as Error).message, true) }
  }

  const etapa = ETAPAS.indexOf(p.estado)
  const cambiarEtapa = (e: EstadoProyecto) => {
    if (e !== p.estado) accion(() => api.actualizarProyecto(p.codigo, { estado: e }), `Etapa: ${ESTADOS[e]}`)
  }
  const siguiente = SIGUIENTE[p.estado]

  return (
    <>
      {/* ------------------------------------------------ Dentro de la carpeta */}
      <section className={`interior tono-${p.color}`}>
        <nav className="interior__ruta" aria-label="Ubicación">
          <Link to="/proyectos" className="interior__volver"><ArrowLeft size={14} /> Proyectos</Link>
          <ChevronRight size={13} aria-hidden className="interior__sep" />
          <span>{p.nombre}</span>
        </nav>

        <div className="interior__cabeza">
          <span className="interior__icono" aria-hidden><FolderOpen size={22} strokeWidth={1.6} /></span>
          <div className="interior__titulo">
            <span className="interior__tipo">Proyecto <span>· carpeta de {plural(p.n_actividades, 'cotización', 'cotizaciones')}</span></span>
            <h1>{p.nombre}</h1>
            <p className="interior__meta">
              <span>{p.codigo}</span>
              {p.cliente && <span>{p.cliente}</span>}
              {p.ubicacion && <span><MapPin size={12} /> {p.ubicacion}</span>}
            </p>
          </div>
          <div className="interior__acciones">
            <button className="btn btn--secondary" onClick={() => setEditando(e => !e)}><Pencil size={15} />Editar</button>
            <button className="btn btn--primary" onClick={() => setAgregando(true)}><Plus size={16} />Nueva cotización</button>
          </div>
        </div>
        {p.descripcion && <p className="interior__descripcion">{p.descripcion}</p>}

        {/* Etapas: dónde va el proyecto y el siguiente paso */}
        <div className="etapas" role="group" aria-label="Etapa del proyecto">
          <ol className="etapas__lista">
            {ETAPAS.map((e, n) => (
              <li key={e} className={`etapa ${n < etapa ? 'is-hecha' : ''} ${n === etapa ? 'is-actual' : ''}`}>
                <button type="button" onClick={() => cambiarEtapa(e)} aria-current={n === etapa ? 'step' : undefined}
                  title={n === etapa ? 'Etapa actual' : `Cambiar a ${ESTADOS[e]}`}>
                  <span className="etapa__punto">{n < etapa ? <Check size={12} strokeWidth={3} /> : n + 1}</span>
                  <span className="etapa__texto">
                    <strong>{ESTADOS[e]}</strong>
                    <span>{DESCRIPCION_ETAPA[e]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {siguiente && (
            <button className="btn btn--secondary btn--sm etapas__siguiente" onClick={() => cambiarEtapa(siguiente.a)}>
              {siguiente.texto}<ArrowRight size={14} />
            </button>
          )}
        </div>
      </section>

      <Aparece abierto={editando}><FormEditar p={p} onCerrar={() => setEditando(false)} onBorrar={borrarProyecto}
        onGuardar={async datos => { await accion(() => api.actualizarProyecto(p.codigo, datos), 'Proyecto actualizado'); setEditando(false) }} /></Aparece>

      {/* ------------------------------------------------ Cotizaciones = archivos de la carpeta */}
      <section className="interior__archivos">
        <div className="cartera__titulo-fila">
          <h2 className="cartera__titulo">Cotizaciones <span className="cartera__n">{p.n_actividades}</span></h2>
          <span className="cartera__ayuda">Clic en una cotización para abrirla en el Cotizador</span>
        </div>
        {agregando && <FormCotizacion proyecto={p.codigo} onCerrar={() => { setAgregando(false); navigate('/', { replace: true }) }}
          onCreada={cot => { setAgregando(false); refrescar(); avisar(`Cotización ${cot} creada`); setProyecto(p.codigo, cot); navigate('/', { replace: true }) }} />}
        <div className="archivos">
          <table className="archivos__tabla">
            <thead>
              <tr>
                <th>Cotización</th>
                <th>Perforación</th>
                <th className="num">Total</th>
                <th>Gasto real</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {p.actividades.map(a => (
                <tr key={a.codigo} className={a.codigo === cotActiva ? 'is-abierta' : ''} onClick={() => abrir(a.codigo, '/cotizacion')}>
                  <td>
                    <span className="archivos__nombre">
                      <span className={`archivos__icono archivos__icono--${p.color}`}><Calculator size={15} strokeWidth={1.75} /></span>
                      <span>
                        <strong>{a.nombre}</strong>
                        <span className="archivos__sub">{a.codigo}{a.tipo_proyecto_nombre ? ` · ${a.tipo_proyecto_nombre}` : ''}{a.codigo === cotActiva ? ' · abierta' : ''}</span>
                      </span>
                    </span>
                  </td>
                  {a.error ? <td colSpan={3} className="small" style={{ color: 'var(--bad-fg)' }}>{a.error}</td> : <>
                    <td><span className="archivos__sub">{numero(a.metros)} m · {numero(a.diametro_pulg)}" · {plural(Number(a.dias), 'día', 'días')}</span></td>
                    <td className="num"><strong>{pesosCortos(a.total)}</strong></td>
                    <td>{a.ejecutada && a.semaforo
                      ? <SemaforoBadge valor={a.semaforo} texto={pctSigno(a.sobrecosto_pct ?? 0)} />
                      : <span className="muted small">Sin registrar</span>}</td>
                  </>}
                  <td onClick={e => e.stopPropagation()}>
                    <div className="pry-acciones">
                      <button className="icon-btn" title="Abrir en Control de obra" aria-label={`Abrir ${a.codigo} en Control de obra`} onClick={() => abrir(a.codigo, '/control')}><Activity size={15} /></button>
                      <button className="icon-btn" title="Duplicar" aria-label={`Duplicar ${a.codigo}`} onClick={() => accion(() => api.duplicar(a.codigo), 'Cotización duplicada')}><Copy size={15} /></button>
                      <button className="icon-btn" title="Borrar" aria-label={`Borrar ${a.codigo}`} disabled={p.actividades.length <= 1}
                        onClick={() => confirm(`¿Borrar ${a.codigo} · ${a.nombre}?`) && accion(() => api.borrar(a.codigo), 'Cotización borrada')}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}><strong>Total del proyecto</strong></td>
                <td className="num"><strong>{pesosCortos(p.total)}</strong></td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <Kpis>
        <Kpi label="Presupuesto del proyecto" value={pesos(p.total)} foot={`${plural(p.n_actividades, 'cotización', 'cotizaciones')} · AIU + IVA incluidos`} />
        <Kpi label="Costos directos" value={pesos(p.costos_directos)} foot={`Utilidad presupuestada ${pesosCortos(p.utilidad)}`} />
        <Kpi label="Gasto real" value={ej ? pesos(ej.real) : '—'}
          foot={ej ? <><SemaforoBadge valor={ej.semaforo} texto={pctSigno(ej.sobrecosto_pct)} />en {plural(p.n_ejecutadas, 'cotización ejecutada', 'cotizaciones ejecutadas')}</> : 'Ninguna cotización en ejecución'} />
        <Kpi label="Utilidad real" value={ej ? pesos(ej.utilidad_real) : '—'}
          foot={ej ? (ej.utilidad_real < ej.utilidad_presupuestada
            ? <><span className="badge badge--rojo">−{pesosCortos(ej.utilidad_presupuestada - ej.utilidad_real)}</span>vs. presupuestada</>
            : <span className="badge badge--verde">Intacta</span>) : 'Se calcula al registrar el gasto real'} />
      </Kpis>

      <Consolidado p={p} />

      <div className="grid grid-main">
        <Contexto titulo="El caso: anclajes para estabilizar un talud" plegable={false} arte={<IlusTalud />}
          puntos={[
            'Un talud es una ladera o corte de terreno; si es inestable, puede deslizarse sobre la "superficie de falla".',
            'Se perforan huecos que atraviesan la masa inestable, se instala una barra de acero y se inyecta lechada de cemento.',
            'En la cara del talud, una platina con tuerca transmite la carga. En este caso son 120 m en 20 anclajes de 6 m.',
          ]} />

        <Card title="Cómo se trabaja" subtitle="De la oferta al control, en orden">
          <div className="flujo">
            {[
              { n: 1, t: 'Precios y parámetros', d: 'Son de la empresa: valen para todos los proyectos.', to: '/catalogo', I: Package },
              { n: 2, t: 'Cotizar', d: 'Abre una cotización del proyecto en el Cotizador.', to: '/cotizacion', I: Calculator },
              { n: 3, t: 'Controlar la obra', d: 'Registra el gasto real y mira el semáforo.', to: '/control', I: Activity },
              { n: 4, t: 'Ajustar la regla', d: 'AIU, utilidad por tipo, combustible y semáforo.', to: '/parametros', I: SlidersHorizontal },
            ].map(paso => (
              <Link key={paso.n} to={paso.to} className="flujo__paso">
                <span className="badge badge--dark">{paso.n}</span>
                <span className="flujo__texto"><strong>{paso.t}</strong><span className="muted small">{paso.d}</span></span>
                <paso.I size={17} strokeWidth={1.5} className="flujo__icono" />
                <ArrowRight size={15} className="flujo__flecha" />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}

/** Costos directos por rubro, sumando todas las cotizaciones (y el gasto real si existe). */
function Consolidado({ p }: { p: Detalle }) {
  const conReal = !!p.ejecucion
  const max = Math.max(...p.rubros.map(r => Math.max(r.presupuestado, r.real ?? 0)), 1)
  return (
    <Card title="Consolidado por rubro" subtitle={conReal
      ? 'Costos directos presupuestados de todas las cotizaciones vs. gasto real de las ejecutadas'
      : 'Costos directos presupuestados, sumando todas las cotizaciones'}
      actions={conReal && (
        <div className="pry-leyenda" aria-hidden>
          <span><i style={{ background: 'var(--serie-presupuestado)' }} />Presupuestado</span>
          <span><i style={{ background: 'var(--serie-real)' }} />Real</span>
        </div>
      )}>
      <div className="pry-rubros" role="table" aria-label="Consolidado por rubro">
        {p.rubros.map(r => (
          <div className="pry-rubro" role="row" key={r.codigo}>
            <span className="pry-rubro__nombre" role="cell">{r.nombre}<span className="meta">{numero(r.participacion_pct)}%</span></span>
            <span className="pry-rubro__barras" role="cell">
              <span className="pry-rubro__barra pry-rubro__barra--pres" style={{ width: `${(r.presupuestado / max) * 100}%` }}
                title={`Presupuestado: ${pesos(r.presupuestado)}`} />
              {conReal && <span className="pry-rubro__barra pry-rubro__barra--real" style={{ width: `${((r.real ?? 0) / max) * 100}%` }}
                title={`Real: ${pesos(r.real ?? 0)}`} />}
            </span>
            <span className="pry-rubro__valor num" role="cell">
              {pesos(r.presupuestado)}
              {conReal && <span className="meta">real {pesos(r.real ?? 0)}</span>}
            </span>
          </div>
        ))}
      </div>
      {conReal && p.n_ejecutadas < p.n_actividades && (
        <p className="muted small" style={{ marginTop: 12 }}>
          El gasto real solo incluye las cotizaciones con ejecución registrada; el presupuesto incluye todas.
        </p>
      )}
    </Card>
  )
}

function FormCotizacion({ proyecto, onCerrar, onCreada }: { proyecto: string; onCerrar: () => void; onCreada: (cot: string) => void }) {
  const [a, setA] = useState<NuevaActividad>(actividadInicial)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!actividadValida(a)) return
    setEnviando(true)
    setError(null)
    try { onCreada((await api.crearActividad(proyecto, a)).codigo) }
    catch (err) { setError((err as Error).message) }
    finally { setEnviando(false) }
  }
  return (
    <form onSubmit={enviar} className="pry-subform stack">
      <div className="row-between">
        <strong>Nueva cotización en este proyecto</strong>
        <button type="button" className="icon-btn icon-btn--plain" onClick={onCerrar} aria-label="Cerrar"><X size={16} /></button>
      </div>
      <CamposActividad prefijo="na" valor={a} onChange={setA} />
      {error && <p className="small" style={{ color: 'var(--bad-fg)' }}>{error}</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onCerrar}>Cancelar</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!actividadValida(a) || enviando}>Crear cotización</button>
      </div>
    </form>
  )
}

function FormEditar({ p, onCerrar, onGuardar, onBorrar }: {
  p: Detalle; onCerrar: () => void; onGuardar: (d: Partial<DatosProyecto>) => void; onBorrar: () => void
}) {
  const [d, setD] = useState({ nombre: p.nombre, cliente: p.cliente, ubicacion: p.ubicacion, descripcion: p.descripcion })
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD(x => ({ ...x, [k]: v }))
  return (
    <Card title="Datos del proyecto" actions={<button className="icon-btn icon-btn--plain" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>}>
      <form className="stack" onSubmit={e => { e.preventDefault(); if (d.nombre.trim().length >= 2) onGuardar(d) }}>
        <div className="form-grid form-grid--proyecto">
          <div className="field form-grid__ancho">
            <label className="field__label" htmlFor="ep-nombre">Nombre</label>
            <input id="ep-nombre" className="input" value={d.nombre} maxLength={120} onChange={e => set('nombre', e.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="ep-cliente">Cliente</label>
            <input id="ep-cliente" className="input" value={d.cliente} maxLength={120} onChange={e => set('cliente', e.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="ep-ubicacion">Ubicación</label>
            <input id="ep-ubicacion" className="input" value={d.ubicacion} maxLength={120} onChange={e => set('ubicacion', e.target.value)} />
          </div>
          <div className="field form-grid__ancho">
            <label className="field__label" htmlFor="ep-desc">Descripción</label>
            <textarea id="ep-desc" className="input pry-textarea" value={d.descripcion} maxLength={400} onChange={e => set('descripcion', e.target.value)} />
          </div>
        </div>
        <div className="row-between">
          <button type="button" className="btn btn--ghost pry-borrar" onClick={onBorrar}><Trash2 size={15} />Borrar proyecto</button>
          <div className="row">
            <button type="button" className="btn btn--secondary" onClick={onCerrar}>Cancelar</button>
            <button type="submit" className="btn btn--primary">Guardar</button>
          </div>
        </div>
      </form>
    </Card>
  )
}
