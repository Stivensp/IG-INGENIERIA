// Panel de la campanita: las alertas de obra de toda la cartera, agrupadas por gravedad.
// Clic en una alerta: abre el proyecto y la cotización en la página que corresponde y la marca leída.

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellOff, Check, CheckCheck, ChevronRight, CircleAlert, Gauge, Info, OctagonAlert, PiggyBank, ShieldAlert, TriangleAlert, X } from 'lucide-react'
import { useAlertas, type Alerta, type Gravedad, type TipoAlerta } from '../lib/alertas'
import { useEstado } from '../lib/estado'
import { usePresencia } from './ui'
import { PuntoProyecto } from './SelectorProyecto'

const GRUPOS: { g: Gravedad; texto: string }[] = [
  { g: 'critica', texto: 'Críticas' },
  { g: 'advertencia', texto: 'Para revisar' },
  { g: 'info', texto: 'Seguimiento' },
]

const ICONO: Record<TipoAlerta, typeof Info> = {
  rubro: TriangleAlert,
  utilidad: PiggyBank,
  imprevistos: ShieldAlert,
  rendimiento: Gauge,
  sin_gasto: Info,
  etapa: CircleAlert,
  error: OctagonAlert,
}

type Filtro = 'sin_leer' | 'todas'

export function PanelAlertas() {
  const { abierto, setAbierto } = useAlertas()
  const [montado, saliendo] = usePresencia(abierto, 200)
  if (!montado) return null
  return <Panel saliendo={saliendo} onCerrar={() => setAbierto(false)} />
}

function Panel({ saliendo, onCerrar }: { saliendo: boolean; onCerrar: () => void }) {
  const { alertas, leidas, sinLeer, marcarLeida, marcarTodas, cargando } = useAlertas()
  const { setProyecto } = useEstado()
  const navigate = useNavigate()
  const [filtro, setFiltro] = useState<Filtro>('sin_leer')
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    const fuera = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (!raiz.current?.contains(t) && !t.closest('[data-campana]')) onCerrar()
    }
    document.addEventListener('keydown', tecla)
    document.addEventListener('mousedown', fuera)
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('mousedown', fuera) }
  }, [onCerrar])

  const visibles = filtro === 'todas' ? alertas : alertas.filter(a => !leidas.has(a.id))

  const abrir = (a: Alerta) => {
    marcarLeida(a.id)
    if (a.proyecto) setProyecto(a.proyecto.codigo, a.cotizacion)
    navigate(a.destino)
    onCerrar()
  }

  return (
    <div ref={raiz} className={`campana ${saliendo ? 'is-saliendo' : ''}`} role="dialog" aria-label="Alertas de obra">
      <header className="campana__cabeza">
        <div>
          <strong>Alertas de obra</strong>
          <span>{alertas.length === 0 ? 'Todo en orden' : `${sinLeer} sin leer · ${alertas.length} en total`}</span>
        </div>
        <button className="icon-btn icon-btn--plain" onClick={onCerrar} aria-label="Cerrar"><X size={16} /></button>
      </header>

      <div className="campana__barra">
        <div className="campana__filtros" role="tablist">
          <button role="tab" aria-selected={filtro === 'sin_leer'} className={filtro === 'sin_leer' ? 'is-activo' : ''} onClick={() => setFiltro('sin_leer')}>
            Sin leer {sinLeer > 0 && <span>{sinLeer}</span>}
          </button>
          <button role="tab" aria-selected={filtro === 'todas'} className={filtro === 'todas' ? 'is-activo' : ''} onClick={() => setFiltro('todas')}>
            Todas <span>{alertas.length}</span>
          </button>
        </div>
        {sinLeer > 0 && <button className="campana__leer" onClick={marcarTodas}><CheckCheck size={14} />Marcar todo leído</button>}
      </div>

      <div className="campana__lista">
        {cargando && alertas.length === 0 && <p className="campana__vacio">Revisando las obras…</p>}
        {!cargando && visibles.length === 0 && (
          <div className="campana__vacio">
            <span className="campana__vacio-icono">{alertas.length === 0 ? <Check size={20} /> : <BellOff size={20} />}</span>
            <strong>{alertas.length === 0 ? 'Ninguna obra con problemas' : 'Estás al día'}</strong>
            <span>{alertas.length === 0 ? 'Todos los rubros van dentro de lo presupuestado.' : 'Ya revisaste todas las alertas. Míralas de nuevo en «Todas».'}</span>
          </div>
        )}
        {GRUPOS.map(({ g, texto }) => {
          const del = visibles.filter(a => a.gravedad === g)
          if (del.length === 0) return null
          return (
            <section key={g} className="campana__grupo">
              <h3 className={`campana__grupo-titulo campana__grupo-titulo--${g}`}>{texto} <span>{del.length}</span></h3>
              <ul>
                {del.map((a, i) => {
                  const Icono = ICONO[a.tipo]
                  const leida = leidas.has(a.id)
                  return (
                    <li key={a.id} style={{ '--i': i } as CSSProperties}>
                      <button className={`aviso aviso--${a.gravedad} ${leida ? 'is-leida' : ''}`} onClick={() => abrir(a)}>
                        <span className="aviso__icono" aria-hidden><Icono size={15} strokeWidth={1.9} /></span>
                        <span className="aviso__texto">
                          <strong>{a.titulo}</strong>
                          <span>{a.detalle}</span>
                          {a.proyecto && (
                            <span className="aviso__donde">
                              <PuntoProyecto color={a.proyecto.color} />{a.proyecto.nombre}{a.cotizacion && <> · {a.cotizacion}</>}
                            </span>
                          )}
                        </span>
                        {!leida && <span className="aviso__nuevo" aria-label="Sin leer" />}
                        <ChevronRight size={15} className="aviso__ir" aria-hidden />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
