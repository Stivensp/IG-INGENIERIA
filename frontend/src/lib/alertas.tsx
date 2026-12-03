// Centro de alertas: revisa toda la cartera y arma la lista de problemas de obra.
//  · Lee proyectos, cotizaciones y el control (presupuesto vs. real) de cada cotización ejecutada.
//  · Cada alerta tiene un id estable: se recuerda cuáles ya se leyeron (localStorage).
//  · Se recalcula cada vez que algo cambia en el servidor (version) y, si aparece un
//    problema crítico nuevo, avisa con un toast.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, type ColorProyecto } from './api'
import { useEstado } from './estado'
import { pctSigno, pesosCortos } from './formato'

export type Gravedad = 'critica' | 'advertencia' | 'info'
export type TipoAlerta = 'rubro' | 'utilidad' | 'imprevistos' | 'rendimiento' | 'sin_gasto' | 'etapa' | 'error'

export interface Alerta {
  id: string
  gravedad: Gravedad
  tipo: TipoAlerta
  titulo: string
  detalle: string
  proyecto?: { codigo: string; nombre: string; color: ColorProyecto }
  cotizacion?: string
  /** A dónde lleva al hacer clic. */
  destino: '/control' | '/cotizacion' | '/'
  /** Para ordenar dentro de la misma gravedad (mayor = más arriba). */
  peso: number
}

interface CtxAlertas {
  alertas: Alerta[]
  cargando: boolean
  leidas: Set<string>
  sinLeer: number
  criticasSinLeer: number
  marcarLeida: (id: string) => void
  marcarTodas: () => void
  abierto: boolean
  setAbierto: (v: boolean | ((v: boolean) => boolean)) => void
}

const Ctx = createContext<CtxAlertas | null>(null)
const CLAVE = 'ethos.alertas-leidas'
const ORDEN: Record<Gravedad, number> = { critica: 0, advertencia: 1, info: 2 }

export function AlertasProvider({ children }: { children: ReactNode }) {
  const { version, avisar } = useEstado()
  const [alertas, setAlertas] = useState<Alerta[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState(() => new URLSearchParams(window.location.search).has('alertas'))
  const [leidas, setLeidas] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(CLAVE) ?? '[]')) } catch { return new Set() }
  })
  const previas = useRef<Set<string> | null>(null)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const [proyectos, cotizaciones] = await Promise.all([api.proyectos(), api.cotizaciones()])
        const porCodigo = new Map(proyectos.map(p => [p.codigo, p]))
        const controles = await Promise.all(cotizaciones.filter(c => c.ejecutada && !c.error).map(c =>
          api.control(c.codigo).then(r => ({ cot: c, r })).catch(() => null)))
        const lista: Alerta[] = []
        const deProyecto = (codigo: string | null | undefined) => {
          const p = codigo ? porCodigo.get(codigo) : undefined
          return p ? { codigo: p.codigo, nombre: p.nombre, color: p.color } : undefined
        }

        // Cotizaciones que no se pudieron calcular
        for (const c of cotizaciones.filter(c => c.error)) {
          lista.push({ id: `error:${c.codigo}`, gravedad: 'critica', tipo: 'error', peso: 100,
            titulo: `${c.codigo} no se pudo calcular`, detalle: c.error ?? '', proyecto: deProyecto(c.proyecto), cotizacion: c.codigo, destino: '/cotizacion' })
        }

        for (const x of controles) {
          if (!x?.r.control) continue
          const { cot, r } = x
          const k = r.control!
          const proyecto = deProyecto(cot.proyecto)
          const base = { proyecto, cotizacion: cot.codigo, destino: '/control' as const }

          // Rubros fuera de presupuesto
          for (const rb of k.rubros.filter(rb => rb.semaforo !== 'verde')) {
            lista.push({ ...base, id: `rubro:${cot.codigo}:${rb.codigo}:${rb.semaforo}`, tipo: 'rubro',
              gravedad: rb.semaforo === 'rojo' ? 'critica' : 'advertencia', peso: rb.desviacion_pct,
              titulo: `${rb.nombre} ${pctSigno(rb.desviacion_pct)} sobre lo presupuestado`,
              detalle: `Real ${pesosCortos(rb.real)} de ${pesosCortos(rb.presupuestado)} presupuestado` })
          }
          // El sobrecosto ya se comió los imprevistos
          if (k.exceso_sobre_imprevistos > 0) {
            lista.push({ ...base, id: `imprevistos:${cot.codigo}`, tipo: 'imprevistos', gravedad: 'critica', peso: 50,
              titulo: 'El sobrecosto superó los imprevistos',
              detalle: `${pesosCortos(k.exceso_sobre_imprevistos)} por encima de ${pesosCortos(k.imprevistos)} de imprevistos; el resto sale de la utilidad` })
          }
          // Utilidad perdida
          if (k.utilidad_perdida > 0) {
            lista.push({ ...base, id: `utilidad:${cot.codigo}`, tipo: 'utilidad', peso: k.utilidad_perdida_pct,
              gravedad: k.utilidad_perdida_pct > 10 ? 'critica' : 'advertencia',
              titulo: `Se perdieron ${pesosCortos(k.utilidad_perdida)} de utilidad`,
              detalle: `${pctSigno(-k.utilidad_perdida_pct)} frente a la utilidad presupuestada de ${pesosCortos(k.utilidad_presupuestada)}` })
          }
          // Rendimiento de perforación por debajo de lo planeado
          if (k.rendimiento.semaforo !== 'verde') {
            const f = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 })
            lista.push({ ...base, id: `rendimiento:${cot.codigo}`, tipo: 'rendimiento', peso: Math.abs(k.rendimiento.desviacion_pct),
              gravedad: k.rendimiento.semaforo === 'rojo' ? 'critica' : 'advertencia',
              titulo: `Rendimiento ${pctSigno(k.rendimiento.desviacion_pct)} frente a lo planeado`,
              detalle: `${f(k.rendimiento.real)} m/día reales vs. ${f(k.rendimiento.planeado)} m/día planeados` })
          }
        }

        // Etapa del proyecto vs. lo que pasa en obra
        for (const p of proyectos) {
          const proyecto = { codigo: p.codigo, nombre: p.nombre, color: p.color }
          if (p.estado === 'en_ejecucion' && p.n_ejecutadas === 0) {
            lista.push({ id: `sin_gasto:${p.codigo}`, gravedad: 'info', tipo: 'sin_gasto', peso: 0, proyecto, destino: '/control',
              cotizacion: p.actividades[0]?.codigo,
              titulo: 'Obra en ejecución sin gasto real', detalle: 'Registra el gasto real para que el semáforo pueda avisar desvíos' })
          }
          if (p.estado === 'cotizacion' && p.n_ejecutadas > 0) {
            lista.push({ id: `etapa:${p.codigo}`, gravedad: 'info', tipo: 'etapa', peso: 0, proyecto, destino: '/',
              titulo: 'Tiene gasto real pero sigue «En cotización»', detalle: 'Cambia la etapa a «En ejecución» en el resumen del proyecto' })
          }
        }

        lista.sort((a, b) => ORDEN[a.gravedad] - ORDEN[b.gravedad] || b.peso - a.peso)
        if (!vivo) return

        // Toast cuando aparece un problema crítico que antes no estaba
        const ids = new Set(lista.map(a => a.id))
        if (previas.current) {
          const nuevas = lista.filter(a => a.gravedad === 'critica' && !previas.current!.has(a.id))
          if (nuevas.length === 1) avisar(`Nueva alerta: ${nuevas[0].titulo}`, true)
          else if (nuevas.length > 1) avisar(`${nuevas.length} alertas críticas nuevas en obra`, true)
        }
        previas.current = ids
        setAlertas(lista)
      } catch { /* sin conexión: se conserva la última lista */ }
      finally { if (vivo) setCargando(false) }
    })()
    return () => { vivo = false }
  }, [version, avisar])

  const guardar = (s: Set<string>) => { localStorage.setItem(CLAVE, JSON.stringify([...s])); return s }
  const marcarLeida = useCallback((id: string) => setLeidas(l => l.has(id) ? l : guardar(new Set(l).add(id))), [])
  const marcarTodas = useCallback(() => setLeidas(l => guardar(new Set([...l, ...alertas.map(a => a.id)]))), [alertas])

  const valor = useMemo<CtxAlertas>(() => {
    const pendientes = alertas.filter(a => !leidas.has(a.id))
    return {
      alertas, cargando, leidas, marcarLeida, marcarTodas, abierto, setAbierto,
      sinLeer: pendientes.length,
      criticasSinLeer: pendientes.filter(a => a.gravedad === 'critica').length,
    }
  }, [alertas, cargando, leidas, marcarLeida, marcarTodas, abierto])

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useAlertas() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAlertas fuera de AlertasProvider')
  return c
}
