// Formularios de proyectos: datos de una cotización nueva (metros, diámetro, días,
// tipo y la cotización de la que se copian las líneas) y el alta de un proyecto.

import { useEffect, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import {
  api, type ColorProyecto, type Consumo, type CotizacionResumen, type DatosProyecto, type EstadoProyecto,
  type NuevaActividad, type TipoProyecto,
} from '../lib/api'
import { Card, Pills } from './ui'
import { ESTADOS } from './SelectorProyecto'

export const COLORES: ColorProyecto[] = ['lavanda', 'gris', 'amarillo', 'rosa']
// Los nombres internos se conservan; se muestran como familias de la marca.
export const NOMBRE_COLOR: Record<ColorProyecto, string> = { lavanda: 'Azul', gris: 'Verde', amarillo: 'Ocre', rosa: 'Terracota' }

function useOpciones() {
  const [tipos, setTipos] = useState<TipoProyecto[]>([])
  const [diametros, setDiametros] = useState<Consumo[]>([])
  const [plantillas, setPlantillas] = useState<CotizacionResumen[]>([])
  useEffect(() => {
    api.tipos().then(setTipos).catch(() => {})
    api.combustible().then(setDiametros).catch(() => {})
    api.cotizaciones().then(l => setPlantillas(l.filter(c => !c.error))).catch(() => {})
  }, [])
  return { tipos, diametros, plantillas }
}

export function actividadInicial(): NuevaActividad {
  return { nombre: '', metros: 120, diametro_pulg: 4, dias: 6, tipo_proyecto: 'construccion_materiales' }
}

/** Campos de una cotización nueva; se usan en "Nuevo proyecto" y en "Nueva cotización". */
export function CamposActividad({ valor, onChange, prefijo }: {
  valor: NuevaActividad
  onChange: (a: NuevaActividad) => void
  prefijo: string
}) {
  const { tipos, diametros, plantillas } = useOpciones()
  const set = <K extends keyof NuevaActividad>(k: K, v: NuevaActividad[K]) => onChange({ ...valor, [k]: v })
  const id = (c: string) => `${prefijo}-${c}`

  // La plantilla elegida tiene que existir: si no, se usa la primera disponible.
  useEffect(() => {
    if (plantillas.length && !plantillas.some(c => c.codigo === valor.plantilla)) onChange({ ...valor, plantilla: plantillas[0].codigo })
  }, [plantillas]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="form-grid form-grid--actividad">
      <div className="field form-grid__ancho">
        <label className="field__label" htmlFor={id('nombre')}>Nombre de la cotización</label>
        <input id={id('nombre')} className="input" value={valor.nombre} maxLength={120}
          placeholder="Ej. Anclajes fase 1 — perforación 120 m" onChange={e => set('nombre', e.target.value)} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor={id('metros')}>Metros a perforar</label>
        <input id={id('metros')} className="input num" type="number" min={1} step="any" value={valor.metros}
          onChange={e => set('metros', Number(e.target.value))} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor={id('diametro')}>Diámetro</label>
        <select id={id('diametro')} className="select" value={valor.diametro_pulg} onChange={e => set('diametro_pulg', Number(e.target.value))}>
          {diametros.map(d => <option key={d.diametro_pulg} value={d.diametro_pulg}>{d.diametro_pulg}" · {d.galones_por_metro} gal/m</option>)}
        </select>
      </div>
      <div className="field">
        <label className="field__label" htmlFor={id('dias')}>Días de obra</label>
        <input id={id('dias')} className="input num" type="number" min={1} step="any" value={valor.dias}
          onChange={e => set('dias', Number(e.target.value))} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor={id('tipo')}>Tipo de proyecto</label>
        <select id={id('tipo')} className="select" value={valor.tipo_proyecto} onChange={e => set('tipo_proyecto', e.target.value)}>
          {tipos.map(t => <option key={t.codigo} value={t.codigo}>{t.nombre} · {t.pct_utilidad}%</option>)}
        </select>
      </div>
      <div className="field form-grid__ancho">
        {plantillas.length > 0 ? <>
          <label className="field__label" htmlFor={id('plantilla')}>Copiar ítems y cantidades de</label>
          <select id={id('plantilla')} className="select" value={valor.plantilla ?? ''} onChange={e => set('plantilla', e.target.value)}>
            {plantillas.map(c => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nombre}</option>)}
          </select>
          <span className="field__hint">Los precios siempre salen del catálogo; luego puedes ajustar las líneas en el Cotizador.</span>
        </> : <>
          <span className="field__label">Ítems de la cotización</span>
          <span className="field__hint">Es la primera cotización: arranca con los ítems típicos de una perforación para anclajes (equipos, materiales, mano de obra…). Luego puedes ajustarlos en el Cotizador.</span>
        </>}
      </div>
    </div>
  )
}

export const actividadValida = (a: NuevaActividad) =>
  a.nombre.trim().length >= 2 && a.metros > 0 && a.dias > 0 && a.diametro_pulg > 0 && !!a.tipo_proyecto

/** Tarjeta para crear un proyecto con su primera cotización. */
export function FormNuevoProyecto({ onCerrar, onCreado }: {
  onCerrar: () => void
  onCreado: (proyecto: string, actividad: string) => void
}) {
  const [datos, setDatos] = useState<DatosProyecto>({
    nombre: '', cliente: '', ubicacion: '', descripcion: '', estado: 'cotizacion', color: 'lavanda',
  })
  const [actividad, setActividad] = useState<NuevaActividad>(actividadInicial)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof DatosProyecto>(k: K, v: DatosProyecto[K]) => setDatos(d => ({ ...d, [k]: v }))
  const valido = datos.nombre.trim().length >= 2 && actividadValida(actividad)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!valido) return
    setEnviando(true)
    setError(null)
    try {
      const r = await api.crearProyecto({ ...datos, actividad })
      onCreado(r.codigo, r.actividad)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card title="Nuevo proyecto" subtitle="Un proyecto agrupa las cotizaciones de una misma obra"
      className="pry-form"
      actions={<button className="icon-btn icon-btn--plain" onClick={onCerrar} aria-label="Cerrar"><X size={18} /></button>}>
      <form onSubmit={enviar} className="stack">
        <div className="form-grid form-grid--proyecto">
          <div className="field form-grid__ancho">
            <label className="field__label" htmlFor="np-nombre">Nombre del proyecto</label>
            <input id="np-nombre" className="input" autoFocus value={datos.nombre} maxLength={120}
              placeholder="Ej. Estabilización talud vía al mar" onChange={e => set('nombre', e.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="np-cliente">Cliente</label>
            <input id="np-cliente" className="input" value={datos.cliente} maxLength={120} onChange={e => set('cliente', e.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="np-ubicacion">Ubicación</label>
            <input id="np-ubicacion" className="input" value={datos.ubicacion} maxLength={120} onChange={e => set('ubicacion', e.target.value)} />
          </div>
          <div className="field">
            <span className="field__label">Etapa</span>
            <Pills etiqueta="Estado del proyecto" valor={datos.estado} onChange={v => set('estado', v as EstadoProyecto)}
              opciones={(Object.keys(ESTADOS) as EstadoProyecto[]).map(e => ({ valor: e, texto: ESTADOS[e] }))} />
          </div>
        </div>

        <div className="divider" />
        <div>
          <h4 className="pry-form__sub">Primera cotización</h4>
          <p className="muted small">Cada proyecto empieza con una cotización; después puedes agregar más desde su resumen.</p>
        </div>
        <CamposActividad prefijo="np" valor={actividad} onChange={setActividad} />

        {error && <p className="small" style={{ color: 'var(--bad-fg)' }}>{error}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--secondary" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={!valido || enviando}>Crear proyecto</button>
        </div>
      </form>
    </Card>
  )
}
