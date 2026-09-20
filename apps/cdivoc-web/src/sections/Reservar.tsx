import { useEffect, useRef, useState, type FormEvent } from 'react'
import { businessDateKey } from '@divoc/shared-types'
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, Loader2, Minus, Plus, Route, UserRound, ClipboardCheck, ShieldCheck, ArrowUpRight } from 'lucide-react'
import LocationAutocomplete from '@/components/ui/LocationAutocomplete'
import ReservationSummary from '@/components/reservations/ReservationSummary'
import { emptyReservation, tripFields, validateReservation, type ReservationErrors, type ReservationField, type ReservationForm } from '@/lib/reservation-request'
import { useI18n } from '@/i18n'

const STEPS = [
  { label: 'Traslado', title: '¿A dónde lo llevamos?', Icon: Route },
  { label: 'Contacto', title: '¿Cómo podemos contactarle?', Icon: UserRound },
  { label: 'Revisión', title: 'Revise antes de enviar', Icon: ClipboardCheck },
]
const FIELDS: Record<ReservationField, { label: string; placeholder?: string; type?: string; maxLength?: number; autoComplete?: string; optional?: boolean }> = {
  origen: { label: 'Punto de recogida', placeholder: 'Hotel, aeropuerto o dirección', maxLength: 500 },
  destino: { label: 'Destino', placeholder: '¿A dónde se dirige?', maxLength: 500 },
  fecha: { label: 'Fecha del servicio', type: 'date' },
  hora: { label: 'Hora de recogida', type: 'time' },
  pasajeros: { label: 'Pasajeros', type: 'number' },
  maletas: { label: 'Maletas / bultos', type: 'number' },
  nombre: { label: 'Nombre completo', placeholder: 'Como desea que nos dirijamos a usted', autoComplete: 'name', maxLength: 100 },
  telefono: { label: 'Teléfono', placeholder: '+52 656 123 4567', type: 'tel', autoComplete: 'tel', maxLength: 20 },
  email: { label: 'Correo electrónico', placeholder: 'usted@empresa.com', type: 'email', autoComplete: 'email', maxLength: 254 },
  empresa: { label: 'Empresa / razón social', placeholder: 'Nombre de su empresa', autoComplete: 'organization', maxLength: 200, optional: true },
  vuelo: { label: 'Número de vuelo', placeholder: 'Ej. AA1234', maxLength: 30, optional: true },
  notas: { label: 'Indicaciones para su traslado', placeholder: 'Acceso al lugar, paradas o alguna necesidad que debamos considerar.', maxLength: 1000, optional: true },
}
const FIELD_ORDER: ReservationField[] = ['origen', 'destino', 'fecha', 'hora', 'pasajeros', 'maletas', 'vuelo', 'notas', 'nombre', 'telefono', 'email', 'empresa']
const INPUT = 'w-full min-w-0 min-h-12 rounded-xl border bg-white px-4 py-3 text-sm text-content placeholder:text-content-secondary focus:outline-none focus:ring-2 focus:ring-divoc-navy focus:ring-offset-2 disabled:opacity-60'

export default function Reservar({ preferredVehicle = '', onClearVehicle }: { preferredVehicle?: string; onClearVehicle?: () => void }) {
  const { t, locale } = useI18n()
  const [form, setForm] = useState<ReservationForm>(emptyReservation)
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<ReservationErrors>({})
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [serverError, setServerError] = useState('')
  const [extrasOpen, setExtrasOpen] = useState(false)
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false)
  const [honeypot, setHoneypot] = useState('')
  const [requestFolio, setRequestFolio] = useState('')
  const [sent, setSent] = useState<{ form: ReservationForm; vehicle: string } | null>(null)
  const submissionId = useRef(crypto.randomUUID())
  const sending = useRef(false)
  const requestController = useRef<AbortController | null>(null)
  const panelHeading = useRef<HTMLHeadingElement>(null)
  const successHeading = useRef<HTMLHeadingElement>(null)
  const busy = status === 'loading'
  const noteLimit = Math.max(0, 1000 - (preferredVehicle ? ('Unidad de preferencia: ' + preferredVehicle + '\n').length : 0))

  useEffect(() => {
    if (preferredVehicle) setStatus(current => current === 'success' ? 'idle' : current)
  }, [preferredVehicle])
  useEffect(() => {
    if (status === 'success') successHeading.current?.focus()
  }, [status])
  useEffect(() => () => requestController.current?.abort(), [])

  function change(name: ReservationField, value: string) {
    setForm(current => ({ ...current, [name]: value }))
    setErrors(current => { const next = { ...current }; delete next[name]; return next })
    setServerError('')
  }
  function goTo(next: number) {
    setStep(next)
    requestAnimationFrame(() => panelHeading.current?.focus())
  }
  function showErrors(nextErrors: ReservationErrors) {
    setErrors(nextErrors)
    const field = FIELD_ORDER.find(name => nextErrors[name])
    if (!field) return
    setStep(tripFields.includes(field) ? 0 : 1)
    if (field === 'vuelo' || field === 'notas') setExtrasOpen(true)
    requestAnimationFrame(() => document.getElementById('reserva-' + field)?.focus())
  }
  function navigate(next: number) {
    if (busy) return
    if (next <= step) { goTo(next); return }
    const validation = validateReservation(form, preferredVehicle, locale, submissionId.current)
    const relevant = Object.fromEntries(Object.entries(validation.errors).filter(([field]) => next === 2 || tripFields.includes(field as ReservationField)))
    if (Object.keys(relevant).length) { showErrors(relevant); return }
    setErrors({})
    goTo(next)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (sending.current) return
    if (step < 2) { navigate(step + 1); return }
    const validation = validateReservation(form, preferredVehicle, locale, submissionId.current)
    if (Object.keys(validation.errors).length) { showErrors(validation.errors); return }
    if (!validation.payload) { setServerError('Revise los datos de su solicitud.'); return }
    if (honeypot) { setRequestFolio(''); setStatus('success'); return }
    sending.current = true
    setStatus('loading')
    setServerError('')
    const snapshot = { form: { ...form }, vehicle: preferredVehicle }
    const controller = new AbortController()
    requestController.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 20000)
    try {
      const response = await fetch('/api/public/reservation-requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validation.payload), signal: controller.signal,
      })
      if (!response.ok) throw new Error(response.status === 429 ? 'Hay muchas solicitudes en este momento. Intente de nuevo en unos minutos.' : 'No pudimos enviar la solicitud. Sus datos siguen aquí; intente de nuevo.')
      const result = await response.json() as { request?: { folio?: string } }
      if (!result.request?.folio) throw new Error('No pudimos verificar la recepción. Intente de nuevo con estos mismos datos.')
      setSent(snapshot)
      setRequestFolio(result.request.folio)
      setStatus('success')
      setForm(emptyReservation())
      setStep(0)
      setErrors({})
      setExtrasOpen(false)
      setMobileSummaryOpen(false)
      onClearVehicle?.()
      submissionId.current = crypto.randomUUID()
    } catch (error) {
      setStatus('error')
      setServerError(error instanceof Error && error.name !== 'AbortError' ? error.message : 'La conexión tardó más de lo esperado. Sus datos siguen aquí; intente de nuevo.')
    } finally {
      window.clearTimeout(timeout)
      requestController.current = null
      sending.current = false
    }
  }

  function field(name: ReservationField) {
    const config = FIELDS[name]
    const error = errors[name]
    const id = 'reserva-' + name
    const className = INPUT + ' ' + (error ? 'border-status-danger' : 'border-line-control hover:border-divoc-navy')
    const counter = name === 'pasajeros' || name === 'maletas'
    const min = name === 'pasajeros' ? 1 : 0
    return (
      <div key={name} className="min-w-0">
        <label htmlFor={id} className="mb-2 flex flex-wrap items-baseline gap-2 text-sm font-medium text-divoc-navy">
          {t(config.label)}{config.optional && <span className="text-xs font-normal text-content-secondary">{t('Opcional')}</span>}
        </label>
        {name === 'origen' || name === 'destino' ? (
          <LocationAutocomplete id={id} name={name} required disabled={busy} maxLength={config.maxLength}
            value={form[name]} onChange={value => change(name, value)}
            placeholder={t(config.placeholder!)} invalid={Boolean(error)} describedBy={error ? id + '-error' : 'reservation-address-help'} className={className} />
        ) : name === 'notas' ? (
          <><textarea id={id} name={name} value={form[name]} onChange={event => change(name, event.target.value)}
            placeholder={t(config.placeholder!)} rows={3} maxLength={noteLimit} disabled={busy}
            aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined} className={className + ' resize-y'} />
            <p className="mt-1 text-right text-[11px] text-content-secondary">{form.notas.length} / {noteLimit}</p></>
        ) : counter ? (
          <div className={'flex min-h-12 items-center overflow-hidden rounded-xl border ' + (error ? 'border-status-danger' : 'border-line-control')}>
            <button type="button" disabled={busy || Number(form[name]) <= min} onClick={() => change(name, String(Math.max(min, (Number(form[name]) || min) - 1)))}
              aria-label={t(name === 'pasajeros' ? 'Quitar un pasajero' : 'Quitar una maleta')} className="flex h-12 w-12 shrink-0 items-center justify-center text-divoc-navy hover:bg-divoc-sand disabled:opacity-30"><Minus aria-hidden="true" className="h-4 w-4" /></button>
            <input id={id} name={name} type="number" inputMode="numeric" min={min} max={20} step={1} required disabled={busy}
              value={form[name]} onChange={event => change(name, event.target.value)}
              aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined}
              className="min-h-12 w-full min-w-0 border-0 bg-white text-center text-base tabular-nums text-divoc-navy [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
            <button type="button" disabled={busy || Number(form[name]) >= 20} onClick={() => change(name, String(Math.min(20, (Number(form[name]) || min) + 1)))}
              aria-label={t(name === 'pasajeros' ? 'Agregar un pasajero' : 'Agregar una maleta')} className="flex h-12 w-12 shrink-0 items-center justify-center text-divoc-navy hover:bg-divoc-sand disabled:opacity-30"><Plus aria-hidden="true" className="h-4 w-4" /></button>
          </div>
        ) : (
          <input id={id} name={name} type={config.type || 'text'} value={form[name]} onChange={event => change(name, event.target.value)}
            placeholder={config.placeholder ? t(config.placeholder) : undefined} autoComplete={config.autoComplete}
            maxLength={config.maxLength} required={!config.optional} disabled={busy} min={name === 'fecha' ? businessDateKey() : undefined}
            aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : name === 'hora' ? 'reservation-time-help' : undefined}
            className={className} />
        )}
        {error && <p id={id + '-error'} className="mt-2 flex items-start gap-1.5 text-xs text-status-danger"><AlertCircle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t(error)}</p>}
      </div>
    )
  }

  if (status === 'success') return (
    <section id="reservar" className="bg-white px-6 py-cdivoc-section">
      <div className="mx-auto grid max-w-[1100px] items-start gap-10 lg:grid-cols-[1fr_400px]">
        <div className="py-8">
          <CheckCircle2 aria-hidden="true" className="mb-6 h-12 w-12 text-content-accent" />
          <p className="mb-3 text-xs uppercase tracking-[0.18em] text-content-accent">{t('Solicitud enviada')}</p>
          <h2 ref={successHeading} tabIndex={-1} className="scroll-mt-28 text-4xl font-medium tracking-tight text-divoc-navy outline-none">{t('Gracias. Ya tenemos los detalles.')}</h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-content-secondary-on-tint">{t('Nuestro equipo revisará su solicitud y le contactará para confirmar disponibilidad y cotización.')}</p>
          {requestFolio && <p className="mt-6 rounded-xl border border-divoc-gold/40 bg-divoc-sand p-4 text-sm text-divoc-navy">{t('Folio de solicitud: {folio}', { folio: requestFolio })}</p>}
          {sent && <p className="mt-4 break-words text-sm text-content-secondary">{t('Contacto')}: {sent.form.email}</p>}
          <button type="button" onClick={() => { setRequestFolio(''); setSent(null); setStatus('idle'); requestAnimationFrame(() => panelHeading.current?.focus()) }} className="mt-8 inline-flex min-h-12 items-center gap-4 rounded-xl bg-divoc-navy px-6 py-3 text-sm font-semibold text-white">{t('Realizar otra reservación')}<ArrowRight aria-hidden="true" className="h-4 w-4" /></button>
        </div>
        {sent && <ReservationSummary form={sent.form} preferredVehicle={sent.vehicle} received />}
      </div>
    </section>
  )

  return (
    <section id="reservar" aria-labelledby="reservation-heading" className="bg-white py-cdivoc-section lg:py-cdivoc-section-lg">
      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 xl:px-16">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-5 flex items-center gap-5 text-xs font-medium uppercase tracking-[0.18em] text-content-accent"><span aria-hidden="true" className="h-px w-12 bg-current" />05 / {t('Reservaciones')}</p>
            <h2 id="reservation-heading" className="text-[clamp(2.5rem,4vw,3.75rem)] font-medium leading-tight tracking-[-0.045em] text-divoc-navy">{t('Reserve su')}{' '}<span className="text-content-accent">{t('servicio')}</span></h2>
            <p className="mt-4 max-w-[650px] text-base leading-relaxed text-content-secondary-on-tint">{t('Cuéntenos su plan de viaje. Revise los detalles y envíe su solicitud; nosotros coordinamos lo que sigue.')}</p>
          </div>
          <p className="mb-1 flex items-center gap-2 text-xs text-content-secondary-on-tint"><ShieldCheck aria-hidden="true" className="h-4 w-4 text-content-accent" />{t('Sin crear una cuenta')}</p>
        </header>

        <nav aria-label={t('Pasos de su solicitud')} className="mb-7">
          <ol className="grid grid-cols-3 gap-2 sm:gap-3">
            {STEPS.map(({ label, Icon }, index) => (
              <li key={label}><button type="button" disabled={busy} onClick={() => navigate(index)} aria-current={step === index ? 'step' : undefined}
                className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border px-2 py-3 text-xs font-medium sm:gap-3 sm:text-sm ${step === index ? 'border-divoc-navy bg-divoc-navy text-white' : 'border-line bg-divoc-sand/50 text-content-secondary-on-tint hover:border-content-accent'} disabled:opacity-60`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] ${step === index ? 'bg-divoc-gold text-divoc-navy' : 'border border-current'}`}>{index < step ? <Check className="h-3 w-3" aria-hidden="true" /> : '0' + (index + 1)}</span>
                <Icon aria-hidden="true" className="hidden h-4 w-4 sm:block" />{t(label)}
              </button></li>
            ))}
          </ol>
        </nav>

        <form onSubmit={handleSubmit} noValidate aria-busy={busy} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)] lg:gap-x-8">
          <div className="min-w-0 rounded-[24px] border border-line bg-white p-5 sm:p-8">
            <h3 ref={panelHeading} tabIndex={-1} className="scroll-mt-28 text-2xl font-medium tracking-tight text-divoc-navy outline-none">{t(STEPS[step].title)}</h3>
            <p className="mt-2 text-sm leading-relaxed text-content-secondary">{t(step === 0 ? 'Comience por la ruta, la fecha y las personas que viajan.' : step === 1 ? 'Usaremos estos datos para dar seguimiento a su solicitud.' : 'Confirme que la ruta, la fecha y sus datos de contacto sean correctos.')}</p>

            {step === 0 && <div className="mt-7 space-y-6">
              <div className="space-y-5">{field('origen')}{field('destino')}<p id="reservation-address-help" className="text-xs leading-relaxed text-content-secondary">{t('Busque un lugar o escriba la dirección completa.')}</p></div>
              <div className="border-t border-line pt-6"><div className="grid gap-5 sm:grid-cols-2">{field('fecha')}{field('hora')}</div><p id="reservation-time-help" className="mt-3 text-xs text-content-secondary">{t('Hora local de Ciudad Juárez.')}</p></div>
              <div className="grid grid-cols-2 gap-4 border-t border-line pt-6">{field('pasajeros')}{field('maletas')}</div>
              <details open={extrasOpen} onToggle={event => setExtrasOpen(event.currentTarget.open)} className="rounded-xl bg-divoc-sand/65 px-4 py-4">
                <summary className="cursor-pointer text-sm font-medium text-divoc-navy">{t('¿Vuelo o indicaciones especiales?')}<span className="ml-2 text-xs font-normal text-content-secondary">{t('Opcional')}</span></summary>
                <div className="mt-5 space-y-5">{field('vuelo')}{field('notas')}</div>
              </details>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <div className="min-w-0"><p className="text-xs text-content-secondary">{t('Unidad de preferencia')}</p><p className="mt-1 break-words text-sm font-medium text-divoc-navy">{preferredVehicle || t('Le ayudamos a elegir la unidad.')}</p></div>
                {preferredVehicle ? <button type="button" disabled={busy} onClick={onClearVehicle} className="min-h-11 text-xs font-medium text-content-accent underline underline-offset-4">{t('Quitar preferencia')}</button> : <a href="#flotilla" className="inline-flex min-h-11 items-center gap-2 text-xs font-medium text-content-accent">{t('Ver flotilla')}<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></a>}
              </div>
            </div>}

            {step === 1 && <div className="mt-7 space-y-5">
              {field('nombre')}<div className="grid gap-5 sm:grid-cols-2">{field('telefono')}{field('email')}</div>{field('empresa')}
              <p className="rounded-xl bg-divoc-sand px-4 py-3 text-xs leading-relaxed text-content-secondary-on-tint">{t('No necesita registrarse. Le contactaremos por teléfono o correo para revisar su servicio.')}</p>
            </div>}

            {step === 2 && <div className="mt-7 space-y-6">
              <div className="rounded-xl bg-divoc-sand p-5">
                <div className="mb-4 flex items-center justify-between gap-3"><h4 className="text-xs font-semibold uppercase tracking-wider text-content-accent">{t('Contacto')}</h4><button type="button" disabled={busy} onClick={() => goTo(1)} className="min-h-11 text-xs font-medium text-divoc-navy underline underline-offset-4">{t('Editar contacto')}</button></div>
                <p className="break-words text-lg font-medium text-divoc-navy">{form.nombre.trim()}</p>
                <p className="mt-2 break-words text-sm text-content-secondary-on-tint">{form.telefono.trim()}</p><p className="mt-1 break-words text-sm text-content-secondary-on-tint">{form.email.trim()}</p>
                {form.empresa.trim() && <p className="mt-3 break-words text-sm text-content-secondary-on-tint">{form.empresa.trim()}</p>}
              </div>
              {(form.vuelo.trim() || form.notas.trim()) && <div className="rounded-xl border border-line p-5"><h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-content-accent">{t('Indicaciones del viaje')}</h4>{form.vuelo.trim() && <p className="mb-3 break-words text-sm text-divoc-navy">{t('Vuelo')}: {form.vuelo.trim()}</p>}<p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-content-secondary-on-tint">{form.notas.trim()}</p><button type="button" disabled={busy} onClick={() => { setExtrasOpen(true); goTo(0) }} className="mt-3 min-h-11 text-xs font-medium text-content-accent underline underline-offset-4">{t('Editar indicaciones')}</button></div>}
              <div className="border-t border-line pt-5"><h4 className="text-sm font-semibold text-divoc-navy">{t('¿Qué pasa después?')}</h4><ol className="mt-4 space-y-3 text-sm text-content-secondary-on-tint">{['Revisamos su ruta y la disponibilidad.', 'Le contactamos con la cotización y los detalles.', 'Confirmamos el servicio con usted.'].map((item, index) => <li key={item} className="flex gap-3"><span className="text-content-accent">{index + 1}.</span>{t(item)}</li>)}</ol></div>
            </div>}
          </div>

          <div className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:row-span-2">
            {step < 2 && <button type="button" onClick={() => setMobileSummaryOpen(value => !value)} aria-expanded={mobileSummaryOpen} aria-controls="reservation-live-summary" className="mb-3 flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-divoc-gold/40 bg-divoc-sand px-5 py-3 text-left text-sm font-medium text-divoc-navy lg:hidden">{t('Resumen de su solicitud')}<ChevronDown aria-hidden="true" className={'h-4 w-4 shrink-0 ' + (mobileSummaryOpen ? 'rotate-180' : '')} /></button>}
            <div id="reservation-live-summary" className={step === 2 || mobileSummaryOpen ? '' : 'hidden lg:block'}>
              <ReservationSummary form={form} preferredVehicle={preferredVehicle} busy={busy} onEdit={step === 0 ? undefined : () => goTo(0)} />
            </div>
          </div>

          <div className="min-w-0 lg:col-start-1">
            {Object.keys(errors).length > 0 && <p role="alert" className="mb-4 text-sm text-status-danger">{t('Revise los campos marcados para continuar.')}</p>}
            {serverError && <p role="alert" className="mb-4 rounded-xl bg-status-danger-bg p-4 text-sm text-status-danger">{t(serverError)}</p>}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              {step > 0 ? <button type="button" disabled={busy} onClick={() => goTo(step - 1)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line-control px-5 py-3 text-sm font-medium text-divoc-navy disabled:opacity-50"><ArrowLeft aria-hidden="true" className="h-4 w-4" />{t('Volver')}</button> : <p className="text-center text-xs text-content-secondary sm:text-left">{t('Puede revisar todo antes de enviar.')}</p>}
              <button type="submit" disabled={busy} className="inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-divoc-gold px-6 py-3.5 text-sm font-semibold text-divoc-navy hover:bg-divoc-gold-2 disabled:cursor-wait disabled:opacity-60">
                {busy ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />{t('Enviando solicitud…')}</> : <>{t(step === 0 ? 'Continuar a contacto' : step === 1 ? 'Revisar solicitud' : 'Enviar solicitud')}<ArrowRight aria-hidden="true" className="h-4 w-4" /></>}
              </button>
            </div>
            {step === 2 && <p className="mt-4 text-xs leading-relaxed text-content-secondary">{t('Al enviar acepta nuestro aviso de privacidad. Sus datos son tratados de manera confidencial.')}</p>}
          </div>

          <div aria-hidden="true" className="sr-only"><label htmlFor="website">No llenar</label><input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={event => setHoneypot(event.target.value)} /></div>
        </form>
      </div>
    </section>
  )
}
