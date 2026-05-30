const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
const mxnDecimal = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })

export const fmt = {
  currency: (v: number | string) => mxn.format(parseFloat(String(v))),
  currencyDecimal: (v: number | string) => mxnDecimal.format(parseFloat(String(v))),
  date: (v: string) =>
    new Date(v).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }),
  datetime: (v: string) =>
    new Date(v).toLocaleString('es-MX', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    }),
  time: (v: string) =>
    new Date(v).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
  initials: (name: string) =>
    name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase(),
}
