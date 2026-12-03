import { useState, type FormEvent } from 'react'
import { Plus, Search, X } from 'lucide-react'
import { api, type ItemCatalogo } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { pesos, escribirPesos } from '../lib/formato'
import { Aparece, Card, CampoNumero, Cargando, Contexto, PageHead, Pills } from '../components/ui'
import { IlusCatalogo } from '../components/ilustraciones'

const COLOR_RUBRO: Record<string, string> = {
  equipos: 'badge--lavender',
  materiales: 'badge--pink',
  mano_obra: 'badge--yellow',
}

export default function Catalogo() {
  const { refrescar, avisar } = useEstado()
  const { datos: items, setDatos } = useDatos(api.catalogo, [])
  const { datos: rubros } = useDatos(api.rubros, [])
  const [filtro, setFiltro] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [creando, setCreando] = useState(false)

  if (!items || !rubros) return <><Cargando alto={80} /><Cargando alto={500} /></>

  const recargar = async () => { setDatos(await api.catalogo()); refrescar() }

  const guardarPrecio = async (item: ItemCatalogo, precio: number, vida?: number) => {
    try {
      await api.actualizarItem(item.codigo, precio, vida ?? item.vida_util_m)
      await recargar()
      avisar(`${item.nombre} actualizado · todas las cotizaciones se recalcularon`)
    } catch (e) { avisar((e as Error).message, true); throw e }
  }

  const q = busqueda.trim().toLowerCase()
  const visibles = items.filter(i => (filtro === 'todos' || i.rubro === filtro) && (!q || i.nombre.toLowerCase().includes(q) || i.codigo.includes(q)))

  return (
    <>
      <PageHead
        eyebrow="Fuente única de precios"
        title="Catálogo de precios"
        description="Cada insumo tiene un solo precio. Las cotizaciones no copian el precio: lo consultan aquí. Al cambiarlo, todas se recalculan."
        actions={<button className="btn btn--primary" onClick={() => setCreando(true)}><Plus size={16} />Nuevo ítem</button>}
      />

      <Aparece abierto={creando}><NuevoItem rubros={rubros} onCerrar={() => setCreando(false)} onCreado={async () => { setCreando(false); await recargar() }} /></Aparece>

      <div className="row-between wrap">
        <Pills etiqueta="Filtrar por rubro" valor={filtro} onChange={setFiltro}
          opciones={[{ valor: 'todos', texto: 'Todos' }, ...rubros.map(r => ({ valor: r.codigo, texto: r.nombre }))]} />
        <div className="input-affix input-affix--pre" style={{ width: 260 }}>
          <Search size={15} className="input-affix__prefix" style={{ top: 14 }} />
          <input className="input" style={{ height: 40, paddingLeft: 36 }} placeholder="Buscar insumo" value={busqueda} onChange={e => setBusqueda(e.target.value)} aria-label="Buscar insumo" />
        </div>
      </div>

      <Card title={`${visibles.length} insumos`} subtitle="Edita el precio y presiona Enter o sal del campo para guardar">
        {visibles.length === 0 ? (
          <div className="empty"><Search size={22} /><span>No hay insumos que coincidan con la búsqueda.</span></div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Insumo</th>
                  <th>Rubro</th>
                  <th>Unidad</th>
                  <th className="right">Precio unitario</th>
                  <th className="right">Vida útil</th>
                  <th className="right">Usado en</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map(i => (
                  <tr key={i.codigo}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{i.nombre}</div>
                      <div className="meta">{i.codigo} · actualizado {new Date(i.actualizado_en.replace(' ', 'T') + 'Z').toLocaleDateString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                    </td>
                    <td><span className={`badge ${COLOR_RUBRO[i.rubro] ?? ''}`}>{i.rubro_nombre}</span></td>
                    <td className="muted">{i.unidad}</td>
                    <td className="right">
                      <div style={{ display: 'inline-block' }}>
                        <CampoNumero size="sm" ancho={140} prefijo="$" valor={i.precio_unitario} min={0.01}
                          ariaLabel={`Precio de ${i.nombre}`} onGuardar={v => guardarPrecio(i, v)} />
                      </div>
                    </td>
                    <td className="right">
                      {i.vida_util_m !== null ? (
                        <div style={{ display: 'inline-block' }}>
                          <CampoNumero size="sm" ancho={110} sufijo="m" valor={i.vida_util_m} min={0.01}
                            ariaLabel={`Vida útil de ${i.nombre}`} onGuardar={v => guardarPrecio(i, i.precio_unitario, v)} />
                        </div>
                      ) : <span className="meta">—</span>}
                    </td>
                    <td className="right muted">{i.usos} {i.usos === 1 ? 'línea' : 'líneas'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Contexto titulo="Por qué un catálogo único" tono="yellow" arte={<IlusCatalogo />}
        puntos={[
          'Hoy la empresa tiene el precio del cemento escrito en cada hoja de Excel: si sube, hay que corregirlo a mano en todas.',
          'Aquí el precio vive en un solo lugar. Las cotizaciones guardan qué insumo usan, no cuánto costaba.',
          'En ingeniería esto es la base de los APU (análisis de precios unitarios): insumos con precio, unidad y rendimiento.',
        ]} />
    </>
  )
}

function NuevoItem({ rubros, onCerrar, onCreado }: { rubros: { codigo: string; nombre: string }[]; onCerrar: () => void; onCreado: () => void }) {
  const { avisar } = useEstado()
  const [f, setF] = useState({ nombre: '', rubro: rubros[0]?.codigo ?? '', unidad: '', precio: '', vida: '' })
  const [enviando, setEnviando] = useState(false)

  const codigo = f.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)
  const precio = Number(f.precio.replace(/\./g, '').replace(',', '.'))
  const vida = f.vida ? Number(f.vida.replace(',', '.')) : null
  const valido = f.nombre.trim().length >= 2 && codigo.length >= 2 && f.unidad.trim() && precio > 0 && (vida === null || vida > 0)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!valido) return
    setEnviando(true)
    try {
      await api.crearItem({ codigo, nombre: f.nombre.trim(), rubro: f.rubro, unidad: f.unidad.trim(), precio_unitario: precio, vida_util_m: vida })
      avisar(`${f.nombre} agregado al catálogo`)
      onCreado()
    } catch (err) { avisar((err as Error).message, true) } finally { setEnviando(false) }
  }

  return (
    <Card title="Nuevo insumo" actions={<button className="icon-btn icon-btn--plain" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>}>
      <form onSubmit={enviar} className="stack">
        <div className="grid grid-3">
          <div className="field">
            <label className="field__label" htmlFor="ni-nombre">Nombre</label>
            <input id="ni-nombre" className="input" placeholder="Ej. Broca de 6&quot;" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} autoFocus />
            <span className="field__hint">Código: {codigo || '—'}</span>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="ni-rubro">Rubro</label>
            <select id="ni-rubro" className="select" value={f.rubro} onChange={e => setF({ ...f, rubro: e.target.value })}>
              {rubros.map(r => <option key={r.codigo} value={r.codigo}>{r.nombre}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="ni-unidad">Unidad</label>
            <input id="ni-unidad" className="input" placeholder="día, metro, unidad…" value={f.unidad} onChange={e => setF({ ...f, unidad: e.target.value })} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="ni-precio">Precio unitario (COP)</label>
            <input id="ni-precio" className="input" inputMode="numeric" placeholder="0" value={f.precio} onChange={e => escribirPesos(e.target, v => setF(x => ({ ...x, precio: v })))} />
            <span className="field__hint">{precio > 0 ? pesos(precio) : ' '}</span>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="ni-vida">Vida útil en metros (opcional)</label>
            <input id="ni-vida" className="input" inputMode="decimal" placeholder="Solo herramientas de desgaste" value={f.vida} onChange={e => setF({ ...f, vida: e.target.value })} />
          </div>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--secondary" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={!valido || enviando}>Agregar al catálogo</button>
        </div>
      </form>
    </Card>
  )
}
