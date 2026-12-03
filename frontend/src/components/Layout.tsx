import { useCallback, useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { api } from '../lib/api'
import { useEstado } from '../lib/estado'
import { MenuNavegacion } from './MenuNavegacion'
import { BarraLateral } from './BarraLateral'
import { PanelAlertas } from './PanelAlertas'
import { AlertasProvider } from '../lib/alertas'

export function Layout() {
  const { pathname, hash } = useLocation()
  const { setCodigo, refrescar, avisar, version, proyecto, vacio } = useEstado()
  const [menu, setMenu] = useState(() => new URLSearchParams(window.location.search).has('menu'))

  const cerrarMenu = useCallback(() => setMenu(false), [])

  // Ctrl/Cmd + K abre o cierra el menú.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setMenu(m => !m) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  // Al navegar a una sección (#ancla), espera a que cargue la página y baja hasta ella.
  useEffect(() => {
    if (!hash) { window.scrollTo({ top: 0 }); return }
    const id = decodeURIComponent(hash.slice(1))
    let intentos = 0
    const buscar = setInterval(() => {
      const el = document.getElementById(id)
      if (el || ++intentos > 30) {
        clearInterval(buscar)
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        el?.classList.add('resaltado')
        setTimeout(() => el?.classList.remove('resaltado'), 1400)
      }
    }, 60)
    return () => clearInterval(buscar)
  }, [pathname, hash])

  const restaurar = async () => {
    if (!confirm('¿Restaurar todos los datos al caso original? Se perderán los cambios hechos en precios, parámetros y cotizaciones.')) return
    try {
      await api.restaurar()
      setCodigo('COT-001')
      refrescar()
      avisar('Datos del caso restaurados')
    } catch (e) {
      avisar((e as Error).message, true)
    }
  }

  return (
    <AlertasProvider>
    <div className={`app app--tono-${proyecto?.color ?? 'lavanda'} ${menu ? 'app--menu' : ''}`}>
      <BarraLateral onAbrirMenu={() => setMenu(true)} onRestaurar={restaurar} menuAbierto={menu} />

      <div className="main">
        {/* key: la página entra con una transición suave al cambiar de ruta */}
        <main className="page page--entrada" key={pathname} data-version={version}>
          {/* Sin ninguna carpeta no hay proyecto que mostrar: se va a Proyectos */}
          {vacio && !/^\/(catalogo|rubros|parametros|guia|proyectos)/.test(pathname) ? <Navigate to="/proyectos" replace /> : <Outlet />}
        </main>
      </div>

      <MenuNavegacion abierto={menu} onCerrar={cerrarMenu} onRestaurar={restaurar} />
      <PanelAlertas />
    </div>
    </AlertasProvider>
  )
}
