import { ForaneoPricingDetails } from '@divoc/ui'
import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Download, Loader2, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useParams } from 'react-router-dom'
import type { PublicQuoteAcceptanceView } from '@divoc/shared-types'
import { api } from '@/lib/api'

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })

const stateCopy: Record<Exclude<PublicQuoteAcceptanceView['state'], 'available'>, { title: string; detail: string }> = {
  accepted: {
    title: 'Cotización ya aceptada',
    detail: 'La aceptación quedó registrada. DIVOC continuará con la asignación de unidad y chofer.',
  },
  expired: {
    title: 'La cotización venció',
    detail: 'Solicite a su ejecutivo que publique y envíe una nueva versión.',
  },
  superseded: {
    title: 'Existe una versión más reciente',
    detail: 'Use el enlace del correo más reciente para revisar la cotización vigente.',
  },
  revoked: {
    title: 'Este enlace ya no está vigente',
    detail: 'Solicite a su ejecutivo que reenvíe la cotización.',
  },
}

export default function AceptarCotizacion() {
  const { token = '' } = useParams()
  const secret = useMemo(() => decodeURIComponent(window.location.hash.slice(1)), [])
  const [quote, setQuote] = useState<PublicQuoteAcceptanceView | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [accepting, setAccepting] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!token || !secret) {
      setError('El enlace de aceptación está incompleto.')
      setLoading(false)
      return
    }
    api.getPublicQuoteAcceptance(token, secret)
      .then(result => { if (!cancelled) setQuote(result.quote) })
      .catch(reason => { if (!cancelled) setError((reason as Error).message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [secret, token])

  async function accept() {
    if (!quote || !confirmed) return
    setAccepting(true)
    setError('')
    try {
      const result = await api.acceptPublicQuote(token, secret)
      setQuote(result.quote)
      setConfirmed(false)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setAccepting(false)
    }
  }

  async function downloadPdf() {
    if (!quote) return
    setDownloading(true)
    setError('')
    try {
      await api.downloadPublicQuote(token, secret, quote.folio)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex items-center justify-between">
          <div>
            <img src="/divoc-wordmark.svg" alt="DIVOC" width={347} height={88} className="mb-2 h-auto w-36" />
            <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Transporte ejecutivo</p>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" /> Enlace seguro
          </div>
        </header>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="flex min-h-72 items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-divoc-gold" /></div>
          ) : !quote ? (
            <div className="p-8 text-center">
              <TriangleAlert className="mx-auto mb-3 h-9 w-9 text-amber-500" />
              <h1 className="text-xl font-semibold text-divoc-navy">No fue posible abrir la cotización</h1>
              <p className="mt-2 text-sm text-slate-600">{error || 'Verifique que abrió el enlace completo recibido por correo.'}</p>
            </div>
          ) : (
            <>
              <div className="border-b border-slate-100 p-6 sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-wide text-divoc-gold">Cotización de servicio</p>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-bold text-divoc-navy">{quote.folio}</h1>
                    <p className="mt-1 text-sm text-slate-600">Versión {quote.version} · Solicitud {quote.itineraryFolio}</p>
                    <p className="text-sm text-slate-600">Cliente: {quote.customerName}</p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs uppercase tracking-wide text-slate-500">Total</p>
                    <p className="text-2xl font-bold text-divoc-navy">{money.format(Number(quote.budgetTotal))}</p>
                    <p className="text-xs text-slate-500">Vigente hasta {dateTime.format(new Date(quote.validUntil))}</p>
                  </div>
                </div>
              </div>

              <div className="p-6 sm:p-8">
                <div className="space-y-3">
                  {quote.foraneoSegments?.map(row => <ForaneoPricingDetails key={row.reservationId} title={`Foráneo · ${row.folio}`} pricing={row.pricing} />)}
                  {quote.lines.map(line => (
                    <article key={`${line.sequence}-${line.scheduledAt}`} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap justify-between gap-2">
                        <p className="font-semibold text-divoc-navy">Tramo {line.sequence} · {dateTime.format(new Date(line.scheduledAt))}</p>
                        <p className="font-semibold text-divoc-navy">{money.format(Number(line.budgetAmount))}</p>
                      </div>
                      <p className="mt-2 text-sm text-slate-700">{line.pickup} → {line.dropoff}</p>
                      <p className="mt-1 text-xs text-slate-500">{line.passengerName} · {line.passengers} pasajero(s)</p>
                    </article>
                  ))}
                </div>

                <button type="button" onClick={downloadPdf} disabled={downloading}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-divoc-navy disabled:opacity-50">
                  {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Descargar PDF
                </button>

                {quote.state === 'available' ? (
                  <div className="mt-6 rounded-xl border border-divoc-gold/40 bg-amber-50 p-4">
                    <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
                      <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} className="mt-0.5 h-4 w-4" />
                      <span>Confirmo que revisé esta versión y acepto la cotización por <strong>{money.format(Number(quote.budgetTotal))}</strong>.</span>
                    </label>
                    <button type="button" onClick={accept} disabled={!confirmed || accepting}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-divoc-navy px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">
                      {accepting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Aceptar cotización
                    </button>
                    <p className="mt-3 text-xs text-slate-500">La aceptación es irreversible. Si requiere una corrección, contacte a su ejecutivo antes de aceptar.</p>
                  </div>
                ) : (
                  <div className={`mt-6 rounded-xl border p-4 ${quote.state === 'accepted' ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                    <div className="flex items-start gap-3">
                      {quote.state === 'accepted' ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" /> : <TriangleAlert className="mt-0.5 h-5 w-5 text-amber-600" />}
                      <div>
                        <p className="font-semibold text-divoc-navy">{stateCopy[quote.state].title}</p>
                        <p className="mt-1 text-sm text-slate-600">{stateCopy[quote.state].detail}</p>
                        {quote.acceptedAt && <p className="mt-1 text-xs text-slate-500">Registrada el {dateTime.format(new Date(quote.acceptedAt))}</p>}
                      </div>
                    </div>
                  </div>
                )}
                {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
