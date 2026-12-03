import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { api } from '../lib/api'
import { useDatos, useEstado } from '../lib/estado'
import { Contexto, PageHead } from '../components/ui'
import {
  IlusAIU, IlusAnclaje, IlusBroca, IlusCatalogo, IlusCombustible, IlusControl,
  IlusCuadrilla, IlusPerforacion, IlusRendimiento, IlusTalud, IlusVisita,
} from '../components/ilustraciones'

interface Paso {
  titulo: string
  arte: ReactNode
  quien: string
  texto: string
  puntos: string[]
  enSistema: { texto: string; to: string }
  tono: 'pink' | 'lavender' | 'yellow'
}

export default function Guia() {
  const { codigo } = useEstado()
  const { datos } = useDatos(() => api.control(codigo), [codigo])
  const { datos: consumos } = useDatos(api.combustible, [])
  const a = datos?.cotizacion.actividad
  const ej = datos?.ejecucion

  const pasos: Paso[] = [
    {
      titulo: 'El problema: un talud inestable',
      arte: <IlusTalud />,
      quien: 'Ingeniero geotecnista',
      texto: 'Junto a una vía, una ladera puede deslizarse por una superficie de falla. El geotecnista estudia el suelo y diseña cuántos anclajes, de qué longitud y diámetro hacen falta para "coser" la masa inestable al terreno firme.',
      puntos: ['Resultado del diseño: metros a perforar, diámetro y número de anclajes.', 'En el caso: 120 m de perforación de 4" para 20 anclajes.'],
      enSistema: { texto: 'Datos de la perforación en el Cotizador', to: '/cotizacion' },
      tono: 'lavender',
    },
    {
      titulo: 'Visita técnica y cantidades de obra',
      arte: <IlusVisita />,
      quien: 'Ingeniero de presupuestos / comercial',
      texto: 'Antes de cotizar se visita el sitio: se mide el área, se revisa el acceso de equipos (peajes, distancia) y se estima cuántos días tomará el trabajo según el rendimiento esperado de la perforadora.',
      puntos: ['De aquí salen las cantidades: días, personas, viajes, peajes.', 'Días planeados = metros ÷ rendimiento esperado (120 m ÷ 20 m/día = 6 días).'],
      enSistema: { texto: 'Cantidades en el detalle de costos', to: '/cotizacion' },
      tono: 'yellow',
    },
    {
      titulo: 'Catálogo de insumos y precios',
      arte: <IlusCatalogo />,
      quien: 'Compras / presupuestos',
      texto: 'Cada insumo (equipo por día, material por unidad, jornal, galón de ACPM) tiene un precio vigente. En el sector esto alimenta los APU (análisis de precios unitarios). El dolor actual: el mismo precio copiado en muchas hojas de Excel.',
      puntos: ['Un precio, un lugar: el sistema lo consulta, no lo copia.', 'Cambiar el precio del ACPM actualiza todas las cotizaciones al instante.'],
      enSistema: { texto: 'Catálogo de precios', to: '/catalogo' },
      tono: 'pink',
    },
    {
      titulo: 'La cuadrilla',
      arte: <IlusCuadrilla />,
      quien: 'Residente de obra',
      texto: 'El operador maneja la perforadora, los ayudantes manipulan barras, preparan e inyectan la lechada, y el residente (ingeniero en obra) dirige, controla calidad y lleva la bitácora.',
      puntos: ['La mano de obra se paga por día: si la obra se alarga, cuesta más.', 'Cada persona en obra recibe alimentación e hidratación diaria (5 personas).'],
      enSistema: { texto: 'Rubro Mano de obra y Alimentación', to: '/cotizacion' },
      tono: 'lavender',
    },
    {
      titulo: 'Perforación: compresor y perforadora',
      arte: <IlusPerforacion />,
      quien: 'Operador de perforadora',
      texto: 'La perforadora neumática funciona con el aire que produce el compresor, que a su vez consume ACPM. Ambos equipos se alquilan por día y se movilizan en camión hasta la obra (ida y regreso).',
      puntos: ['Equipos: tarifa diaria × días.', 'Transporte: 2 viajes de movilización.'],
      enSistema: { texto: 'Rubro Equipos y Transporte', to: '/cotizacion' },
      tono: 'yellow',
    },
    {
      titulo: 'Desgaste de la broca',
      arte: <IlusBroca metros={a?.metros} diametro={a?.diametro_pulg} />,
      quien: 'Presupuestos',
      texto: 'La broca es costosa pero dura muchos metros. Cobrarla completa en cada obra sería inflar el precio y perder competitividad; por eso se cobra proporcional a los metros que se perforan.',
      puntos: ['Desgaste = precio ÷ vida útil × metros perforados.', '2.400.000 ÷ 1.000 m × 120 m = 288.000.'],
      enSistema: { texto: 'Línea de broca en el Cotizador', to: '/cotizacion' },
      tono: 'pink',
    },
    {
      titulo: 'Combustible según el diámetro',
      arte: <IlusCombustible consumos={consumos ?? []} diametro={a?.diametro_pulg ?? 4} />,
      quien: 'Presupuestos / operador',
      texto: 'Perforar un hueco más ancho exige más aire por metro y, por tanto, más ACPM. Por eso el combustible no es una cantidad fija: depende de los metros y del diámetro.',
      puntos: ['Combustible = metros × galones/m del diámetro × precio del galón.', '4": 120 m × 0,45 gal/m = 54 galones.'],
      enSistema: { texto: 'Tabla de consumo en Parámetros', to: '/parametros' },
      tono: 'yellow',
    },
    {
      titulo: 'Instalación del anclaje',
      arte: <IlusAnclaje />,
      quien: 'Cuadrilla + residente',
      texto: 'En cada perforación se introduce la barra, se inyecta la lechada de cemento que la adhiere al terreno y, al fraguar, se coloca la platina con tuerca en la cara del talud.',
      puntos: ['Materiales: barra por metro, bultos de cemento, platinas por anclaje.', 'En el caso: 120 m de barra, 60 bultos y 20 platinas.'],
      enSistema: { texto: 'Rubro Materiales', to: '/cotizacion' },
      tono: 'lavender',
    },
    {
      titulo: 'Del costo al precio: AIU + IVA',
      arte: <IlusAIU a={datos?.cotizacion.porcentajes.administracion} i={datos?.cotizacion.porcentajes.imprevistos} u={datos?.cotizacion.porcentajes.utilidad} iva={datos?.cotizacion.porcentajes.iva} />,
      quien: 'Gerencia / comercial',
      texto: 'Sobre los costos directos se suman Administración, Imprevistos y Utilidad. En contratos de construcción en Colombia el IVA del 19 % se calcula solo sobre la utilidad, no sobre el total.',
      puntos: ['Total = CD + A + I + U + IVA(U).', 'La utilidad depende del tipo de proyecto (12 %, 20 % o 30 %).'],
      enSistema: { texto: 'Resumen de la cotización', to: '/cotizacion' },
      tono: 'pink',
    },
    {
      titulo: 'Control en obra: bitácora y semáforo',
      arte: <IlusControl />,
      quien: 'Residente y director de obra',
      texto: 'Mientras se ejecuta, el residente registra gastos por rubro. Comparar contra el presupuesto muestra a tiempo qué rubro se está pasando, sin esperar el cierre contable.',
      puntos: ['Verde ≤ 0 %, amarillo hasta 10 %, rojo por encima.', 'El sobrecosto se cubre con imprevistos; lo que exceda, sale de la utilidad.'],
      enSistema: { texto: 'Control de obra', to: '/control' },
      tono: 'yellow',
    },
    {
      titulo: 'Rendimiento: el indicador del director',
      arte: <IlusRendimiento metros={ej?.metros_reales ?? a?.metros} diasPlan={a?.dias} diasReal={ej?.dias_reales} />,
      quien: 'Director de obra',
      texto: 'Metros perforados por día. Cuando el rendimiento cae, la obra se alarga y arrastra a todos los rubros que se pagan por día. Es la causa más común de pérdida de utilidad en obras cortas.',
      puntos: ['Planeado: 120 m ÷ 6 días = 20 m/día.', 'Real: 120 m ÷ 7 días = 17,14 m/día (−14,29 %).'],
      enSistema: { texto: 'Tarjeta de rendimiento', to: '/control' },
      tono: 'lavender',
    },
  ]

  return (
    <>
      <PageHead
        eyebrow="Contexto de ingeniería"
        title="Guía de obra"
        description="Qué hace cada ingeniero en un proyecto de anclajes, paso a paso, y dónde aparece cada situación en el sistema."
      />
      <div className="stack">
        {pasos.map((p, i) => (
          <Contexto key={p.titulo} id={`paso-${i + 1}`} etiqueta={`Paso ${i + 1}`} titulo={p.titulo} arte={p.arte} tono={p.tono} plegable={false} puntos={p.puntos}>
            <span className="meta" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>{p.quien}</span>
            <p>{p.texto}</p>
            <Link to={p.enSistema.to} className="btn btn--secondary btn--sm" style={{ alignSelf: 'flex-start', marginTop: 4 }}>
              {p.enSistema.texto}<ArrowRight size={14} />
            </Link>
          </Contexto>
        ))}
      </div>
    </>
  )
}
