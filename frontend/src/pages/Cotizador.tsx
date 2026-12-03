import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { Copy, Ruler, CalendarDays, Wallet, Receipt, Lock } from 'lucide-react'
import { api, type Cotizacion as TCot, type LineaCalculada } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { pesos, pesosExactos, pct, numero } from '../lib/formato'
import { Card, CampoNumero, Cargando, Contexto, Kpi, Kpis, Pills } from '../components/ui'
import { CabezaCotizacion } from '../components/CabezaCotizacion'
import { IlusBroca, IlusCombustible, IlusPerforacion, IlusAIU } from '../components/ilustraciones'

const REGLA_TEXTO: Record<string, string> = {
  fija: 'Cantidad fija',
  por_dia: 'Unidades × días',
  por_metro: 'Por metro perforado',
  desgaste: 'Desgaste por metro',
  combustible: 'Metros × consumo del diámetro',
}

export default function Cotizador() {
  const { codigo, refrescar, avisar, setCodigo } = useEstado()
  const { datos: cot, setDatos } = useDatos(() => api.cotizacion(codigo), [codigo])
  const { datos: tipos } = useDatos(api.tipos, [])
  const { datos: consumos } = useDatos(api.combustible, [])
  const { datos: catalogo } = useDatos(api.catalogo, [])

  if (!cot) return <><Cargando alto={80} /><Cargando alto={110} /><Cargando alto={400} /></>

  const guardar = async (fn: () => Promise<TCot>, msg: string) => {
    try {
      const nueva = await fn()
      setDatos(nueva)
      refrescar()
      avisar(msg)
    } catch (e) {
      avisar((e as Error).message, true)
      throw e
    }
  }

  const cambiarActividad = (cambio: Parameters<typeof api.actualizarCotizacion>[1], msg: string) =>
    guardar(() => api.actualizarCotizacion(codigo, cambio), msg)

  const cambiarFactor = (linea: LineaCalculada, factor: number) =>
    guardar(
      () => api.reemplazarLineas(codigo, cot.lineas.map(l => ({
        item: l.codigo, regla: l.regla, nota: l.nota, factor: l.codigo === linea.codigo && l.regla === linea.regla ? factor : l.factor,
      }))),
      `${linea.nombre}: cantidad actualizada`,
    )

  const cambiarPrecio = async (linea: LineaCalculada, precio: number) => {
    const item = catalogo?.find(i => i.codigo === linea.codigo)
    try {
      await api.actualizarItem(linea.codigo, precio, item?.vida_util_m ?? null)
      setDatos(await api.cotizacion(codigo))
      refrescar()
      avisar(`Precio de ${linea.nombre} actualizado en el catálogo`)
    } catch (e) {
      avisar((e as Error).message, true)
      throw e
    }
  }

  const duplicar = async () => {
    try {
      const { codigo: nuevo } = await api.duplicar(codigo)
      setCodigo(nuevo)
      refrescar()
      avisar(`Cotización ${nuevo} creada`)
    } catch (e) { avisar((e as Error).message, true) }
  }

  const a = cot.actividad
  const broca = cot.lineas.find(l => l.regla === 'desgaste')
  const vidaBroca = catalogo?.find(i => i.codigo === broca?.codigo)?.vida_util_m ?? 1000
  const usosPorItem = Object.fromEntries((catalogo ?? []).map(i => [i.codigo, i.usos]))

  return (
    <>
      <CabezaCotizacion modo="cotizador" codigo={cot.codigo} titulo={cot.nombre} descripcion={cot.descripcion}
        acciones={<button className="btn btn--secondary btn--sm" onClick={duplicar}><Copy size={15} />Duplicar</button>} />

      <Kpis>
        <Kpi icon={<Receipt size={14} />} label="Valor total de la cotización" value={pesos(cot.total)} foot={<span className="num">{pesosExactos(cot.total)}</span>} />
        <Kpi icon={<Wallet size={14} />} label="Costos directos (CD)" value={pesos(cot.costos_directos)} foot="Suma de los 7 rubros" />
        <Kpi label="Utilidad" value={pesos(cot.utilidad)} foot={<><span className="badge badge--yellow">{pct(cot.porcentajes.utilidad, 0)} de CD</span>{a.tipo_proyecto_nombre}</>} />
        <Kpi icon={<Ruler size={14} />} label="Precio por metro perforado" value={pesos(cot.precio_por_metro)} foot={`${numero(a.metros)} m en ${numero(a.dias)} días`} />
      </Kpis>

      {/* ------------------------------------------------ Datos de la perforación */}
      <Card title="Datos de la perforación" subtitle="Cualquier cambio recalcula la cotización completa automáticamente.">
        <div className="grid grid-3" style={{ alignItems: 'start' }}>
          <CampoNumero label="Metros a perforar" valor={a.metros} sufijo="m" min={0.01}
            hint="Afecta broca, barra de anclaje y combustible"
            onGuardar={v => cambiarActividad({ metros: v }, 'Metros actualizados')} />
          <CampoNumero label="Duración planeada" valor={a.dias} sufijo="días" min={0.01}
            hint="Afecta equipos, mano de obra y alimentación"
            onGuardar={v => cambiarActividad({ dias: v }, 'Duración actualizada')} />
          <div className="field">
            <span className="field__label">Diámetro de perforación</span>
            <Pills etiqueta="Diámetro" valor={a.diametro_pulg}
              opciones={(consumos ?? []).map(c => ({ valor: c.diametro_pulg, texto: `${numero(c.diametro_pulg)}"` }))}
              onChange={v => cambiarActividad({ diametro_pulg: v }, `Diámetro cambiado a ${numero(v)}"`).catch(() => {})} />
            <span className="field__hint">
              {a.galones_por_metro !== null ? `${numero(a.galones_por_metro)} gal/m de ACPM · ` : ''}
              <Link to="/parametros" style={{ textDecoration: 'underline' }}>agregar diámetros</Link>
            </span>
          </div>
        </div>
        <div className="field">
          <span className="field__label">Tipo de proyecto</span>
          <Pills etiqueta="Tipo de proyecto" valor={a.tipo_proyecto}
            opciones={(tipos ?? []).map(t => ({ valor: t.codigo, texto: `${t.nombre} · ${numero(t.pct_utilidad)} %` }))}
            onChange={v => cambiarActividad({ tipo_proyecto: v }, 'Tipo de proyecto actualizado').catch(() => {})} />
          <span className="field__hint">Define el porcentaje de utilidad sobre los costos directos.</span>
        </div>
      </Card>

      <div className="grid grid-main">
        {/* ------------------------------------------------ Detalle */}
        <Card title="Detalle de costos directos" subtitle="Precios tomados del catálogo único. Al editar un precio aquí se actualiza el catálogo.">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Ítem</th>
                  <th>Cálculo de la cantidad</th>
                  <th className="right">Cantidad</th>
                  <th className="right">Precio unitario</th>
                  <th className="right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {cot.rubros.map(r => (
                  <Fragment key={r.codigo}>
                    <tr className="group">
                      <td colSpan={4}>{r.nombre} <span className="muted" style={{ fontWeight: 400 }}>· {pct(r.participacion_pct, 1)} del CD</span></td>
                      <td className="right">{pesos(r.subtotal)}</td>
                    </tr>
                    {cot.lineas.filter(l => l.rubro === r.codigo).map(l => {
                      const editable = l.regla === 'fija' || l.regla === 'por_dia' || l.regla === 'por_metro'
                      return (
                        <tr key={`${l.codigo}-${l.regla}`}>
                          <td>
                            <div style={{ fontWeight: 500 }}>{l.nombre}</div>
                            <div className="meta">{l.nota}</div>
                          </td>
                          <td>
                            <div className="row" style={{ gap: 6 }}>
                              {editable ? (
                                <CampoNumero size="sm" ancho={70} valor={l.factor} ariaLabel={`Cantidad base de ${l.nombre}`}
                                  onGuardar={v => cambiarFactor(l, v)} />
                              ) : <Lock size={12} className="muted" aria-label="Calculado automáticamente" />}
                              <span className="small muted">{l.detalle}</span>
                            </div>
                            <div className="meta" style={{ marginTop: 2 }}>{REGLA_TEXTO[l.regla]}</div>
                          </td>
                          <td className="right">{numero(l.cantidad, 4)} <span className="meta">{l.unidad}</span></td>
                          <td className="right">
                            <div style={{ display: 'inline-block' }} title={usosPorItem[l.codigo] > 1 ? `Usado en ${usosPorItem[l.codigo]} líneas de cotización` : undefined}>
                              <CampoNumero size="sm" ancho={118} prefijo="$" valor={l.precio_unitario} min={0.01}
                                ariaLabel={`Precio unitario de ${l.nombre}`} onGuardar={v => cambiarPrecio(l, v)} />
                            </div>
                          </td>
                          <td className="right" style={{ fontWeight: 500 }}>{pesos(l.subtotal)}</td>
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Total costos directos (CD)</td>
                  <td className="right">{pesos(cot.costos_directos)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        {/* ------------------------------------------------ Resumen AIU */}
        <div className="stack" style={{ position: 'sticky', top: 88 }}>
          <Card tone="dark" title="Resumen de la cotización" subtitle={`AIU · ${a.tipo_proyecto_nombre}`}>
            <div className="ledger">
              <div className="ledger__row"><span>Costos directos</span><span className="num">{pesos(cot.costos_directos)}</span></div>
              <div className="ledger__row"><span>Administración <span className="muted">· {pct(cot.porcentajes.administracion, 0)} CD</span></span><span className="num">{pesos(cot.administracion)}</span></div>
              <div className="ledger__row"><span>Imprevistos <span className="muted">· {pct(cot.porcentajes.imprevistos, 0)} CD</span></span><span className="num">{pesos(cot.imprevistos)}</span></div>
              <div className="ledger__row"><span>Utilidad <span className="muted">· {pct(cot.porcentajes.utilidad, 0)} CD</span></span><span className="num">{pesos(cot.utilidad)}</span></div>
              <div className="ledger__row"><span>IVA <span className="muted">· {pct(cot.porcentajes.iva, 0)} sobre U</span></span><span className="num">{pesosExactos(cot.iva)}</span></div>
            </div>
            <div className="ledger__total">
              <span className="muted small">Valor total</span>
              <span className="hero-number" style={{ fontSize: 30 }}>{pesos(cot.total)}</span>
            </div>
            <div className="small muted num" style={{ textAlign: 'right', marginTop: -8 }}>{pesosExactos(cot.total)}</div>
          </Card>

          <Card title="Composición del precio" subtitle="Cada bloque como parte del valor total">
            <ComposicionPrecio cot={cot} />
          </Card>
        </div>
      </div>

      {/* ------------------------------------------------ Contexto */}
      <div className="grid grid-2">
        <Contexto titulo="Desgaste de la broca" tono="pink" arte={<IlusBroca metros={a.metros} vida={vidaBroca} diametro={a.diametro_pulg} />}
          puntos={[
            'La broca dura cierta cantidad de metros antes de reemplazarse (vida útil).',
            'Una obra solo "gasta" una fracción de la broca, así que se cobra el desgaste, no la broca completa.',
            `Aquí: ${pesos(broca?.precio_unitario ?? 0)} ÷ ${numero(vidaBroca)} m × ${numero(a.metros)} m = ${pesos(broca?.subtotal ?? 0)}.`,
          ]} />
        <Contexto titulo="Combustible según el diámetro" tono="yellow" arte={<IlusCombustible consumos={consumos ?? []} diametro={a.diametro_pulg} />}
          puntos={[
            'El compresor quema ACPM para producir el aire que mueve la perforadora.',
            'Un hueco más ancho necesita más aire por metro, por eso consume más galones.',
            'Cambia el diámetro arriba: el combustible y el total se recalculan solos.',
          ]} />
        <Contexto titulo="Equipos en obra" arte={<IlusPerforacion />}
          puntos={[
            'Compresor y perforadora se alquilan por día: si la obra se alarga, cuestan más.',
            'El operador maneja la perforadora; los ayudantes instalan barras e inyectan la lechada.',
            'La movilización cuenta ida y regreso de los equipos.',
          ]} />
        <Contexto titulo="Cómo se arma el precio (AIU)" tono="pink" arte={<IlusAIU a={cot.porcentajes.administracion} i={cot.porcentajes.imprevistos} u={cot.porcentajes.utilidad} iva={cot.porcentajes.iva} />}
          puntos={[
            'A cubre la oficina y la gestión; I es la reserva para sobrecostos; U es la ganancia.',
            'En contratos de construcción con AIU en Colombia, el IVA se liquida solo sobre la utilidad.',
          ]} />
      </div>
    </>
  )
}

/** Barra apilada horizontal con los bloques del precio (CD, A, I, U, IVA). */
function ComposicionPrecio({ cot }: { cot: TCot }) {
  const partes = [
    { n: 'Costos directos', v: cot.costos_directos, c: '#4DA7D1' },
    { n: 'Administración', v: cot.administracion, c: '#C05A2E' },
    { n: 'Imprevistos', v: cot.imprevistos, c: '#8FBF72' },
    { n: 'Utilidad', v: cot.utilidad, c: '#2E6EA3' },
    { n: 'IVA', v: cot.iva, c: '#D97B56' },
  ]
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="progress" style={{ height: 14 }} role="img" aria-label="Composición del valor total">
        {partes.map(p => <span key={p.n} title={`${p.n}: ${pesos(p.v)} (${pct((p.v / cot.total) * 100, 1)})`} style={{ width: `${(p.v / cot.total) * 100}%`, background: p.c }} />)}
      </div>
      <div className="ledger">
        {partes.map(p => (
          <div className="ledger__row" key={p.n} style={{ padding: '6px 0', borderBottom: 0 }}>
            <span className="row"><span className="dot" style={{ background: p.c, border: '1px solid rgba(11, 20, 43, 0.08)' }} />{p.n}</span>
            <span className="num muted small">{pct((p.v / cot.total) * 100, 1)}</span>
          </div>
        ))}
      </div>
      <p className="meta"><CalendarDays size={10} style={{ verticalAlign: -1 }} /> Los porcentajes se editan en <Link to="/parametros" style={{ textDecoration: 'underline' }}>Parámetros</Link>.</p>
    </div>
  )
}
