// Modal de bienvenida: solo aparece cuando la cartera no tiene ninguna carpeta.
// Explica el flujo en cuatro pasos sencillos y ofrece crear la primera carpeta.

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Activity, Calculator, FolderPlus, HardHat, Plus, X } from 'lucide-react'
import { usePresencia } from './ui'
import { Logo } from './Logo'

const PASOS = [
  { Icono: FolderPlus, titulo: 'Crea una carpeta', texto: 'Cada carpeta es una obra. Solo necesitas el nombre; cliente y ubicación son opcionales.' },
  { Icono: Calculator, titulo: 'Cotiza', texto: 'Indica metros, diámetro y días. Los precios salen del catálogo y el sistema suma AIU e IVA.' },
  { Icono: HardHat, titulo: 'Inicia la obra', texto: 'Si ganas la oferta, pasa la carpeta a «En ejecución» y registra lo que realmente se gasta.' },
  { Icono: Activity, titulo: 'Controla', texto: 'El semáforo compara lo presupuestado con lo real y la campanita te avisa si algo se pasa.' },
]

const ETAPAS = [
  { clase: 'lavanda', texto: 'En cotización' },
  { clase: 'amarillo', texto: 'En ejecución' },
  { clase: 'gris', texto: 'Terminado' },
]

export function BienvenidaVacia({ abierto, onCrear, onCerrar }: { abierto: boolean; onCrear: () => void; onCerrar: () => void }) {
  const [montado, saliendo] = usePresencia(abierto, 240)
  const boton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!abierto) return
    boton.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [abierto, onCerrar])

  if (!montado) return null
  return createPortal(
    <div className={`bienvenida ${saliendo ? 'is-saliendo' : ''}`} onMouseDown={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <section className="bienvenida__caja" role="dialog" aria-modal="true" aria-labelledby="bienvenida-titulo">
        <button className="bienvenida__cerrar" onClick={onCerrar} aria-label="Cerrar"><X size={16} /></button>

        <header className="bienvenida__cabeza">
          <span className="bienvenida__marca"><Logo size={34} /><span>Ingeniería</span></span>
          <h2 id="bienvenida-titulo">Aún no tienes carpetas</h2>
          <p>Así funciona el sistema, de la oferta al control de la obra:</p>
        </header>

        <ol className="bienvenida__pasos">
          {PASOS.map(({ Icono, titulo, texto }, i) => (
            <li key={titulo} style={{ animationDelay: `${120 + i * 70}ms` }}>
              <span className="bienvenida__num">{i + 1}</span>
              <span className="bienvenida__paso-icono" aria-hidden><Icono size={16} strokeWidth={1.8} /></span>
              <span className="bienvenida__paso-texto"><strong>{titulo}</strong><span>{texto}</span></span>
            </li>
          ))}
        </ol>

        <div className="bienvenida__etapas">
          <span>Color según la etapa:</span>
          {ETAPAS.map(e => <span key={e.clase} className={`bienvenida__etapa tono-${e.clase}`}><i />{e.texto}</span>)}
        </div>

        <footer className="bienvenida__pie">
          <button className="btn btn--ghost" onClick={onCerrar}>Ahora no</button>
          <button ref={boton} className="btn btn--primary" onClick={onCrear}><Plus size={16} />Crear mi primera carpeta</button>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
