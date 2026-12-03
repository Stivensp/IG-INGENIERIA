import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { api, type CotizacionResumen, type ProyectoResumen } from './api'

interface Toast { id: number; texto: string; error?: boolean }

interface Estado {
  /** Cotización con la que se está trabajando en todas las pantallas. */
  codigo: string
  setCodigo: (c: string) => void
  /** Cotizaciones del proyecto activo. */
  cotizaciones: CotizacionResumen[]
  /** Proyecto activo: el de la cotización con la que se trabaja. */
  proyecto: ProyectoResumen | null
  proyectos: ProyectoResumen[]
  /** Cambia de proyecto y abre su primera cotización (o la indicada). */
  setProyecto: (codigo: string, actividad?: string) => void
  /** Aumenta cada vez que algo cambia en el servidor: las pantallas recargan. */
  version: number
  refrescar: () => void
  /** Ya cargó y no hay ningún proyecto. */
  vacio: boolean
  avisar: (texto: string, error?: boolean) => void
}

const Ctx = createContext<Estado | null>(null)

export function EstadoProvider({ children }: { children: ReactNode }) {
  const [codigo, setCodigoState] = useState(() => localStorage.getItem('ethos.cotizacion') ?? 'COT-001')
  const [todas, setTodas] = useState<CotizacionResumen[]>([])
  const [proyectos, setProyectos] = useState<ProyectoResumen[]>([])
  const [version, setVersion] = useState(0)
  const [cargado, setCargado] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const idRef = useRef(0)

  const setCodigo = useCallback((c: string) => {
    localStorage.setItem('ethos.cotizacion', c)
    setCodigoState(c)
  }, [])

  const refrescar = useCallback(() => setVersion(v => v + 1), [])

  const avisar = useCallback((texto: string, error = false) => {
    const id = ++idRef.current
    setToasts(t => [...t, { id, texto, error }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), error ? 5000 : 2600)
  }, [])

  useEffect(() => {
    Promise.all([api.cotizaciones(), api.proyectos()])
      .then(([lista, prys]) => {
        setTodas(lista)
        setProyectos(prys)
        setCargado(true)
        if (lista.length && !lista.some(c => c.codigo === codigo)) setCodigo(lista[0].codigo)
      })
      .catch(e => avisar(e.message, true))
    // La lista solo cambia con la versión; cambiar de cotización no la recarga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, setCodigo, avisar])

  const codigoProyecto = todas.find(c => c.codigo === codigo)?.proyecto ?? null
  const proyecto = proyectos.find(p => p.codigo === codigoProyecto) ?? null
  const cotizaciones = useMemo(
    () => todas.filter(c => c.proyecto === codigoProyecto),
    [todas, codigoProyecto],
  )

  const setProyecto = useCallback((codigoPry: string, actividad?: string) => {
    const nuevo = proyectos.find(p => p.codigo === codigoPry)
    const destino = actividad ?? nuevo?.actividades[0]?.codigo
    if (!destino) return
    // Cambiar de proyecto es un cambio grande de contexto: siempre se avisa.
    if (nuevo && codigoPry !== codigoProyecto) avisar(`Ahora trabajas en «${nuevo.nombre}»`)
    setCodigo(destino)
  }, [proyectos, setCodigo, codigoProyecto, avisar])

  const vacio = cargado && proyectos.length === 0
  const valor = useMemo(
    () => ({ codigo, setCodigo, cotizaciones, proyecto, proyectos, setProyecto, version, refrescar, avisar, vacio }),
    [codigo, setCodigo, cotizaciones, proyecto, proyectos, setProyecto, version, refrescar, avisar, vacio],
  )

  return (
    <Ctx.Provider value={valor}>
      {children}
      <div className="toast-zone" role="status" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.error ? 'toast--error' : ''}`}>
            {t.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            {t.texto}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export function useEstado() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useEstado fuera de EstadoProvider')
  return v
}

/** Carga datos y los recarga cuando cambia la versión global o las dependencias. */
export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[]) {
  const { version, avisar } = useEstado()
  const [datos, setDatos] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    cargar()
      .then(d => { if (vivo) { setDatos(d); setError(null) } })
      .catch(e => { if (vivo) { setError(e.message); avisar(e.message, true) } })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps])

  return { datos, error, setDatos }
}
