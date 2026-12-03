import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { numero } from '../lib/formato'
import { Card, CampoNumero, Cargando, Contexto, PageHead } from '../components/ui'
import { IlusAIU, IlusControl } from '../components/ilustraciones'

export default function Parametros() {
  const { refrescar, avisar } = useEstado()
  const { datos: params, setDatos: setParams } = useDatos(api.parametros, [])
  const { datos: tipos, setDatos: setTipos } = useDatos(api.tipos, [])
  const { datos: consumos, setDatos: setConsumos } = useDatos(api.combustible, [])
  const [nuevo, setNuevo] = useState({ d: '', g: '' })

  if (!params || !tipos || !consumos) return <><Cargando alto={80} /><Cargando alto={300} /></>

  const ejecutar = async (fn: () => Promise<unknown>, recargar: () => Promise<void>, msg: string) => {
    try { await fn(); await recargar(); refrescar(); avisar(msg) } catch (e) { avisar((e as Error).message, true); throw e }
  }
  const rParams = async () => setParams(await api.parametros())
  const rTipos = async () => setTipos(await api.tipos())
  const rConsumos = async () => setConsumos(await api.combustible())

  const aiu = params.filter(p => p.clave.startsWith('pct_'))
  const semaforo = params.filter(p => p.clave.startsWith('umbral_'))
  const valor = (k: string) => params.find(p => p.clave === k)?.valor ?? 0
  const tipoMat = tipos.find(t => t.codigo === 'construccion_materiales')?.pct_utilidad ?? 12

  const agregarDiametro = async (e: FormEvent) => {
    e.preventDefault()
    const d = Number(nuevo.d.replace(',', '.')), g = Number(nuevo.g.replace(',', '.'))
    if (!(d > 0 && g > 0)) { avisar('Diámetro y consumo deben ser números mayores que cero', true); return }
    await ejecutar(() => api.guardarConsumo({ diametro_pulg: d, galones_por_metro: g }), rConsumos, `Diámetro ${numero(d)}" guardado`).catch(() => {})
    setNuevo({ d: '', g: '' })
  }

  return (
    <>
      <PageHead
        eyebrow="Configuración del negocio"
        title="Parámetros"
        description="Porcentajes, utilidades por tipo de proyecto, consumo de combustible y límites del semáforo. Nada de esto está escrito en el código."
      />

      <div className="grid grid-3 grid--estirar">
        <Card id="aiu" title="AIU e IVA" subtitle="Porcentajes que se aplican sobre los costos directos (IVA: sobre la utilidad)">
          <div className="stack">
            {aiu.map(p => (
              <CampoNumero key={p.clave} label={p.nombre} hint={p.descripcion} valor={p.valor} sufijo="%" max={100}
                onGuardar={v => ejecutar(() => api.actualizarParametro(p.clave, v), rParams, `${p.nombre}: ${numero(v)} %`)} />
            ))}
          </div>
        </Card>

          <Card id="utilidad" title="Utilidad por tipo de proyecto" subtitle="Porcentaje de utilidad sobre CD según el tipo">
            <div className="stack">
              {tipos.map(t => (
                <CampoNumero key={t.codigo} label={t.nombre} valor={t.pct_utilidad} sufijo="%" max={100}
                  onGuardar={v => ejecutar(() => api.actualizarTipo(t.codigo, v), rTipos, `Utilidad de ${t.nombre}: ${numero(v)} %`)} />
              ))}
            </div>
          </Card>

          <Card id="semaforo" title="Límites del semáforo" subtitle="Desviación del gasto real frente al presupuesto">
            <div className="grid grid-2">
              {semaforo.map(p => (
                <CampoNumero key={p.clave} label={p.nombre.replace('Semáforo · límite', 'Límite')} hint={p.descripcion} valor={p.valor} sufijo="%" max={100}
                  onGuardar={v => ejecutar(() => api.actualizarParametro(p.clave, v), rParams, `${p.nombre}: ${numero(v)} %`)} />
              ))}
            </div>
            <div className="row wrap small">
              <span className="badge badge--verde">Verde ≤ {numero(valor('umbral_verde'))} %</span>
              <span className="badge badge--amarillo">Amarillo hasta {numero(valor('umbral_amarillo'))} %</span>
              <span className="badge badge--rojo">Rojo &gt; {numero(valor('umbral_amarillo'))} %</span>
            </div>
          </Card>
      </div>

      <Card id="combustible" title="Consumo de combustible del compresor" subtitle="Galones de ACPM por metro perforado según el diámetro. Agregar un diámetro aquí lo habilita en el cotizador.">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Diámetro</th><th className="right">Galones por metro</th><th className="right">Acciones</th></tr></thead>
            <tbody>
              {consumos.map(c => (
                <tr key={c.diametro_pulg}>
                  <td style={{ fontWeight: 500 }}>{numero(c.diametro_pulg)}"</td>
                  <td className="right">
                    <div style={{ display: 'inline-block' }}>
                      <CampoNumero size="sm" ancho={120} sufijo="gal" valor={c.galones_por_metro} min={0.0001}
                        ariaLabel={`Galones por metro para ${c.diametro_pulg} pulgadas`}
                        onGuardar={v => ejecutar(() => api.guardarConsumo({ diametro_pulg: c.diametro_pulg, galones_por_metro: v }), rConsumos, `Consumo de ${numero(c.diametro_pulg)}" actualizado`)} />
                    </div>
                  </td>
                  <td className="right">
                    <button className="icon-btn icon-btn--plain" aria-label={`Eliminar diámetro ${c.diametro_pulg}`}
                      onClick={() => confirm(`¿Eliminar el diámetro ${numero(c.diametro_pulg)}"?`) &&
                        ejecutar(() => api.borrarConsumo(c.diametro_pulg), rConsumos, 'Diámetro eliminado').catch(() => {})}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="row wrap" onSubmit={agregarDiametro} style={{ alignItems: 'flex-end', gap: 12 }}>
          <div className="field" style={{ width: 160 }}>
            <label className="field__label" htmlFor="nd">Nuevo diámetro (pulg.)</label>
            <input id="nd" className="input" inputMode="decimal" placeholder='Ej. 5' value={nuevo.d} onChange={e => setNuevo({ ...nuevo, d: e.target.value })} />
          </div>
          <div className="field" style={{ width: 180 }}>
            <label className="field__label" htmlFor="ng">Galones por metro</label>
            <input id="ng" className="input" inputMode="decimal" placeholder="Ej. 0,55" value={nuevo.g} onChange={e => setNuevo({ ...nuevo, g: e.target.value })} />
          </div>
          <button className="btn btn--primary" type="submit" style={{ height: 44 }}><Plus size={16} />Agregar</button>
        </form>
      </Card>

      <div className="grid grid-2">
        <Contexto titulo="El AIU en Colombia" tono="pink"
          arte={<IlusAIU a={valor('pct_administracion')} i={valor('pct_imprevistos')} u={tipoMat} iva={valor('pct_iva')} />}
          puntos={[
            'Administración: costos de oficina, gerencia, pólizas y gestión de la obra.',
            'Imprevistos: la reserva que absorbe sobrecostos (lluvias, daños, demoras).',
            'Utilidad: más alta cuando la base es pequeña (solo mano de obra) y más baja cuando incluye materiales.',
          ]} />
        <Contexto titulo="Los límites del semáforo" arte={<IlusControl />}
          puntos={[
            'Verde: el rubro gastó lo presupuestado o menos.',
            'Amarillo: se pasó, pero dentro de un margen tolerable que los imprevistos pueden cubrir.',
            'Rojo: desviación alta que exige revisar la causa con el residente.',
          ]} />
      </div>
    </>
  )
}
