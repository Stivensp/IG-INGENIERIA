// Logo de la empresa, redibujado en vector a partir de la imagen original.
// Por defecto va a color (verde, azul y café de la marca). Con mono usa currentColor.

const COLOR = { verde: '#9DAD10', azul: '#149BD7', cafe: '#6C3B1F' }

export function Logo({ size = 24, className = '', mono = false }: { size?: number; className?: string; mono?: boolean }) {
  const c = (color: string) => (mono ? 'currentColor' : color)
  return (
    <svg className={`logo ${className}`} width={size} height={size * (44 / 54)} viewBox="7 6 54 44" fill="none"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d="M17.6 15.4 A16.2 16.2 0 0 1 39.6 15.4" stroke={c(COLOR.verde)} strokeWidth="6" />
      <circle cx="12.3" cy="24.4" r="3.5" fill={c(COLOR.azul)} />
      <path d="M11.6 31.4 A17.4 17.4 0 0 0 23 44.6" stroke={c(COLOR.azul)} strokeWidth="6.4" />
      <path d="M28.6 28 H46 A17.4 17.4 0 0 1 32 45.1" stroke={c(COLOR.verde)} strokeWidth="6.4" />
      <path d="M50.4 13.4 L51.6 26" stroke={c(COLOR.cafe)} strokeWidth="3.2" strokeLinecap="butt" />
      <path d="M44 19.8 H59" stroke={c(COLOR.cafe)} strokeWidth="2.8" strokeLinecap="butt" />
    </svg>
  )
}
