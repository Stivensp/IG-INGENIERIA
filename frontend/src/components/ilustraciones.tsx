// Ilustraciones de obra (SVG propias, paleta del design system).
// Algunas reciben datos para reflejar el caso real (diámetro, metros, días...).

import type { ReactNode } from 'react'

const C = {
  tinta: '#0B142B',
  gris: '#6B6F76',
  grisClaro: '#E8D3A8',
  superficie: '#FFFFFF',
  rosa: '#F4C7A1',
  rosaFuerte: '#C05A2E',
  lavanda: '#CFE8F6',
  lavandaFuerte: '#2E6EA3',
  amarillo: '#B7D1A1',
  fondo: '#FAFAF0',
}

const T = { fontFamily: 'Inter, sans-serif', fontSize: 10, fill: C.gris }
const L = { stroke: C.tinta, strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' }

function Svg({ children, titulo, vb = '0 0 320 200' }: { children: ReactNode; titulo: string; vb?: string }) {
  return (
    <svg viewBox={vb} role="img" aria-label={titulo} xmlns="http://www.w3.org/2000/svg">
      <title>{titulo}</title>
      {children}
    </svg>
  )
}

function Etiqueta({ x, y, children, anchor = 'start', color = C.gris, peso = 400 }: {
  x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; color?: string; peso?: number
}) {
  return <text x={x} y={y} textAnchor={anchor} {...T} fill={color} fontWeight={peso}>{children}</text>
}

/** Persona con casco. */
function Persona({ x, y, casco = C.amarillo, cuerpo = C.lavanda, escala = 1, carpeta = false }: {
  x: number; y: number; casco?: string; cuerpo?: string; escala?: number; carpeta?: boolean
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${escala})`}>
      <rect x={-9} y={10} width={18} height={26} rx={8} {...L} fill={cuerpo} />
      <circle cx={0} cy={2} r={7} {...L} fill={C.superficie} />
      <path d="M-8 0 a8 8 0 0 1 16 0 z" {...L} fill={casco} />
      <path d="M-10 0 h20" {...L} />
      <path d="M-5 36 v10 M5 36 v10" {...L} />
      {carpeta && <rect x={8} y={16} width={9} height={12} rx={1.5} {...L} fill={C.superficie} />}
    </g>
  )
}

/* ========================================================================
   1. Talud estabilizado con anclajes
   ======================================================================== */

export function IlusTalud() {
  const anclajes = [0.2, 0.4, 0.6, 0.8].map(t => ({ x: 60 + 160 * t, y: 40 + 130 * t }))
  return (
    <Svg titulo="Corte de un talud estabilizado con anclajes">
      <defs>
        <pattern id="roca" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke={C.lavandaFuerte} strokeWidth="0.8" opacity="0.35" />
        </pattern>
      </defs>
      {/* terreno */}
      <path d="M0 40 H60 L220 170 H320 V200 H0 Z" fill={C.lavanda} opacity="0.55" />
      <path d="M0 40 H60 L220 170 H320 V200 H0 Z" fill="url(#roca)" />
      {/* masa inestable */}
      <path d="M38 40 H60 L220 170 H200 Q70 150 38 40 Z" fill={C.rosa} opacity="0.75" />
      <path d="M38 40 Q70 150 200 170" stroke={C.rosaFuerte} strokeWidth="1.5" strokeDasharray="4 4" fill="none" />
      <path d="M0 40 H60 L220 170 H320" {...L} />
      {/* anclajes */}
      {anclajes.map((a, i) => {
        const fin = { x: a.x - 82, y: a.y + 22 }
        const bulbo = { x: a.x - 50, y: a.y + 13.4 }
        return (
          <g key={i}>
            <line x1={a.x} y1={a.y} x2={fin.x} y2={fin.y} stroke={C.tinta} strokeWidth="2" strokeLinecap="round" />
            <line x1={bulbo.x} y1={bulbo.y} x2={fin.x} y2={fin.y} stroke={C.rosaFuerte} strokeWidth="5" strokeLinecap="round" opacity="0.8" />
            <rect x={a.x - 4} y={a.y - 4} width="8" height="8" rx="1.5" fill={C.amarillo} stroke={C.tinta} strokeWidth="1.2" transform={`rotate(-39 ${a.x} ${a.y})`} />
          </g>
        )
      })}
      {/* vía */}
      <rect x="220" y="170" width="100" height="8" fill={C.tinta} />
      <path d="M228 174 H316" stroke={C.amarillo} strokeWidth="1.2" strokeDasharray="6 5" />
      <g transform="translate(262 152)">
        <rect x="0" y="4" width="34" height="12" rx="4" {...L} fill={C.superficie} />
        <path d="M6 4 L10 -3 H24 L28 4" {...L} fill={C.superficie} />
        <circle cx="8" cy="17" r="3" fill={C.tinta} />
        <circle cx="26" cy="17" r="3" fill={C.tinta} />
      </g>
      {/* etiquetas */}
      <Etiqueta x={8} y={30}>Roca / suelo estable</Etiqueta>
      <Etiqueta x={150} y={70} color={C.rosaFuerte}>Superficie de falla</Etiqueta>
      <line x1="196" y1="132" x2="232" y2="112" stroke={C.gris} strokeWidth="0.8" />
      <Etiqueta x={234} y={110}>Platina + tuerca</Etiqueta>
      <line x1="60" y1="140" x2="60" y2="178" stroke={C.gris} strokeWidth="0.8" />
      <Etiqueta x={64} y={188} color={C.tinta}>Bulbo de lechada</Etiqueta>
      <Etiqueta x={316} y={194} anchor="end" color={C.tinta}>Vía</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   2. Equipo de perforación: compresor + perforadora + operador
   ======================================================================== */

export function IlusPerforacion() {
  return (
    <Svg titulo="Compresor alimentando la perforadora con aire comprimido">
      <path d="M0 168 H320" {...L} />
      <rect x="0" y="168" width="320" height="32" fill={C.grisClaro} />
      {/* compresor */}
      <g transform="translate(22 108)">
        <rect x="0" y="0" width="92" height="50" rx="10" {...L} fill={C.amarillo} />
        <path d="M14 12 h30 M14 20 h30 M14 28 h30" stroke={C.tinta} strokeWidth="1.2" strokeLinecap="round" />
        <rect x="58" y="10" width="24" height="18" rx="4" {...L} fill={C.superficie} />
        <circle cx="70" cy="19" r="5" {...L} fill="none" />
        <path d="M70 19 l3 -3" {...L} />
        <circle cx="22" cy="58" r="9" fill={C.tinta} />
        <circle cx="72" cy="58" r="9" fill={C.tinta} />
        <path d="M-10 36 H0" {...L} />
      </g>
      {/* manguera de aire */}
      <path d="M114 132 C150 132 150 170 190 160 S 222 120 232 112" stroke={C.lavandaFuerte} strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* perforadora (mástil inclinado) */}
      <g transform="translate(232 166) rotate(-20)">
        <rect x="-5" y="-118" width="10" height="118" rx="3" {...L} fill={C.superficie} />
        <rect x="-12" y="-74" width="24" height="22" rx="5" {...L} fill={C.rosa} />
        <line x1="0" y1="0" x2="0" y2="22" stroke={C.tinta} strokeWidth="3" strokeLinecap="round" />
      </g>
      <path d="M210 168 l12 -14 h24 l12 14" {...L} fill={C.superficie} />
      {/* operador */}
      <Persona x={286} y={118} />
      <Etiqueta x={22} y={98}>Compresor · consume ACPM</Etiqueta>
      <Etiqueta x={118} y={122} color={C.lavandaFuerte}>Aire comprimido</Etiqueta>
      <Etiqueta x={168} y={30}>Perforadora</Etiqueta>
      <Etiqueta x={268} y={186}>Operador</Etiqueta>
      <Etiqueta x={176} y={190}>Broca</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   3. Desgaste de la broca (dinámica)
   ======================================================================== */

export function IlusBroca({ metros = 120, vida = 1000, diametro = 4 }: { metros?: number; vida?: number; diametro?: number }) {
  const fr = Math.max(0, Math.min(1, metros / vida))
  const ancho = 260
  return (
    <Svg titulo={`Broca de ${diametro} pulgadas: se cobra el ${Math.round(fr * 100)} % de su vida útil`}>
      {/* broca */}
      <g transform="translate(30 50)">
        <rect x="0" y="12" width="150" height="16" rx="4" {...L} fill={C.grisClaro} />
        <path d="M20 12 v16 M40 12 v16" stroke={C.gris} strokeWidth="1" />
        <path d="M150 4 h40 a16 16 0 0 1 16 16 a16 16 0 0 1 -16 16 h-40 z" {...L} fill={C.lavanda} />
        {[0, 1, 2].map(i => <circle key={i} cx={196} cy={10 + i * 10} r="3.2" fill={C.tinta} />)}
        <circle cx="184" cy="20" r="3.2" fill={C.tinta} />
        <Etiqueta x={232} y={24} color={C.tinta} peso={600}>{`${diametro}"`}</Etiqueta>
      </g>
      {/* vida útil */}
      <g transform="translate(30 120)">
        <Etiqueta x={0} y={-8}>Vida útil de la broca</Etiqueta>
        <Etiqueta x={ancho} y={-8} anchor="end">{`${vida.toLocaleString('es-CO')} m`}</Etiqueta>
        <rect x="0" y="0" width={ancho} height="14" rx="7" fill={C.grisClaro} />
        <rect x="0" y="0" width={Math.max(14, ancho * fr)} height="14" rx="7" fill={C.rosaFuerte} />
        <Etiqueta x={0} y={32} color={C.tinta} peso={600}>{`Esta obra: ${metros.toLocaleString('es-CO')} m = ${(fr * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })} % de la broca`}</Etiqueta>
        <Etiqueta x={0} y={46}>Se cobra solo el desgaste, no la broca completa</Etiqueta>
      </g>
    </Svg>
  )
}

/* ========================================================================
   4. Consumo de combustible según diámetro (dinámica)
   ======================================================================== */

export function IlusCombustible({ consumos, diametro }: { consumos: { diametro_pulg: number; galones_por_metro: number }[]; diametro: number }) {
  const lista = consumos.length ? consumos : [{ diametro_pulg: 3, galones_por_metro: 0.3 }, { diametro_pulg: 4, galones_por_metro: 0.45 }, { diametro_pulg: 6, galones_por_metro: 0.7 }]
  const maxG = Math.max(...lista.map(c => c.galones_por_metro))
  const maxD = Math.max(...lista.map(c => c.diametro_pulg))
  const paso = 280 / lista.length
  return (
    <Svg titulo="A mayor diámetro de perforación, más galones de ACPM por metro">
      <path d="M0 120 H320" {...L} />
      <rect x="0" y="120" width="320" height="80" fill={C.lavanda} opacity="0.4" />
      {lista.map((c, i) => {
        const cx = 20 + paso * i + paso / 2
        const r = 6 + (c.diametro_pulg / maxD) * 14
        const activo = c.diametro_pulg === diametro
        const h = (c.galones_por_metro / maxG) * 60
        return (
          <g key={c.diametro_pulg}>
            {/* perforación vista en corte */}
            <rect x={cx - r} y={120} width={r * 2} height={56} fill={activo ? C.rosa : C.superficie} stroke={C.tinta} strokeWidth="1.2" />
            <Etiqueta x={cx} y={192} anchor="middle" color={C.tinta} peso={activo ? 600 : 400}>{`${c.diametro_pulg}"`}</Etiqueta>
            {/* galones */}
            <rect x={cx - 10} y={108 - h} width="20" height={h} rx="4" fill={activo ? C.amarillo : C.grisClaro} stroke={activo ? C.tinta : 'none'} strokeWidth="1.2" />
            <Etiqueta x={cx} y={100 - h} anchor="middle" color={activo ? C.tinta : C.gris} peso={activo ? 600 : 400}>
              {`${c.galones_por_metro.toLocaleString('es-CO')} gal/m`}
            </Etiqueta>
          </g>
        )
      })}
      <Etiqueta x={8} y={16}>Consumo del compresor por metro perforado</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   5. Detalle de un anclaje (corte)
   ======================================================================== */

export function IlusAnclaje() {
  return (
    <Svg titulo="Partes de un anclaje: perforación, barra, lechada y platina con tuerca">
      <defs>
        <pattern id="suelo" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <line x1="0" y1="0" x2="0" y2="10" stroke={C.gris} strokeWidth="0.7" opacity="0.35" />
        </pattern>
      </defs>
      <rect x="60" y="30" width="260" height="140" fill={C.lavanda} opacity="0.45" />
      <rect x="60" y="30" width="260" height="140" fill="url(#suelo)" />
      <path d="M60 30 V170" {...L} />
      {/* perforación con lechada */}
      <rect x="60" y="86" width="240" height="28" rx="4" fill={C.rosa} stroke={C.tinta} strokeWidth="1.2" />
      {/* barra corrugada */}
      <line x1="34" y1="100" x2="292" y2="100" stroke={C.tinta} strokeWidth="4" strokeLinecap="round" />
      {Array.from({ length: 22 }).map((_, i) => (
        <line key={i} x1={80 + i * 10} y1="96" x2={84 + i * 10} y2="104" stroke={C.superficie} strokeWidth="1" />
      ))}
      {/* platina y tuerca */}
      <rect x="50" y="70" width="10" height="60" rx="2" {...L} fill={C.amarillo} />
      <rect x="38" y="91" width="12" height="18" rx="2" fill={C.tinta} />
      <Etiqueta x={8} y={64}>Platina</Etiqueta>
      <line x1="30" y1="67" x2="52" y2="74" stroke={C.gris} strokeWidth="0.8" />
      <Etiqueta x={8} y={146}>Tuerca</Etiqueta>
      <line x1="26" y1="138" x2="42" y2="110" stroke={C.gris} strokeWidth="0.8" />
      <Etiqueta x={150} y={78} color={C.tinta}>Barra de anclaje</Etiqueta>
      <Etiqueta x={150} y={132} color={C.rosaFuerte}>Lechada de cemento</Etiqueta>
      <Etiqueta x={240} y={24}>Terreno</Etiqueta>
      <path d="M60 184 H300" stroke={C.gris} strokeWidth="0.8" />
      <path d="M60 180 v8 M300 180 v8" stroke={C.gris} strokeWidth="0.8" />
      <Etiqueta x={180} y={196} anchor="middle">Longitud perforada (≈ 6 m por anclaje en el caso)</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   6. Cuadrilla de obra
   ======================================================================== */

export function IlusCuadrilla() {
  const personas = [
    { x: 40, casco: C.amarillo, cuerpo: C.rosa, nombre: 'Operador' },
    { x: 100, casco: C.amarillo, cuerpo: C.lavanda, nombre: 'Ayudante' },
    { x: 150, casco: C.amarillo, cuerpo: C.lavanda, nombre: 'Ayudante' },
    { x: 200, casco: C.amarillo, cuerpo: C.lavanda, nombre: 'Ayudante' },
    { x: 268, casco: C.superficie, cuerpo: C.grisClaro, nombre: 'Residente', carpeta: true },
  ]
  return (
    <Svg titulo="Cuadrilla de cinco personas: operador, tres ayudantes y residente de obra">
      <rect x="0" y="150" width="320" height="50" fill={C.grisClaro} />
      <path d="M0 150 H320" {...L} />
      {personas.map((p, i) => (
        <g key={i}>
          <Persona x={p.x} y={92} casco={p.casco} cuerpo={p.cuerpo} escala={1.15} carpeta={p.carpeta} />
          <Etiqueta x={p.x} y={170} anchor="middle" color={C.tinta}>{p.nombre}</Etiqueta>
        </g>
      ))}
      <path d="M84 186 H216" stroke={C.gris} strokeWidth="0.8" />
      <Etiqueta x={150} y={196} anchor="middle">3 ayudantes</Etiqueta>
      <Etiqueta x={8} y={24}>5 personas en obra → 5 raciones de alimentación por día</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   7. Catálogo de insumos
   ======================================================================== */

export function IlusCatalogo() {
  return (
    <Svg titulo="Bodega con insumos de obra y etiquetas de precio">
      <path d="M20 70 H300 M20 140 H300" stroke={C.tinta} strokeWidth="2" strokeLinecap="round" />
      <path d="M24 70 V180 M296 70 V180" {...L} />
      {/* bultos de cemento */}
      {[0, 1, 2].map(i => (
        <rect key={i} x={36 + i * 26} y={40} width="24" height="30" rx="6" {...L} fill={C.superficie} />
      ))}
      <Etiqueta x={36} y={34}>Cemento</Etiqueta>
      {/* barras */}
      {[0, 1, 2, 3].map(i => (
        <line key={i} x1="136" y1={46 + i * 6} x2="236" y2={46 + i * 6} stroke={C.tinta} strokeWidth="2.5" strokeLinecap="round" />
      ))}
      <Etiqueta x={136} y={34}>Barras de anclaje</Etiqueta>
      {/* etiqueta de precio */}
      <g transform="translate(248 38)">
        <path d="M0 0 h34 l8 10 l-8 10 h-34 z" {...L} fill={C.amarillo} />
        <circle cx="6" cy="10" r="2" fill={C.tinta} />
        <Etiqueta x={13} y={13} color={C.tinta} peso={600}>$</Etiqueta>
      </g>
      {/* platinas */}
      {[0, 1, 2].map(i => (
        <rect key={i} x={40 + i * 8} y={112 - i * 6} width="30" height="22" rx="3" {...L} fill={C.amarillo} />
      ))}
      <Etiqueta x={40} y={96}>Platinas</Etiqueta>
      {/* caneca ACPM */}
      <g transform="translate(140 96)">
        <rect x="0" y="0" width="34" height="44" rx="5" {...L} fill={C.rosa} />
        <path d="M0 14 h34 M0 30 h34" {...L} />
      </g>
      <Etiqueta x={180} y={130}>ACPM</Etiqueta>
      {/* broca */}
      <g transform="translate(220 116)">
        <rect x="0" y="6" width="44" height="8" rx="2" {...L} fill={C.grisClaro} />
        <path d="M44 0 h12 a10 10 0 0 1 0 20 h-12 z" {...L} fill={C.lavanda} />
      </g>
      <Etiqueta x={222} y={110}>Brocas</Etiqueta>
      <Etiqueta x={160} y={170} anchor="middle" color={C.tinta} peso={600}>Un solo precio por insumo, para todas las cotizaciones</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   8. AIU: del costo directo al precio de venta (dinámica)
   ======================================================================== */

export function IlusAIU({ a = 10, i = 5, u = 12, iva = 19 }: { a?: number; i?: number; u?: number; iva?: number }) {
  const base = 100
  const ivaPct = (u * iva) / 100
  const partes = [
    { n: 'Costos directos', v: base, c: C.grisClaro },
    { n: `Administración ${a} %`, v: a, c: C.lavanda },
    { n: `Imprevistos ${i} %`, v: i, c: C.rosa },
    { n: `Utilidad ${u} %`, v: u, c: C.amarillo },
    { n: `IVA ${iva} % de U`, v: ivaPct, c: C.lavandaFuerte },
  ]
  const total = partes.reduce((s, p) => s + p.v, 0)
  const alto = 160
  let y = 180
  return (
    <Svg titulo="Bloques del precio: costos directos más administración, imprevistos, utilidad e IVA sobre la utilidad">
      {partes.map((p, k) => {
        const h = Math.max(6, (p.v / total) * alto)
        y -= h + 2
        return (
          <g key={k}>
            <rect x="40" y={y} width="110" height={h} rx="6" fill={p.c} stroke={C.tinta} strokeWidth="1" />
            <line x1="156" y1={y + h / 2} x2="172" y2={y + h / 2} stroke={C.gris} strokeWidth="0.8" />
            <Etiqueta x={176} y={y + h / 2 + 3} color={C.tinta}>{p.n}</Etiqueta>
          </g>
        )
      })}
      <Etiqueta x={176} y={194}>{`Precio ≈ CD × ${(total / 100).toLocaleString('es-CO', { maximumFractionDigits: 4 })}`}</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   9. Bitácora y semáforo (control de obra)
   ======================================================================== */

export function IlusControl() {
  return (
    <Svg titulo="Residente registrando gastos en la bitácora y semáforo de control">
      {/* bitácora */}
      <g transform="translate(40 26)">
        <rect x="0" y="6" width="120" height="150" rx="10" {...L} fill={C.superficie} />
        <rect x="38" y="0" width="44" height="14" rx="5" {...L} fill={C.lavanda} />
        {[0, 1, 2, 3, 4, 5].map(k => (
          <g key={k}>
            <path d={`M16 ${38 + k * 18} h62`} stroke={C.grisClaro} strokeWidth="5" strokeLinecap="round" />
            <circle cx="98" cy={38 + k * 18} r="4" fill={[C.amarillo, C.lavanda, C.rosaFuerte, C.lavanda, C.rosaFuerte, C.rosaFuerte][k]} />
          </g>
        ))}
        <Etiqueta x={60} y={170} anchor="middle">Bitácora de obra</Etiqueta>
      </g>
      {/* semáforo */}
      <g transform="translate(206 30)">
        <rect x="0" y="0" width="44" height="118" rx="22" fill={C.tinta} />
        <circle cx="22" cy="24" r="12" fill="#F8DCD7" stroke="#A33A2C" strokeWidth="1.5" />
        <circle cx="22" cy="59" r="12" fill="#F8F1B8" stroke="#6E5F00" strokeWidth="1.5" />
        <circle cx="22" cy="94" r="12" fill="#E1F0DE" stroke="#2F6B3B" strokeWidth="1.5" />
        <path d="M22 118 v40" stroke={C.tinta} strokeWidth="4" />
        <Etiqueta x={56} y={27}>{'> 10 %'}</Etiqueta>
        <Etiqueta x={56} y={62}>0–10 %</Etiqueta>
        <Etiqueta x={56} y={97}>≤ 0 %</Etiqueta>
      </g>
      <Etiqueta x={228} y={196} anchor="middle">Desviación por rubro</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   10. Rendimiento: metros por día (dinámica)
   ======================================================================== */

export function IlusRendimiento({ metros = 120, diasPlan = 6, diasReal = 7 }: { metros?: number; diasPlan?: number; diasReal?: number }) {
  const ancho = 270
  const fila = (y: number, dias: number, color: string, titulo: string) => {
    const n = Math.max(1, Math.round(dias))
    const w = ancho / n
    return (
      <g>
        <Etiqueta x={24} y={y - 8} color={C.tinta} peso={600}>{titulo}</Etiqueta>
        <Etiqueta x={24 + ancho} y={y - 8} anchor="end">{`${(metros / dias).toLocaleString('es-CO', { maximumFractionDigits: 2 })} m/día`}</Etiqueta>
        {Array.from({ length: n }).map((_, k) => (
          <g key={k}>
            <rect x={24 + k * w + 1} y={y} width={w - 2} height="22" rx="6" fill={color} stroke={C.tinta} strokeWidth="1" />
            <Etiqueta x={24 + k * w + w / 2} y={y + 14} anchor="middle" color={C.tinta}>{`D${k + 1}`}</Etiqueta>
          </g>
        ))}
      </g>
    )
  }
  return (
    <Svg titulo={`Los mismos ${metros} metros repartidos en ${diasPlan} días planeados y ${diasReal} días reales`}>
      {fila(46, diasPlan, C.lavanda, `Planeado · ${diasPlan} días`)}
      {fila(112, diasReal, C.rosa, `Real · ${diasReal} días`)}
      <path d={`M24 170 H${24 + ancho}`} stroke={C.tinta} strokeWidth="1.5" />
      <path d={`M24 165 v10 M${24 + ancho} 165 v10`} stroke={C.tinta} strokeWidth="1.5" />
      <Etiqueta x={24 + ancho / 2} y={188} anchor="middle" color={C.tinta}>{`${metros} m perforados en ambos casos`}</Etiqueta>
    </Svg>
  )
}

/* ========================================================================
   11. Visita técnica (topografía / medición de cantidades)
   ======================================================================== */

export function IlusVisita() {
  return (
    <Svg titulo="Ingeniero en visita técnica midiendo el talud con un nivel">
      <path d="M0 60 H70 L230 170 H320" {...L} />
      <path d="M0 60 H70 L230 170 H320 V200 H0 Z" fill={C.lavanda} opacity="0.45" />
      {/* cinta de medición sobre el talud */}
      <path d="M80 67 L220 163" stroke={C.rosaFuerte} strokeWidth="1.5" strokeDasharray="3 4" />
      <Etiqueta x={160} y={100} color={C.rosaFuerte}>Longitud y área a tratar</Etiqueta>
      {/* trípode */}
      <g transform="translate(262 120)">
        <path d="M0 0 L-12 48 M0 0 L12 48 M0 0 L0 48" {...L} />
        <rect x="-12" y="-12" width="24" height="12" rx="3" {...L} fill={C.amarillo} />
      </g>
      <Persona x={296} y={110} casco={C.superficie} cuerpo={C.grisClaro} carpeta />
      <Etiqueta x={8} y={48}>Corona del talud</Etiqueta>
      <Etiqueta x={316} y={196} anchor="end" color={C.tinta}>Ingeniero · cantidades de obra</Etiqueta>
    </Svg>
  )
}
