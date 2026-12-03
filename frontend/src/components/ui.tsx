import { useEffect, useId, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, OctagonAlert, ChevronDown, ChevronUp, Info } from 'lucide-react'
import type { SemaforoColor } from '../lib/api'
import { escribirPesos, pesosEditables } from '../lib/formato'

/* ------------------------------------------------------------------ Card */

export function Card({
  title, subtitle, actions, children, tone, className = '', hover = false, id,
}: {
  id?: string
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children?: ReactNode
  tone?: 'pink' | 'lavender' | 'yellow' | 'dark'
  className?: string
  hover?: boolean
}) {
  return (
    <section id={id} className={`card ${tone ? `card--${tone}` : ''} ${hover ? 'card--hover' : ''} ${className}`}>
      {(title || actions) && (
        <header className="card__head">
          <div>
            {title && <h3 className="card__title">{title}</h3>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="card__head-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ Encabezado de página */

export function PageHead({ eyebrow, title, description, actions }: {
  eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode
}) {
  return (
    <div className="page-head">
      <div className="page-head__text">
        {eyebrow && <span className="meta" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ KPI */

export function Kpis({ children }: { children: ReactNode }) {
  return <div className="kpis">{children}</div>
}

export function Kpi({ label, value, foot, icon, title }: {
  label: ReactNode; value: ReactNode; foot?: ReactNode; icon?: ReactNode; title?: string
}) {
  return (
    <div className="kpi" title={title}>
      <span className="kpi__label">{icon}{label}</span>
      <span className="kpi__value">{value}</span>
      {foot && <span className="kpi__foot">{foot}</span>}
    </div>
  )
}

/* ------------------------------------------------------------------ Semáforo (color + icono + texto) */

const SEMAFORO: Record<SemaforoColor, { texto: string; Icono: typeof CheckCircle2 }> = {
  verde: { texto: 'En presupuesto', Icono: CheckCircle2 },
  amarillo: { texto: 'Alerta', Icono: AlertTriangle },
  rojo: { texto: 'Sobrecosto', Icono: OctagonAlert },
}

export function SemaforoBadge({ valor, texto }: { valor: SemaforoColor; texto?: string }) {
  const { texto: t, Icono } = SEMAFORO[valor]
  return (
    <span className={`badge badge--${valor}`}>
      <Icono size={12} strokeWidth={2} aria-hidden />
      {texto ?? t}
    </span>
  )
}


/* ------------------------------------------------------------------ Pills (selector segmentado) */

export function Pills<T extends string | number>({ opciones, valor, onChange, etiqueta }: {
  opciones: { valor: T; texto: ReactNode }[]
  valor: T
  onChange: (v: T) => void
  etiqueta: string
}) {
  return (
    <div className="pills" role="radiogroup" aria-label={etiqueta}>
      {opciones.map(o => (
        <button
          key={String(o.valor)}
          type="button"
          role="radio"
          aria-checked={o.valor === valor}
          className={`pill ${o.valor === valor ? 'active' : ''}`}
          onClick={() => o.valor !== valor && onChange(o.valor)}
        >
          {o.texto}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ Campo numérico
   Guarda al salir del campo o al presionar Enter (no en cada tecla). Esc deshace. */

export function CampoNumero({
  label, valor, onGuardar, sufijo, prefijo, hint, min = 0, max, paso = 'any', size, ariaLabel, ancho,
}: {
  label?: string
  valor: number
  onGuardar: (v: number) => Promise<unknown> | void
  sufijo?: string
  prefijo?: string
  hint?: ReactNode
  min?: number
  max?: number
  paso?: number | 'any'
  size?: 'sm'
  ariaLabel?: string
  ancho?: number
}) {
  const id = useId()
  // Dinero ($): los puntos de miles se ponen solos mientras se escribe.
  const moneda = prefijo === '$'
  const inicial = () => moneda ? pesosEditables(valor) : String(valor)
  const [texto, setTexto] = useState(inicial)
  const [invalido, setInvalido] = useState(false)
  const [foco, setFoco] = useState(false)

  useEffect(() => { setTexto(inicial()); setInvalido(false) }, [valor]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fuera de foco se muestra con separador de miles (450.000); al editar, el número limpio (o con puntos si es dinero).
  const mostrado = moneda || foco || invalido ? texto : valor.toLocaleString('es-CO', { maximumFractionDigits: 4 })

  const confirmar = async () => {
    const limpio = moneda ? texto.replace(/\./g, '').replace(',', '.').trim() : texto.replace(/\s/g, '').replace(',', '.')
    const n = Number(limpio)
    if (limpio === '' || !Number.isFinite(n) || n < min || (max !== undefined && n > max)) {
      setInvalido(true)
      return
    }
    setInvalido(false)
    if (n === valor) return
    try { await onGuardar(n) } catch { setTexto(inicial()) }
  }

  const input = (
    <input
      id={id}
      className={`input ${size === 'sm' ? 'input--sm' : ''} ${invalido ? 'input--invalid' : ''}`}
      inputMode="decimal"
      value={mostrado}
      aria-label={ariaLabel ?? label}
      aria-invalid={invalido}
      onChange={e => moneda ? escribirPesos(e.target, setTexto) : setTexto(e.target.value)}
      onFocus={e => { setFoco(true); const el = e.target; requestAnimationFrame(() => el.select()) }}
      onBlur={() => { setFoco(false); confirmar() }}
      onKeyDown={e => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') { setTexto(inicial()); setInvalido(false) }
      }}
      step={paso}
      style={ancho ? { width: ancho } : undefined}
    />
  )

  const conAfijos = sufijo || prefijo ? (
    <div className={`input-affix ${prefijo ? 'input-affix--pre' : ''}`} style={ancho ? { width: ancho } : undefined}>
      {prefijo && <span className="input-affix__prefix">{prefijo}</span>}
      {input}
      {sufijo && <span className="input-affix__suffix">{sufijo}</span>}
    </div>
  ) : input

  if (!label) return conAfijos
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      {conAfijos}
      {invalido
        ? <span className="field__hint" style={{ color: 'var(--bad-fg)' }}>Valor no válido{max !== undefined ? ` (entre ${min} y ${max})` : ` (mínimo ${min})`}</span>
        : hint && <span className="field__hint">{hint}</span>}
    </div>
  )
}

/* ------------------------------------------------------------------ Contexto de ingeniería
   Tarjeta con ilustración que explica qué hace el ingeniero en esa situación. */

export function Contexto({ arte, titulo, children, puntos, tono = 'lavender', plegable = true, etiqueta = 'Contexto de obra', id }: {
  id?: string
  arte: ReactNode
  titulo: ReactNode
  children?: ReactNode
  puntos?: ReactNode[]
  tono?: 'pink' | 'lavender' | 'yellow'
  plegable?: boolean
  etiqueta?: string
}) {
  const clave = `ethos.contexto.${typeof titulo === 'string' ? titulo : ''}`
  const [abierto, setAbierto] = useState(() => !plegable || localStorage.getItem(clave) !== 'cerrado')
  const alternar = () => {
    localStorage.setItem(clave, abierto ? 'cerrado' : 'abierto')
    setAbierto(!abierto)
  }
  return (
    <section id={id} className={`card card--${tono}`}>
      <header className="card__head">
        <div className="row">
          <span className="badge" style={{ background: 'var(--surface)' }}><Info size={12} aria-hidden />{etiqueta}</span>
          <h3 className="card__title">{titulo}</h3>
        </div>
        {plegable && (
          <button className="icon-btn icon-btn--plain" onClick={alternar} aria-expanded={abierto} aria-label={abierto ? 'Ocultar contexto' : 'Mostrar contexto'}>
            {abierto ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        )}
      </header>
      {abierto && (
        <div className="context">
          <div className="context__art">{arte}</div>
          <div className="context__body">
            {children}
            {puntos && <ul className="context__list">{puntos.map((p, i) => <li key={i}><span>{p}</span></li>)}</ul>}
          </div>
        </div>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ Esqueleto de carga */

export function Cargando({ alto = 120 }: { alto?: number }) {
  return <div className="skeleton" style={{ height: alto }} aria-label="Cargando" />
}

/* ------------------------------------------------------------------ Aparecer / desaparecer con animación */

/** Mantiene montado un elemento mientras dura su animación de salida.
 *  Devuelve [montado, saliendo]. */
export function usePresencia(abierto: boolean, ms = 260): [boolean, boolean] {
  const [montado, setMontado] = useState(abierto)
  const [saliendo, setSaliendo] = useState(false)
  useEffect(() => {
    if (abierto) { setMontado(true); setSaliendo(false); return }
    if (!montado) return
    setSaliendo(true)
    const t = window.setTimeout(() => { setMontado(false); setSaliendo(false) }, ms)
    return () => window.clearTimeout(t)
  }, [abierto]) // eslint-disable-line react-hooks/exhaustive-deps
  return [montado, saliendo]
}

/** Panel que se despliega (abre hacia abajo con un leve rebote) y se pliega al cerrar.
 *  Se usa en los formularios de crear y editar. */
export function Aparece({ abierto, children, className = '' }: { abierto: boolean; children: ReactNode; className?: string }) {
  const [montado, saliendo] = usePresencia(abierto, 320)
  if (!montado) return null
  return (
    <div className={`aparece ${saliendo ? 'is-saliendo' : ''} ${className}`}>
      <div className="aparece__interior">{children}</div>
    </div>
  )
}
