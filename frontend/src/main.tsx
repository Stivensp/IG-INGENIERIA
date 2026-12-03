import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './styles/global.css'
import './styles/menu.css'
import './styles/sidebar.css'
import './styles/proyectos.css'
import './styles/cartera.css'
import { EstadoProvider } from './lib/estado'
import { Layout } from './components/Layout'
import Cotizador from './pages/Cotizador'
import Control from './pages/Control'
import Catalogo from './pages/Catalogo'
import Parametros from './pages/Parametros'
import Maestros from './pages/Maestros'
import Guia from './pages/Guia'
import Proyectos from './pages/Proyectos'
import ResumenProyecto, { AbrirProyecto } from './pages/ProyectoDetalle'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <EstadoProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<ResumenProyecto />} />
            <Route path="cotizacion" element={<Cotizador />} />
            <Route path="control" element={<Control />} />
            <Route path="catalogo" element={<Catalogo />} />
            <Route path="parametros" element={<Parametros />} />
            <Route path="rubros" element={<Maestros />} />
            <Route path="guia" element={<Guia />} />
            <Route path="proyectos" element={<Proyectos />} />
            <Route path="proyectos/:codigo" element={<AbrirProyecto />} />
            <Route path="*" element={<ResumenProyecto />} />
          </Route>
        </Routes>
      </EstadoProvider>
    </BrowserRouter>
  </StrictMode>,
)
