// Rubros y tipos de proyecto: las dos listas maestras con las que se arma cada cotización.
//  · Rubros: agrupan los ítems del catálogo y son las filas del control presupuesto vs. real.
//    Se crean, renombran, reordenan y borran (si no tienen ítems ni gasto registrado).
//  · Tipos de proyecto: definen el % de utilidad. Se crean, editan y borran (si ninguna cotización los usa).

import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronRight, Layers, Pencil, Plus, Tags, Trash2, X } from 'lucide-react'
import { api, type ItemCatalogo, type Rubro, type TipoProyecto } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { escribirPesos, numero, pesos } from '../lib/formato'
import { Card, Cargando, PageHead } from '../components/ui'

export default function Maestros() {
  const { refrescar, avisar } = useEstado()
  const { datos } = useDatos(() => Promise.all([api.rubros(), api.tipos(), api.catalogo()]), [])

  /** Ejecuta un cambio, avisa y recarga todo (también el catálogo, el cotizador y el control). */
  const ejecutar = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); refrescar(); avisar(ok); return true } catch (e) { avisar((e as Error).message, true); return false }
  }

  if (!datos) return <><Cargando alto={90} /><Cargando alto={420} /></>
  const [rubros, tipos, catalogo] = datos

  return (
    <>
      <PageHead eyebrow="Configuración del negocio" title="Rubros y tipos de proyecto"
        description="Los rubros agrupan los ítems del catálogo y son las filas del control de obra. Los tipos de proyecto fijan el porcentaje de utilidad de cada cotización." />

      <Rubros rubros={rubros} items={catalogo} ejecutar={ejecutar} />
      <Tipos tipos={tipos} ejecutar={ejecutar} />
    </>
  )
}

type Ejecutar = (fn: () => Promise<unknown>, ok: string) => Promise<boolean>

// ---------------------------------------------------------------- Rubros (lista + detalle con sus ítems)

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const aCodigo = (t: string) => sinTildes(t).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)
const aNumero = (t: string) => Number(t.replace(/\./g, '').replace(',', '.'))
const enTexto = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 })

function Rubros({ rubros, items, ejecutar }: { rubros: Rubro[]; items: ItemCatalogo[]; ejecutar: Ejecutar }) {
  const [sel, setSel] = useState(rubros[0]?.codigo)
  const [nuevo, setNuevo] = useState('')
  const [renombrando, setRenombrando] = useState(false)
  const actual = rubros.find(r => r.codigo === sel) ?? rubros[0]
  const i = rubros.findIndex(r => r.codigo === actual?.codigo)
  const suyos = items.filter(it => it.rubro === actual?.codigo)

  const mover = (d: -1 | 1) => {
    const orden = rubros.map(r => r.codigo)
    ;[orden[i], orden[i + d]] = [orden[i + d], orden[i]]
    ejecutar(() => api.ordenarRubros(orden), 'Orden de rubros actualizado')
  }
  const crear = async (e: FormEvent) => {
    e.preventDefault()
    const n = nuevo.trim()
    if (n.length < 2) return
    let codigo = ''
    const ok = await ejecutar(async () => { codigo = (await api.crearRubro(n)).codigo }, `Rubro «${n}» creado`)
    if (ok) { setNuevo(''); setSel(codigo) }
  }
  const bloqueo = !actual ? '' : actual.items ? 'Tiene ítems: muévelos a otro rubro o bórralos primero'
    : rubros.length <= 1 ? 'Debe quedar al menos un rubro' : ''

  return (
    <Card id="rubros" className="rubros" title={<span className="maestro__titulo"><Layers size={16} />Rubros <span className="cartera__n">{rubros.length}</span></span>}
      subtitle="Elige un rubro para ver y editar sus ítems. El orden es el de la cotización y el control.">
      <div className="rubros__cuerpo">
        {/* Lista de rubros */}
        <div className="rubros__lista">
          <ul>
            {rubros.map((r, n) => (
              <li key={r.codigo}>
                <button className={`rubros__opcion ${r.codigo === actual?.codigo ? 'is-activo' : ''}`} onClick={() => { setSel(r.codigo); setRenombrando(false) }}>
                  <span className="maestro__num">{n + 1}</span>
                  <span className="rubros__opcion-nombre">{r.nombre}</span>
                  <span className="maestro__chip">{r.items ?? 0}</span>
                  <ChevronRight size={15} className="rubros__chev" />
                </button>
              </li>
            ))}
          </ul>
          <form className="maestro__nuevo" onSubmit={crear}>
            <input className="input" placeholder="Nuevo rubro" value={nuevo} maxLength={80} onChange={e => setNuevo(e.target.value)} aria-label="Nombre del nuevo rubro" />
            <button className="btn btn--primary" type="submit" disabled={nuevo.trim().length < 2} aria-label="Agregar rubro"><Plus size={16} /></button>
          </form>
        </div>

        {/* Detalle del rubro elegido */}
        {actual && (
          <div className="rubros__detalle" key={actual.codigo}>
            <div className="rubros__cabeza">
              {renombrando
                ? <Renombrar nombre={actual.nombre} onCancelar={() => setRenombrando(false)}
                    onGuardar={async n => { if (await ejecutar(() => api.actualizarRubro(actual.codigo, n), `Rubro renombrado a «${n}»`)) setRenombrando(false) }} />
                : <div className="rubros__titulo">
                    <span className="rubros__paso">Rubro {i + 1} de {rubros.length}</span>
                    <h3>{actual.nombre}</h3>
                    <span className="rubros__meta">{suyos.length === 1 ? '1 ítem' : `${suyos.length} ítems`} en el catálogo</span>
                  </div>}
              {!renombrando && <div className="maestro__acciones">
                <button className="icon-btn icon-btn--plain" disabled={i === 0} onClick={() => mover(-1)} title="Subir en el orden" aria-label="Subir"><ArrowUp size={15} /></button>
                <button className="icon-btn icon-btn--plain" disabled={i === rubros.length - 1} onClick={() => mover(1)} title="Bajar en el orden" aria-label="Bajar"><ArrowDown size={15} /></button>
                <button className="btn btn--secondary btn--sm" onClick={() => setRenombrando(true)}><Pencil size={14} />Renombrar</button>
                <button className="btn btn--secondary btn--sm maestro__borrar-btn" disabled={!!bloqueo} title={bloqueo || 'Borrar rubro'}
                  onClick={() => confirm(`¿Borrar el rubro «${actual.nombre}»?`) && ejecutar(() => api.borrarRubro(actual.codigo), 'Rubro borrado')}>
                  <Trash2 size={14} />Borrar
                </button>
              </div>}
            </div>

            <div className="table-wrap">
              <table className="table rubros__tabla">
                <thead>
                  <tr>
                    <th>Ítem</th>
                    <th>Unidad</th>
                    <th className="right">Precio unitario</th>
                    <th className="right">Vida útil</th>
                    <th>Mover a</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {suyos.length === 0 && (
                    <tr><td colSpan={6} className="muted small rubros__vacio">Este rubro aún no tiene ítems. Agrega el primero aquí abajo.</td></tr>
                  )}
                  {suyos.map(it => <FilaItem key={it.codigo + it.actualizado_en} item={it} rubros={rubros} ejecutar={ejecutar} />)}
                </tbody>
              </table>
            </div>

            <NuevoItemRubro rubro={actual} existentes={items.map(x => x.codigo)} ejecutar={ejecutar} />
          </div>
        )}
      </div>
    </Card>
  )
}

/** Un ítem del catálogo editable en su fila: cada campo se guarda al salir de él. */
function FilaItem({ item, rubros, ejecutar }: { item: ItemCatalogo; rubros: Rubro[]; ejecutar: Ejecutar }) {
  const [nombre, setNombre] = useState(item.nombre)
  const [unidad, setUnidad] = useState(item.unidad)
  const [precio, setPrecio] = useState(enTexto(item.precio_unitario))
  const [vida, setVida] = useState(item.vida_util_m ? enTexto(item.vida_util_m) : '')
  const enter = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur() }

  const guardarTexto = (campo: 'nombre' | 'unidad', v: string, volver: () => void) => {
    const t = v.trim()
    if (t === item[campo]) return
    if (t.length < (campo === 'nombre' ? 2 : 1)) { volver(); return }
    ejecutar(() => api.editarItem(item.codigo, { [campo]: t }), `${campo === 'nombre' ? 'Nombre' : 'Unidad'} actualizado`)
  }
  const guardarPrecio = () => {
    const p = aNumero(precio), v = vida ? aNumero(vida) : null
    if (!(p > 0) || (v !== null && !(v > 0))) { setPrecio(enTexto(item.precio_unitario)); setVida(item.vida_util_m ? enTexto(item.vida_util_m) : ''); return }
    if (p === item.precio_unitario && v === (item.vida_util_m ?? null)) return
    ejecutar(() => api.actualizarItem(item.codigo, p, v), `Precio de ${item.nombre}: ${pesos(p)}`)
  }
  const usado = item.usos > 0

  return (
    <tr>
      <td>
        <input className="input rubros__campo" value={nombre} maxLength={80} onChange={e => setNombre(e.target.value)}
          onBlur={() => guardarTexto('nombre', nombre, () => setNombre(item.nombre))} onKeyDown={enter} aria-label="Nombre del ítem" />
        <span className="rubros__codigo">{item.codigo}{usado && <> · en {item.usos === 1 ? '1 cotización' : `${item.usos} cotizaciones`}</>}</span>
      </td>
      <td><input className="input rubros__campo rubros__campo--corto" value={unidad} maxLength={30} onChange={e => setUnidad(e.target.value)}
        onBlur={() => guardarTexto('unidad', unidad, () => setUnidad(item.unidad))} onKeyDown={enter} aria-label="Unidad" /></td>
      <td className="right">
        <span className="rubros__dinero"><span>$</span>
          <input className="input rubros__campo num" inputMode="decimal" value={precio} onChange={e => escribirPesos(e.target, setPrecio)}
            onBlur={guardarPrecio} onKeyDown={enter} aria-label="Precio unitario" />
        </span>
      </td>
      <td className="right">
        {item.vida_util_m
          ? <span className="rubros__dinero rubros__dinero--sufijo">
              <input className="input rubros__campo rubros__campo--corto num" inputMode="decimal" value={vida} onChange={e => setVida(e.target.value)}
                onBlur={guardarPrecio} onKeyDown={enter} aria-label="Vida útil en metros" /><span>m</span>
            </span>
          : <span className="muted small">—</span>}
      </td>
      <td>
        <select className="select rubros__mover" value={item.rubro} aria-label={`Mover ${item.nombre} a otro rubro`}
          onChange={e => {
            const destino = rubros.find(r => r.codigo === e.target.value)
            if (destino) ejecutar(() => api.editarItem(item.codigo, { rubro: destino.codigo }), `${item.nombre} movido a «${destino.nombre}»`)
          }}>
          {rubros.map(r => <option key={r.codigo} value={r.codigo}>{r.nombre}</option>)}
        </select>
      </td>
      <td className="right">
        <button className="icon-btn icon-btn--plain maestro__borrar" disabled={usado}
          title={usado ? 'Se usa en cotizaciones: quítalo de ellas antes de borrarlo' : 'Borrar ítem'} aria-label={`Borrar ${item.nombre}`}
          onClick={() => confirm(`¿Borrar «${item.nombre}» del catálogo?`) && ejecutar(() => api.borrarItem(item.codigo), `${item.nombre} borrado`)}>
          <Trash2 size={15} />
        </button>
      </td>
    </tr>
  )
}

/** Agregar un ítem directamente al rubro abierto. */
function NuevoItemRubro({ rubro, existentes, ejecutar }: { rubro: Rubro; existentes: string[]; ejecutar: Ejecutar }) {
  const vacio = { nombre: '', unidad: '', precio: '', vida: '' }
  const [f, setF] = useState(vacio)
  const precio = aNumero(f.precio)
  const vida = f.vida.trim() ? aNumero(f.vida) : null
  const valido = f.nombre.trim().length >= 2 && aCodigo(f.nombre).length >= 2 && f.unidad.trim() && precio > 0 && (vida === null || vida > 0)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!valido) return
    let codigo = aCodigo(f.nombre), n = 2
    while (existentes.includes(codigo)) codigo = `${aCodigo(f.nombre).slice(0, 36)}_${n++}`
    const ok = await ejecutar(() => api.crearItem({
      codigo, nombre: f.nombre.trim(), rubro: rubro.codigo, unidad: f.unidad.trim(), precio_unitario: precio, vida_util_m: vida,
    }), `${f.nombre.trim()} agregado a «${rubro.nombre}»`)
    if (ok) setF(vacio)
  }

  return (
    <form className="rubros__nuevo" onSubmit={enviar}>
      <span className="rubros__nuevo-tit"><Plus size={14} />Agregar ítem a «{rubro.nombre}»</span>
      <input className="input" placeholder="Nombre, ej. Cono vial" value={f.nombre} maxLength={80} onChange={e => setF({ ...f, nombre: e.target.value })} aria-label="Nombre del ítem" />
      <input className="input" placeholder="Unidad" value={f.unidad} maxLength={30} onChange={e => setF({ ...f, unidad: e.target.value })} aria-label="Unidad" />
      <input className="input num" inputMode="decimal" placeholder="Precio (COP)" value={f.precio} onChange={e => escribirPesos(e.target, v => setF(x => ({ ...x, precio: v })))} aria-label="Precio unitario" />
      <input className="input num" inputMode="decimal" placeholder="Vida útil m (opcional)" value={f.vida} onChange={e => setF({ ...f, vida: e.target.value })} aria-label="Vida útil en metros (opcional)" />
      <button className="btn btn--primary" type="submit" disabled={!valido}><Plus size={16} />Agregar</button>
    </form>
  )
}

/** Campo para renombrar en el sitio. */
function Renombrar({ nombre, onGuardar, onCancelar }: { nombre: string; onGuardar: (n: string) => void; onCancelar: () => void }) {
  const [v, setV] = useState(nombre)
  return (
    <form className="maestro__editar" onSubmit={e => { e.preventDefault(); const n = v.trim(); if (n === nombre) onCancelar(); else if (n.length >= 2) onGuardar(n) }}>
      <input className="input" autoFocus value={v} maxLength={80} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') onCancelar() }} aria-label="Nombre del rubro" />
      <button className="icon-btn" type="submit" aria-label="Guardar" title="Guardar"><Check size={15} /></button>
      <button className="icon-btn icon-btn--plain" type="button" onClick={onCancelar} aria-label="Cancelar" title="Cancelar"><X size={15} /></button>
    </form>
  )
}

// ---------------------------------------------------------------- Tipos de proyecto

function Tipos({ tipos, ejecutar }: { tipos: TipoProyecto[]; ejecutar: Ejecutar }) {
  const [nuevo, setNuevo] = useState({ nombre: '', pct: '' })
  const pctValido = (v: string) => v.trim() !== '' && Number(v.replace(',', '.')) >= 0 && Number(v.replace(',', '.')) <= 100
  const crear = async (e: FormEvent) => {
    e.preventDefault()
    if (nuevo.nombre.trim().length < 2 || !pctValido(nuevo.pct)) return
    const pct = Number(nuevo.pct.replace(',', '.'))
    if (await ejecutar(() => api.crearTipo(nuevo.nombre.trim(), pct), `Tipo «${nuevo.nombre.trim()}» creado`)) setNuevo({ nombre: '', pct: '' })
  }

  return (
    <Card id="tipos" title={<span className="maestro__titulo"><Tags size={16} />Tipos de proyecto <span className="cartera__n">{tipos.length}</span></span>}
      subtitle="Cada tipo define el % de utilidad sobre los costos directos">
      <ul className="maestro">
        {tipos.map(t => (
          <Fila key={t.codigo} nombre={t.nombre}
            info={<span className="maestro__chip">{t.cotizaciones === 1 ? '1 cotización' : `${t.cotizaciones ?? 0} cotizaciones`}</span>}
            onRenombrar={n => ejecutar(() => api.editarTipo(t.codigo, { nombre: n }), `Tipo renombrado a «${n}»`)}
            borrarBloqueado={t.cotizaciones ? 'Lo usan cotizaciones: cámbiales el tipo antes de borrarlo' : tipos.length <= 1 ? 'Debe quedar al menos un tipo' : undefined}
            onBorrar={() => confirm(`¿Borrar el tipo «${t.nombre}»?`) && ejecutar(() => api.borrarTipo(t.codigo), 'Tipo de proyecto borrado')}
            extra={<Porcentaje valor={t.pct_utilidad} onGuardar={v => ejecutar(() => api.editarTipo(t.codigo, { pct_utilidad: v }), `Utilidad de ${t.nombre}: ${numero(v)} %`)} />} />
        ))}
      </ul>
      <form className="maestro__nuevo" onSubmit={crear}>
        <input className="input" placeholder="Nuevo tipo, ej. Interventoría" value={nuevo.nombre} maxLength={80}
          onChange={e => setNuevo({ ...nuevo, nombre: e.target.value })} aria-label="Nombre del nuevo tipo" />
        <span className="maestro__pct">
          <input className="input num" inputMode="decimal" placeholder="Utilidad" value={nuevo.pct}
            onChange={e => setNuevo({ ...nuevo, pct: e.target.value })} aria-label="Porcentaje de utilidad" />
          <span>%</span>
        </span>
        <button className="btn btn--primary" type="submit" disabled={nuevo.nombre.trim().length < 2 || !pctValido(nuevo.pct)}><Plus size={16} />Agregar</button>
      </form>
      <p className="field__hint">El tipo se elige al crear o editar cada cotización.</p>
    </Card>
  )
}

// ---------------------------------------------------------------- Piezas

/** Fila con nombre editable en el sitio, información y acciones. */
function Fila({ nombre, antes, info, extra, onRenombrar, onBorrar, borrarBloqueado }: {
  nombre: string
  antes?: ReactNode
  info?: ReactNode
  extra?: ReactNode
  onRenombrar: (n: string) => Promise<boolean>
  onBorrar: () => void
  borrarBloqueado?: string
}) {
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState(nombre)
  const guardar = async () => {
    const n = valor.trim()
    if (n === nombre) { setEditando(false); return }
    if (n.length < 2) return
    if (await onRenombrar(n)) setEditando(false)
  }

  return (
    <li className={`maestro__fila ${editando ? 'is-editando' : ''}`}>
      {antes}
      {editando ? (
        <form className="maestro__editar" onSubmit={e => { e.preventDefault(); guardar() }}>
          <input className="input" autoFocus value={valor} maxLength={80} onChange={e => setValor(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setValor(nombre); setEditando(false) } }} aria-label="Nombre" />
          <button className="icon-btn" type="submit" aria-label="Guardar" title="Guardar"><Check size={15} /></button>
          <button className="icon-btn icon-btn--plain" type="button" onClick={() => { setValor(nombre); setEditando(false) }} aria-label="Cancelar" title="Cancelar"><X size={15} /></button>
        </form>
      ) : (
        <span className="maestro__nombre">
          <strong>{nombre}</strong>
          {info}
        </span>
      )}
      {!editando && <span className="maestro__acciones">
        {extra}
        <button className="icon-btn icon-btn--plain" onClick={() => { setValor(nombre); setEditando(true) }} aria-label={`Renombrar ${nombre}`} title="Renombrar"><Pencil size={15} /></button>
        <button className="icon-btn icon-btn--plain maestro__borrar" onClick={onBorrar} disabled={!!borrarBloqueado}
          aria-label={`Borrar ${nombre}`} title={borrarBloqueado ?? 'Borrar'}><Trash2 size={15} /></button>
      </span>}
    </li>
  )
}

/** % de utilidad editable: se guarda al salir del campo o con Enter. */
function Porcentaje({ valor, onGuardar }: { valor: number; onGuardar: (v: number) => void }) {
  const [texto, setTexto] = useState(String(valor).replace('.', ','))
  const n = Number(texto.replace(',', '.'))
  const valido = texto.trim() !== '' && n >= 0 && n <= 100
  const guardar = () => { if (valido && n !== valor) onGuardar(n); else if (!valido) setTexto(String(valor).replace('.', ',')) }
  return (
    <span className={`maestro__pct maestro__pct--fila ${valido ? '' : 'is-invalido'}`}>
      <input className="input num" inputMode="decimal" value={texto} onChange={e => setTexto(e.target.value)} onBlur={guardar}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} aria-label="Porcentaje de utilidad" />
      <span>%</span>
    </span>
  )
}
