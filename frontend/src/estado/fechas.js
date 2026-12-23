// Fechas como texto local AAAA-MM-DD (el mismo formato que DATE en MySQL).
const dos = (n) => String(n).padStart(2, '0')

export const aTexto = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
export const aFecha = (t) => {
  const [a, m, d] = t.split('-').map(Number)
  return new Date(a, m - 1, d)
}
export const hoy = () => aTexto(new Date())
export const ahora = () => {
  const d = new Date()
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`
}
export const sumarDias = (t, n) => {
  const d = aFecha(t)
  d.setDate(d.getDate() + n)
  return aTexto(d)
}
export const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86400000)
export const lunesDe = (t) => sumarDias(t, -((aFecha(t).getDay() + 6) % 7))

const formato = (opciones) => {
  const f = new Intl.DateTimeFormat('es', opciones)
  return (t) => f.format(aFecha(t))
}
export const fechaCorta = formato({ day: 'numeric', month: 'short' })
export const fechaLarga = formato({ weekday: 'long', day: 'numeric', month: 'long' })
export const mesYAnio = formato({ month: 'long', year: 'numeric' })
export const diaSemana = formato({ weekday: 'short' })
export const fechaCompleta = formato({ day: 'numeric', month: 'short', year: 'numeric' })

export const relativa = (t) => {
  const n = diasEntre(hoy(), t)
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  return n > 0 ? `en ${n} días` : `hace ${-n} días`
}
