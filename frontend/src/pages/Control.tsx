import { useState } from 'react'
import { TrendingDown, TrendingUp, Gauge, ShieldAlert, PiggyBank, Lightbulb, Wrench, X } from 'lucide-react'
import { api, type ControlObra, type ControlRespuesta, type DesgasteHerramienta } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { pesos, pesosSigno, pct, pctSigno, numero } from '../lib/formato'
import { Card, CampoNumero, Cargando, Contexto, Kpi, Kpis, SemaforoBadge } from '../components/ui'
import { CabezaCotizacion } from '../components/CabezaCotizacion'
import { IlusControl, IlusRendimiento } from '../components/ilustraciones'

export default function Control() {
  const { codigo, refrescar, avisar } = useEstado()
  const { datos, setDatos } = useDatos(() => api.control(codigo), [codigo])
  const { datos: parametros } = useDatos(api.parametros, [])

  if (!datos) return <><Cargando alto={80} /><Cargando alto={110} /><Cargando alto={400} /></>

  const { cotizacion: cot, control: ctrl, ejecucion } = datos
  // Lo escrito a mano por rubro. El desgaste registrado de herramientas NO va aquí: el sistema lo suma solo.
  const gastosActuales: Record<string, number> = Object.fromEntries(cot.rubros.map(r => [r.codigo, datos.gastos_manuales?.[r.codigo] ?? 0]))
  const desgastePorRubro = (datos.desgaste ?? []).reduce<Record<string, number>>((acc, d) => {
    if (d.real != null) acc[d.rubro] = (acc[d.rubro] ?? 0) + d.real
    return acc
  }, {})

  const usarHerramienta = async (fn: () => Promise<ControlRespuesta>, msg: string) => {
    try { setDatos(await fn()); refrescar(); avisar(msg) } catch (e) { avisar((e as Error).message, true); throw e }
  }
  const ej = ejecucion ?? { metros_reales: cot.actividad.metros, dias_reales: cot.actividad.dias }

  const guardar = async (cambio: Partial<{ metros_reales: number; dias_reales: number; gastos: Record<string, number> }>, msg: string) => {
    try {
      const r: ControlRespuesta = await api.guardarEjecucion(codigo, {
        metros_reales: cambio.metros_reales ?? ej.metros_reales,
        dias_reales: cambio.dias_reales ?? ej.dias_reales,
        gastos: { ...gastosActuales, ...(cambio.gastos ?? {}) },
      })
      setDatos(r)
      refrescar()
      avisar(msg)
    } catch (e) {
      avisar((e as Error).message, true)
      throw e
    }
  }

  const umbral = (clave: string, def: number) => parametros?.find(p => p.clave === clave)?.valor ?? def

  return (
    <>
      <CabezaCotizacion modo="control" codigo={cot.codigo} titulo={cot.nombre}
        descripcion="Registra lo que realmente se gastó en obra y el sistema dice, rubro por rubro, si vamos bien o mal y cuánta utilidad se perdió." />

      {ctrl ? <KpisControl ctrl={ctrl} /> : null}

      {/* ------------------------------------------------ Registro de ejecución */}
      <Card title="Ejecución real de la obra" subtitle="Datos que reporta el residente de obra. Se guardan al salir de cada campo.">
        <div className="grid grid-2">
          <CampoNumero label="Metros perforados reales" valor={ej.metros_reales} sufijo="m" min={0.01}
            onGuardar={v => guardar({ metros_reales: v }, 'Metros reales actualizados')} />
          <CampoNumero label="Días reales de ejecución" valor={ej.dias_reales} sufijo="días" min={0.01}
            hint={`Planeado: ${numero(cot.actividad.dias)} días`}
            onGuardar={v => guardar({ dias_reales: v }, 'Días reales actualizados')} />
        </div>
        <hr className="divider" />
        <div className="grid grid-3">
          {cot.rubros.map(r => (
            <CampoNumero key={r.codigo} label={`Gasto real · ${r.nombre}${desgastePorRubro[r.codigo] ? ' (sin herramientas)' : ''}`} prefijo="$" valor={gastosActuales[r.codigo] ?? 0}
              hint={desgastePorRubro[r.codigo]
                ? <>Presupuestado: {pesos(r.subtotal)} · <strong>+ {pesos(desgastePorRubro[r.codigo])}</strong> de desgaste se suma solo</>
                : `Presupuestado: ${pesos(r.subtotal)}`}
              onGuardar={v => guardar({ gastos: { [r.codigo]: v } }, `Gasto de ${r.nombre} actualizado`)} />
          ))}
        </div>

        {(datos.desgaste ?? []).length > 0 && <>
          <hr className="divider" />
          <div className="herramientas">
            <div className="herramientas__cabeza">
              <span className="herramientas__icono" aria-hidden><Wrench size={16} /></span>
              <div>
                <strong>Herramientas con vida útil</strong>
                <span>Registra cuántos metros perforó cada una y si alguna se dañó. Su desgaste se descuenta de la vida útil y se suma solo al gasto real del rubro.</span>
              </div>
            </div>
            {datos.desgaste.map(d => (
              <Herramienta key={d.item} d={d} metrosObra={ej.metros_reales}
                onRegistrar={(m, b) => usarHerramienta(() => api.registrarDesgaste(codigo, d.item, m, b), `Uso de ${d.nombre} registrado`)}
                onQuitar={() => usarHerramienta(() => api.quitarDesgaste(codigo, d.item), `Registro de ${d.nombre} quitado`)} />
            ))}
          </div>
        </>}
      </Card>

      {ctrl && (
        <>
          <div className="grid grid-main grid--estirar">
            <Card className="card--llena" title="Comparación por rubro" subtitle={`Semáforo: verde ≤ ${numero(umbral('umbral_verde', 0))} % · amarillo hasta ${numero(umbral('umbral_amarillo', 10))} % · rojo si lo supera`}>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Rubro</th>
                      <th className="right">Presupuestado</th>
                      <th className="right">Real</th>
                      <th className="right">Diferencia</th>
                      <th className="right">Desviación</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ctrl.rubros.map(r => (
                      <tr key={r.codigo}>
                        <td style={{ fontWeight: 500 }}>{r.nombre}</td>
                        <td className="right">{pesos(r.presupuestado)}</td>
                        <td className="right">{pesos(r.real)}</td>
                        <td className="right">{pesosSigno(r.diferencia)}</td>
                        <td className="right" style={{ fontWeight: 500 }}>{pctSigno(r.desviacion_pct)}</td>
                        <td><SemaforoBadge valor={r.semaforo} /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Total costos directos</td>
                      <td className="right">{pesos(ctrl.presupuestado_total)}</td>
                      <td className="right">{pesos(ctrl.real_total)}</td>
                      <td className="right">{pesosSigno(ctrl.sobrecosto)}</td>
                      <td className="right">{pctSigno(ctrl.sobrecosto_pct)}</td>
                      <td><SemaforoBadge valor={ctrl.semaforo_total} /></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>

            <div className="stack">
              <CascadaUtilidad ctrl={ctrl} />
              <Card title="Rendimiento" subtitle="El indicador que más mira el director de obra" actions={<SemaforoBadge valor={ctrl.rendimiento.semaforo} texto={ctrl.rendimiento.desviacion_pct < 0 ? 'Bajo lo planeado' : 'En meta'} />}>
                <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
                  <span className="hero-number">{numero(ctrl.rendimiento.real)}</span>
                  <span className="muted">m/día reales</span>
                </div>
                <div className="ledger">
                  <div className="ledger__row"><span>Planeado</span><span className="num">{numero(ctrl.rendimiento.planeado)} m/día</span></div>
                  <div className="ledger__row"><span>Diferencia</span><span className="num">{numero(ctrl.rendimiento.diferencia)} m/día</span></div>
                  <div className="ledger__row"><span>Desviación</span><span className="num">{pctSigno(ctrl.rendimiento.desviacion_pct)}</span></div>
                </div>
              </Card>
            </div>
          </div>

          <Card title="Presupuestado vs. real" subtitle="Pasa el cursor sobre un rubro para ver el detalle">
            <GraficoComparacion ctrl={ctrl} />
          </Card>

          <Hallazgos ctrl={ctrl} datos={datos} />

          <div className="grid grid-2">
            <Contexto titulo="Rendimiento: metros por día" tono="pink"
              arte={<IlusRendimiento metros={ej.metros_reales} diasPlan={cot.actividad.dias} diasReal={ej.dias_reales} />}
              puntos={[
                'Rendimiento = metros perforados ÷ días trabajados.',
                'Si el rendimiento cae, la obra dura más días: suben equipos, mano de obra y alimentación.',
                'Medirlo a diario permite reaccionar antes de que la pérdida sea un hecho.',
              ]} />
            <Contexto titulo="Bitácora y semáforo" arte={<IlusControl />}
              puntos={[
                'El residente registra en la bitácora lo que pasa y lo que se gasta cada día.',
                'Comparar contra el presupuesto por rubro muestra dónde está el problema, no solo cuánto.',
                'Sin este registro, la empresa depende de que contabilidad entregue los números semanas después.',
              ]} />
          </div>
        </>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ KPIs */

function KpisControl({ ctrl }: { ctrl: ControlObra }) {
  const c = ctrl.conteo_semaforos
  return (
    <Kpis>
      <Kpi icon={ctrl.sobrecosto > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />} label={ctrl.sobrecosto >= 0 ? 'Sobrecosto total' : 'Ahorro total'}
        value={pesos(Math.abs(ctrl.sobrecosto))}
        foot={<><SemaforoBadge valor={ctrl.semaforo_total} texto={pctSigno(ctrl.sobrecosto_pct)} />frente al CD presupuestado</>} />
      <Kpi icon={<PiggyBank size={14} />} label="Utilidad real" value={pesos(ctrl.utilidad_real)}
        foot={ctrl.utilidad_perdida > 0
          ? <><span className="badge badge--rojo">−{pesos(ctrl.utilidad_perdida)}</span>{pct(ctrl.utilidad_perdida_pct)} perdida</>
          : <><span className="badge badge--verde">Intacta</span>los imprevistos cubrieron todo</>} />
      <Kpi icon={<Gauge size={14} />} label="Rendimiento real" value={`${numero(ctrl.rendimiento.real)} m/día`}
        foot={<><SemaforoBadge valor={ctrl.rendimiento.semaforo} texto={pctSigno(ctrl.rendimiento.desviacion_pct)} />vs. {numero(ctrl.rendimiento.planeado)} planeado</>} />
      <Kpi icon={<ShieldAlert size={14} />} label="Rubros por estado"
        value={<span className="row" style={{ gap: 14 }}>
          <span title="Rojo">{c.rojo}<span className="dot" style={{ background: 'var(--semaforo-rojo)', marginLeft: 6 }} /></span>
          <span title="Amarillo">{c.amarillo}<span className="dot" style={{ background: 'var(--semaforo-amarillo)', marginLeft: 6 }} /></span>
          <span title="Verde">{c.verde}<span className="dot" style={{ background: 'var(--semaforo-verde)', marginLeft: 6 }} /></span>
        </span>}
        foot="rojo · amarillo · verde" />
    </Kpis>
  )
}

/* ------------------------------------------------------------------ Imprevistos → utilidad */

function CascadaUtilidad({ ctrl }: { ctrl: ControlObra }) {
  const usoImprevistos = ctrl.imprevistos > 0 ? Math.min(100, (ctrl.imprevistos_usados / ctrl.imprevistos) * 100) : 0
  const utilRestante = ctrl.utilidad_presupuestada > 0 ? Math.max(0, (ctrl.utilidad_real / ctrl.utilidad_presupuestada) * 100) : 0
  return (
    <Card tone="dark" title="De los imprevistos a la utilidad" subtitle="El sobrecosto se cubre primero con imprevistos; el exceso sale de la utilidad">
      <div className="ledger">
        <div className="ledger__row"><span>Sobrecosto neto</span><span className="num">{pesosSigno(ctrl.sobrecosto)}</span></div>
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <div className="row-between small"><span>Imprevistos usados</span><span className="num">{pesos(ctrl.imprevistos_usados)} de {pesos(ctrl.imprevistos)}</span></div>
        <div className="progress" style={{ background: '#2A2A28' }}><span style={{ width: `${usoImprevistos}%`, background: 'var(--accent-pink)' }} /></div>
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <div className="row-between small"><span>Exceso descontado de la utilidad</span><span className="num">{pesos(ctrl.exceso_sobre_imprevistos)}</span></div>
        <div className="progress" style={{ background: '#2A2A28' }}>
          <span style={{ width: `${utilRestante}%`, background: 'var(--ok-fg)' }} />
          {ctrl.utilidad_perdida > 0 && <span style={{ width: `${100 - utilRestante}%`, background: '#E7796B' }} />}
        </div>
        <div className="row-between meta" style={{ color: '#B5B5B0' }}><span>Utilidad que queda</span><span>Perdida</span></div>
      </div>
      <div className="ledger__total">
        <span className="muted small">Utilidad real</span>
        <span className="hero-number" style={{ fontSize: 28 }}>{pesos(ctrl.utilidad_real)}</span>
      </div>
      <div className="small muted" style={{ textAlign: 'right', marginTop: -8 }}>Presupuestada: {pesos(ctrl.utilidad_presupuestada)}</div>
    </Card>
  )
}

/* ------------------------------------------------------------------ Gráfico de barras pareadas */

function GraficoComparacion({ ctrl }: { ctrl: ControlObra }) {
  const [activo, setActivo] = useState<string | null>(null)
  const max = Math.max(...ctrl.rubros.flatMap(r => [r.presupuestado, r.real]), 1)
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row small" style={{ gap: 18 }} aria-hidden>
        <span className="row"><span className="dot" style={{ background: 'var(--serie-presupuestado)', borderRadius: 3 }} />Presupuestado</span>
        <span className="row"><span className="dot" style={{ background: 'var(--serie-real)', borderRadius: 3 }} />Real</span>
      </div>
      <div className="stack" style={{ gap: 10 }} role="list">
        {ctrl.rubros.map(r => (
          <div key={r.codigo} role="listitem" tabIndex={0}
            onMouseEnter={() => setActivo(r.codigo)} onMouseLeave={() => setActivo(null)}
            onFocus={() => setActivo(r.codigo)} onBlur={() => setActivo(null)}
            aria-label={`${r.nombre}: presupuestado ${pesos(r.presupuestado)}, real ${pesos(r.real)}, desviación ${pctSigno(r.desviacion_pct)}`}
            style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 180px) 1fr auto', gap: 14, alignItems: 'center', padding: '6px 8px', margin: '0 -8px', borderRadius: 12, background: activo === r.codigo ? 'var(--surface-tertiary)' : 'transparent', position: 'relative', outline: 'none' }}>
            <span className="small" style={{ fontWeight: 500 }}>{r.nombre}</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ height: 9, width: `${(r.presupuestado / max) * 100}%`, background: 'var(--serie-presupuestado)', borderRadius: '0 4px 4px 0', minWidth: 2 }} />
              <span style={{ height: 9, width: `${(r.real / max) * 100}%`, background: 'var(--serie-real)', borderRadius: '0 4px 4px 0', minWidth: 2 }} />
            </div>
            <SemaforoBadge valor={r.semaforo} texto={pctSigno(r.desviacion_pct, 1)} />
            {activo === r.codigo && (
              <div role="tooltip" style={{ position: 'absolute', right: 120, top: -54, background: 'var(--primary)', color: 'var(--white)', padding: '8px 12px', borderRadius: 12, fontSize: 12, zIndex: 5, pointerEvents: 'none', boxShadow: 'var(--shadow-hover)', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 600, marginBottom: 2 }}>{r.nombre}</div>
                <div className="num">Presupuestado {pesos(r.presupuestado)} · Real {pesos(r.real)}</div>
                <div className="num" style={{ color: '#B5B5B0' }}>Diferencia {pesosSigno(r.diferencia)}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Lectura automática */

function Hallazgos({ ctrl, datos }: { ctrl: ControlObra; datos: ControlRespuesta }) {
  const cot = datos.cotizacion
  const ej = datos.ejecucion!
  const diasExtra = ej.dias_reales - cot.actividad.dias
  const rojos = ctrl.rubros.filter(r => r.semaforo === 'rojo').sort((a, b) => b.diferencia - a.diferencia)
  const ahorros = ctrl.rubros.filter(r => r.diferencia < 0)
  const mayor = [...ctrl.rubros].sort((a, b) => b.diferencia - a.diferencia)[0]

  const items: string[] = []
  if (diasExtra > 0) items.push(`La obra tomó ${numero(diasExtra)} día(s) más de lo planeado (${numero(ej.dias_reales)} vs. ${numero(cot.actividad.dias)}). Los rubros que se pagan por día —equipos, mano de obra y alimentación— crecen con cada día adicional.`)
  if (diasExtra < 0) items.push(`La obra terminó ${numero(-diasExtra)} día(s) antes de lo planeado.`)
  if (rojos.length) items.push(`Rubros en rojo: ${rojos.map(r => `${r.nombre} (${pctSigno(r.desviacion_pct)})`).join(', ')}.`)
  if (mayor && mayor.diferencia > 0) items.push(`El mayor sobrecosto en pesos está en ${mayor.nombre}: ${pesosSigno(mayor.diferencia)}.`)
  if (ahorros.length) items.push(`Ahorros que compensan parte del sobrecosto: ${ahorros.map(r => `${r.nombre} (${pesosSigno(r.diferencia)})`).join(', ')}.`)
  if (ctrl.utilidad_perdida > 0) items.push(`Los imprevistos (${pesos(ctrl.imprevistos)}) no alcanzaron: se perdieron ${pesos(ctrl.utilidad_perdida)} de utilidad (${pct(ctrl.utilidad_perdida_pct)}).`)
  else if (ctrl.sobrecosto > 0) items.push(`Los imprevistos absorbieron todo el sobrecosto; quedan ${pesos(ctrl.imprevistos_sobrantes)} sin usar.`)

  if (!items.length) return null
  return (
    <Card tone="yellow" title={<span className="row"><Lightbulb size={15} />Lectura de la obra</span>} subtitle="Resumen generado a partir de los datos registrados">
      <ul className="context__list">{items.map((t, i) => <li key={i}><span>{t}</span></li>)}</ul>
    </Card>
  )
}


/** Una herramienta con vida útil: presupuesto vs. uso real y el desgaste que se suma al gasto. */
function Herramienta({ d, metrosObra, onRegistrar, onQuitar }: {
  d: DesgasteHerramienta
  metrosObra: number
  onRegistrar: (metros: number, bajas: number) => Promise<void>
  onQuitar: () => Promise<void>
}) {
  const consumo = Math.min(d.vida_consumida_pct ?? 0, 100)
  const restante = d.metros_usados != null ? Math.max(d.vida_util_m - (d.factor * d.metros_usados) % d.vida_util_m, 0) : null
  const diferencia = d.real != null ? d.real - d.presupuestado : 0

  return (
    <div className={`herramienta ${d.registrado ? 'is-registrada' : ''}`}>
      <div className="herramienta__info">
        <strong>{d.nombre}</strong>
        <span>{pesos(d.precio_unitario)} · vida útil {numero(d.vida_util_m)} m</span>
        <span className="herramienta__plan">Presupuestado: {numero(d.metros_presupuestados)} m → {pesos(d.presupuestado)}</span>
      </div>

      {d.registrado ? <>
        <div className="herramienta__campos">
          <CampoNumero label="Metros perforados con ella" sufijo="m" valor={d.metros_usados ?? 0} min={0}
            onGuardar={v => onRegistrar(v, d.bajas)} />
          <CampoNumero label="Dañadas o perdidas" sufijo="und." valor={d.bajas} min={0} paso={1}
            hint="Cada una se cobra completa"
            onGuardar={v => onRegistrar(d.metros_usados ?? 0, Math.round(v))} />
        </div>
        <div className="herramienta__resultado">
          <span className="herramienta__etq">Vida consumida</span>
          <span className="herramienta__barra" role="img" aria-label={`${numero(consumo, 1)} % de la vida útil`}>
            <span style={{ width: `${consumo}%` }} className={consumo >= 100 ? 'is-agotada' : ''} />
          </span>
          <span className="herramienta__nums">
            {numero(d.vida_consumida_pct ?? 0, 1)} %{restante != null && (d.vida_consumida_pct ?? 0) < 100 && <> · le quedan {numero(restante, 0)} m</>}
          </span>
          <span className="herramienta__etq">Desgaste real</span>
          <strong className="herramienta__costo">{pesos(d.real ?? 0)}</strong>
          <span className={`herramienta__dif ${diferencia > 0 ? 'is-mas' : 'is-menos'}`}>
            {diferencia === 0 ? 'Igual a lo presupuestado' : `${diferencia > 0 ? '+' : '−'}${pesos(Math.abs(diferencia))} vs. presupuestado`}
          </span>
        </div>
        <button className="icon-btn icon-btn--plain herramienta__quitar" onClick={onQuitar} title="Quitar registro (el gasto vuelve a ser solo el escrito a mano)"
          aria-label={`Quitar registro de ${d.nombre}`}><X size={15} /></button>
      </> : (
        <div className="herramienta__vacio">
          <span>Sin registrar: el gasto del rubro es solo lo escrito a mano.</span>
          <button className="btn btn--secondary btn--sm" onClick={() => onRegistrar(metrosObra, 0)}><Wrench size={14} />Registrar uso ({numero(metrosObra)} m)</button>
        </div>
      )}
    </div>
  )
}
