// Formato colombiano: punto para miles, coma para decimales.

const cop0 = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0, minimumFractionDigits: 0 })
const cop2 = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2, minimumFractionDigits: 2 })

/** $ 26.219.277 (redondeado a pesos, como se presenta al cliente). */
export const pesos = (n: number) => cop0.format(n).replace(/\s/g, ' ')

/** $ 26.219.276,80 (valor exacto con centavos). */
export const pesosExactos = (n: number) => cop2.format(n).replace(/\s/g, ' ')

/** Abreviado para espacios pequeños: $ 26,2 M */
export const pesosCortos = (n: number) => {
  const abs = Math.abs(n)
  const signo = n < 0 ? '−' : ''
  if (abs >= 1e6) return `${signo}$ ${(abs / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`
  if (abs >= 1e3) return `${signo}$ ${(abs / 1e3).toLocaleString('es-CO', { maximumFractionDigits: 0 })} mil`
  return `${signo}$ ${abs.toLocaleString('es-CO')}`
}

export const numero = (n: number, dec = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: dec })

export const pct = (n: number, dec = 2) => `${n.toLocaleString('es-CO', { minimumFractionDigits: dec, maximumFractionDigits: dec })} %`

/** +8,10 % / −2,00 % con signo explícito. */
export const pctSigno = (n: number, dec = 2) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${pct(Math.abs(n), dec)}`

export const pesosSigno = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${pesos(Math.abs(n))}`

export const pulgadas = (n: number) => `${numero(n, 2)}"`

/** Fecha UTC de SQLite ("AAAA-MM-DD HH:MM:SS") → Date. */
export const fechaSqlite = (s: string) => new Date(s.replace(' ', 'T') + 'Z')

/** "hace 12 min", "hace 3 h", "ayer", "hace 5 días" o la fecha. */
export function haceCuanto(s: string | undefined): string {
  if (!s) return ''
  const seg = Math.max(0, (Date.now() - fechaSqlite(s).getTime()) / 1000)
  if (seg < 60) return 'hace un momento'
  if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`
  if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`
  if (seg < 172800) return 'ayer'
  if (seg < 604800) return `hace ${Math.floor(seg / 86400)} días`
  return fechaCorta(s)
}

/** "2 dic 2026" */
export const fechaCorta = (s: string) =>
  fechaSqlite(s).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '')

/** Formatea pesos mientras se escribe: 5088000 -> "5.088.000" (coma para decimales). */
export function pesosEnVivo(t: string): string {
  const limpio = t.replace(/[^\d,]/g, '')
  const [ent, ...dec] = limpio.split(',')
  const entero = ent.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return dec.length ? `${entero || '0'},${dec.join('').slice(0, 2)}` : entero
}

/** Lee un valor escrito en pesos ("5.088.000,50" -> 5088000.5). */
export const leerPesos = (t: string) => Number(t.replace(/\./g, '').replace(',', '.').trim())

/** Valor numérico mostrado como pesos editables ("5.088.000"). */
export const pesosEditables = (n: number) => pesosEnVivo(String(n).replace('.', ','))

/** onChange para campos de dinero: pone los puntos y deja el cursor en su sitio. */
export function escribirPesos(el: HTMLInputElement, set: (v: string) => void) {
  const pos = el.selectionStart ?? el.value.length
  const derecha = el.value.slice(pos).replace(/[^\d,]/g, '').length
  const nuevo = pesosEnVivo(el.value)
  set(nuevo)
  requestAnimationFrame(() => {
    let i = nuevo.length, cuenta = 0
    while (i > 0 && cuenta < derecha) { i--; if (/[\d,]/.test(nuevo[i])) cuenta++ }
    try { el.setSelectionRange(i, i) } catch { /* el campo ya no existe */ }
  })
}
