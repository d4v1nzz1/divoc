import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ItineraryBuilder, type SegmentWithEstimate } from '@divoc/ui'
import {
  businessDateKey,
  businessDateTimeToInstant,
  formatBusinessDateTime,
  RATE_VEHICLE_CLASS_LABELS,
} from '@divoc/shared-types'
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Loader2,
  Plus,
  Route,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import { ApiError, api } from '@/lib/api'
import type { PassengerSummary, ClientRepeatTemplate } from '@/types'

import { useAuth } from '@/contexts/AuthContext'
import { PageHeading } from '@/components/PortalUI'
import { repeatDraft } from '@/lib/repeat-draft'

interface ManifestPassengerDraft {
  key: string
  passengerId?: string
  name: string
  phone?: string
  email?: string
}

function manifestKey(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `passenger-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatSegmentDate(segment: SegmentWithEstimate): string {
  return formatBusinessDateTime(
    businessDateTimeToInstant(segment.date, segment.time),
    'es-MX',
    {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    },
  )
}

function formatReviewDay(date: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(new Date(`${date}T12:00:00.000Z`))
}

export default function SolicitarServicio() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const sourceId = params.get('repeat')
  const storageKey = `divoc_client_pending_request:${user?.id}`
  const [directoryFailed, setDirectoryFailed] = useState(false)
  const [repeatTemplate, setRepeatTemplate] =
    useState<ClientRepeatTemplate | null>(null)
  const [repeatFailed, setRepeatFailed] = useState(false)
  const [repeatLoading, setRepeatLoading] = useState(false)
  const [startDate, setStartDate] = useState('')
  const [seedSegments, setSeedSegments] = useState<SegmentWithEstimate[]>([])
  const [builderEpoch, setBuilderEpoch] = useState(0)
  const [uncertain, setUncertain] = useState(false)
  const pendingPayload = useRef<
    Parameters<typeof api.createServiceRequest>[0] | null
  >(null)
  const submitting = useRef(false)
  const [passengerForm, setPassengerForm] = useState({
    name: '',
    phone: '',
    email: '',
  })
  const [selectedPassengerId, setSelectedPassengerId] = useState('')
  const [savedPassengers, setSavedPassengers] = useState<PassengerSummary[]>([])
  const [manifest, setManifest] = useState<ManifestPassengerDraft[]>([])
  const [segments, setSegments] = useState<SegmentWithEstimate[]>([])
  const [step, setStep] = useState<'passengers' | 'itinerary' | 'review'>(
    'passengers',
  )
  // `ItineraryBuilder` owns its segments internally and exposes them only through
  // `onConfirm`, so `segments` is in sync with what the builder shows exactly while
  // this flag is true. Entering the builder invalidates it until the user confirms
  // again — that is what keeps "Revisión" from pointing at stale data (backlog UX-100).
  const [itineraryConfirmed, setItineraryConfirmed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [createdRequest, setCreatedRequest] = useState<{
    id: string
    folio: string
  } | null>(null)

  const loadDirectory = useCallback(async () => {
    setDirectoryFailed(false)
    try {
      const result = await api.getMyPassengers({ active: 'true', limit: 100 })
      setSavedPassengers(result.data)
    } catch {
      setDirectoryFailed(true)
    }
  }, [])
  useEffect(() => {
    void loadDirectory()
  }, [loadDirectory])
  useEffect(() => {
    if (!sourceId) {
      setRepeatTemplate(null)
      return
    }
    let current = true
    setRepeatLoading(true)
    setRepeatFailed(false)
    api
      .getMyRepeatTemplate(sourceId)
      .then((result) => {
        if (current) setRepeatTemplate(result.template)
      })
      .catch(() => {
        if (current) setRepeatFailed(true)
      })
      .finally(() => {
        if (current) setRepeatLoading(false)
      })
    return () => {
      current = false
    }
  }, [sourceId])
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey)
      if (raw) {
        const stored = JSON.parse(raw)
        if (!stored || typeof stored.submissionId !== 'string' || !Array.isArray(stored.passengers) || !Array.isArray(stored.reservations)) {
          sessionStorage.removeItem(storageKey)
          return
        }
        pendingPayload.current = stored
        setUncertain(true)
        setError(
          'Hay un envío pendiente de confirmación. Verifique su estado antes de continuar.',
        )
      }
    } catch {
      /* An unavailable browser store does not prevent a new request. */
    }
  }, [storageKey])
  const trackDraft = useCallback((next: SegmentWithEstimate[]) => {
    setSegments(next)
    setItineraryConfirmed(false)
  }, [])
  function prepareRepeat() {
    if (!repeatTemplate) return
    try {
      const next = repeatDraft(repeatTemplate, startDate)
      setManifest(repeatTemplate.passengers)
      setSegments(next)
      setSeedSegments(next)
      setBuilderEpoch((value) => value + 1)
      setItineraryConfirmed(false)
      setStep('passengers')
      setError('')
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Revise la fecha del nuevo servicio.',
      )
    }
  }
  function requestCreated(request: { id: string; folio: string }) {
    setCreatedRequest(request)
    setUncertain(false)
    pendingPayload.current = null
    try {
      sessionStorage.removeItem(storageKey)
    } catch {
      /* Optional browser storage. */
    }
  }
  async function recoverRequest(resend = false) {
    const payload = pendingPayload.current
    if (!payload?.submissionId || submitting.current) return
    submitting.current = true
    setLoading(true)
    setError('')
    try {
      const result = resend
        ? await api.createServiceRequest(payload)
        : await api.getMyServiceRequest(payload.submissionId, true)
      requestCreated(result.request)
    } catch {
      setUncertain(true)
      setError(
        'Aún no pudimos confirmar el envío. Puede volver a verificar o reintentar el mismo envío de forma segura.',
      )
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  const passengerOptions = useMemo(
    () =>
      manifest.map((passenger) => ({
        key: passenger.key,
        name: passenger.name,
      })),
    [manifest],
  )
  const segmentsByDay = useMemo(() => {
    const groups = new Map<string, SegmentWithEstimate[]>()
    for (const segment of segments) {
      groups.set(segment.date, [...(groups.get(segment.date) ?? []), segment])
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [segments])

  const selectedSavedPassenger = savedPassengers.find(
    (passenger) => passenger.id === selectedPassengerId,
  )
  const canAddPassenger =
    passengerForm.name.trim().length >= 2 || !!selectedSavedPassenger

  function choosePassenger(id: string) {
    setSelectedPassengerId(id)
    const passenger = savedPassengers.find((item) => item.id === id)
    if (passenger) {
      setPassengerForm({
        name: passenger.name,
        phone: passenger.phone ?? '',
        email: passenger.email ?? '',
      })
    }
    setError('')
  }

  function setPassengerField(key: keyof typeof passengerForm, value: string) {
    setPassengerForm((current) => ({ ...current, [key]: value }))
    if (selectedPassengerId) setSelectedPassengerId('')
    setError('')
  }

  function addPassenger(e?: FormEvent) {
    e?.preventDefault()
    const source = selectedSavedPassenger
    const name = (source?.name ?? passengerForm.name).trim()
    if (name.length < 2) {
      setError('Agregue al menos un pasajero antes de construir el itinerario.')
      return
    }
    const alreadyAdded = manifest.some((passenger) =>
      source?.id
        ? passenger.passengerId === source.id
        : passenger.name.toLocaleLowerCase('es-MX') ===
          name.toLocaleLowerCase('es-MX'),
    )
    if (alreadyAdded) {
      setError('Ese pasajero ya está incluido en esta solicitud.')
      return
    }
    setManifest((current) => [
      ...current,
      {
        key: manifestKey(),
        passengerId: source?.id,
        name,
        phone: (source?.phone ?? passengerForm.phone).trim() || undefined,
        email: (source?.email ?? passengerForm.email).trim() || undefined,
      },
    ])
    setPassengerForm({ name: '', phone: '', email: '' })
    setSelectedPassengerId('')
    setError('')
  }

  function removePassenger(key: string) {
    setItineraryConfirmed(false)
    setManifest((current) =>
      current.filter((passenger) => passenger.key !== key),
    )
    setSegments((current) =>
      current.map((segment) => ({
        ...segment,
        passengerKeys: segment.passengerKeys.filter(
          (passengerKey) => passengerKey !== key,
        ),
      })),
    )
  }

  function goToItinerary() {
    if (manifest.length === 0) {
      setError('Agregue al menos un pasajero para continuar.')
      return
    }
    setError('')
    setItineraryConfirmed(false)
    setStep('itinerary')
  }

  function captureSegments(nextSegments: SegmentWithEstimate[]) {
    if (nextSegments.length === 0) {
      setError('Agregue al menos un tramo al itinerario.')
      return
    }
    const valid = new Set(manifest.map(passenger => passenger.key))
    if (nextSegments.some(segment => !segment.passengerKeys.length || segment.passengerKeys.some(key => !valid.has(key)))) {
      setError('Asigne al menos un pasajero vigente a cada tramo antes de revisar la solicitud.')
      return
    }
    setSegments(nextSegments)
    setItineraryConfirmed(true)
    setError('')
    setStep('review')
  }

  async function submitRequest() {
    if (submitting.current || uncertain || !itineraryConfirmed) return
    if (manifest.length === 0 || segments.length === 0) {
      setError('Complete pasajeros e itinerario antes de enviar.')
      return
    }
    const passengerKeys = new Set(manifest.map((passenger) => passenger.key))
    if (
      segments.some(
        (segment) =>
          segment.passengerKeys.length === 0 ||
          segment.passengerKeys.some((key) => !passengerKeys.has(key)),
      )
    ) {
      setError('Revise la asignación de pasajeros por tramo.')
      return
    }

    if (
      segments.some(
        (segment) =>
          businessDateTimeToInstant(segment.date, segment.time).getTime() <=
          Date.now(),
      )
    ) {
      setError(
        'Revise los horarios: todos los traslados deben comenzar en una fecha y hora futuras.',
      )
      return
    }
    const payload: Parameters<typeof api.createServiceRequest>[0] = {
      submissionId: crypto.randomUUID(),
      passengers: manifest,
      reservations: segments.map((segment) => {
        const vehicleNote = segment.vehicleClass
          ? `Vehículo solicitado: ${RATE_VEHICLE_CLASS_LABELS[segment.vehicleClass]}`
          : ''
        const notes = [segment.notes?.trim(), vehicleNote]
          .filter(Boolean)
          .join(' · ')
        return {
          passengerKeys: segment.passengerKeys,
          pickup: segment.pickup,
          pickupLat: segment.pickupLat ?? undefined,
          pickupLng: segment.pickupLng ?? undefined,
          pickupCountryCode: segment.pickupCountryCode ?? undefined,
          pickupPlaceId: segment.pickupPlaceId ?? undefined,
          pickupVerificationToken: segment.pickupVerificationToken ?? undefined,
          dropoff: segment.dropoff,
          dropoffLat: segment.dropoffLat ?? undefined,
          dropoffLng: segment.dropoffLng ?? undefined,
          dropoffCountryCode: segment.dropoffCountryCode ?? undefined,
          dropoffPlaceId: segment.dropoffPlaceId ?? undefined,
          dropoffVerificationToken:
            segment.dropoffVerificationToken ?? undefined,
          scheduledAt: businessDateTimeToInstant(
            segment.date,
            segment.time,
          ).toISOString(),
          passengers: segment.passengerKeys.length,
          luggage: segment.luggage,
          notes: notes || undefined,
          category: segment.category || undefined,
          requestedVehicleClass: segment.vehicleClass || undefined,
          dispositionHours:
            segment.category === 'disposicion'
              ? segment.dispositionHours || null
              : null,
          waitingHours: segment.waitingHours || null,
        }
      }),
    }
    pendingPayload.current = payload
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(payload))
    } catch {
      /* Optional browser storage. */
    }
    submitting.current = true
    setLoading(true)
    setError('')
    try {
      const result = await api.createServiceRequest(payload)
      requestCreated(result.request)
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) {
        pendingPayload.current = null
        try {
          sessionStorage.removeItem(storageKey)
        } catch {
          /* Optional browser storage. */
        }
        setError(
          'No fue posible enviar la solicitud. Revise los datos de pasajeros y tramos antes de volver a enviarla.',
        )
      } else {
        setUncertain(true)
        setError(
          'No pudimos confirmar la respuesta del envío. Verifique su estado antes de continuar.',
        )
      }
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  if (createdRequest)
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeading
          title="Solicitud recibida"
          subtitle="DIVOC revisará la disponibilidad y preparará su propuesta. El envío de la solicitud todavía no confirma los traslados."
          action={false}
        />
        <div className="portal-panel p-6">
          <CheckCircle2 className="text-green-700" size={28} />
          <p className="portal-eyebrow mt-5">FOLIO DE SOLICITUD</p>
          <p className="mt-2 text-xl font-semibold">{createdRequest.folio}</p>
          <p className="mt-4 text-sm leading-relaxed text-content-secondary">
            Consulte el seguimiento para conocer la revisión, cotización y
            preparación de su servicio.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              className="portal-primary"
              to={`/solicitudes/${createdRequest.id}`}
            >
              Ver seguimiento
            </Link>
            <button
              className="portal-secondary"
              onClick={() => {
                setCreatedRequest(null)
                setSegments([])
                setSeedSegments([])
                setManifest([])
                setBuilderEpoch((value) => value + 1)
                setItineraryConfirmed(false)
                setStep('passengers')
                navigate('/solicitar', { replace: true })
              }}
            >
              Nueva solicitud
            </button>
          </div>
        </div>
      </div>
    )

  const reviewAvailable = itineraryConfirmed && segments.length > 0
  // `slate-200` is a decorative divider (1.23:1), not a control boundary; `line-control`
  // is 4.76:1. Focus moves to the navy `focus` token on `:focus-visible` (17.42:1 on
  // white) — `ring-divoc-gold/40` rendered 1.36:1 and was effectively invisible (UX-114).
  const inputCls =
    'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink placeholder-slate-500'
  const phaseCls = (id: typeof step) =>
    `flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
      step === id
        ? 'border-divoc-navy bg-divoc-navy text-white'
        : 'border-slate-200 bg-white text-slate-500 hover:border-divoc-gold'
    }`

  return (
    <div className="space-y-6">
      {uncertain && (
        <section
          className="portal-panel p-5"
          aria-label="Envío pendiente de confirmación"
        >
          <h2 className="font-semibold">Verifique su envío</h2>
          <p className="mt-2 text-sm text-content-secondary">
            Conservamos el envío original para evitar solicitudes duplicadas.
            Confirme su estado o reintente ese mismo envío.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className="portal-primary"
              disabled={loading}
              onClick={() => recoverRequest(false)}
            >
              Verificar envío
            </button>
            <button
              className="portal-secondary"
              disabled={loading}
              onClick={() => recoverRequest(true)}
            >
              Reintentar mismo envío
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </section>
      )}
      <fieldset
        disabled={loading || uncertain}
        className={`min-w-0 space-y-6 ${loading || uncertain ? 'pointer-events-none opacity-60' : ''}`}
      >
        <legend className="sr-only">Nueva solicitud de servicio</legend>
        {sourceId && (
          <section className="portal-panel p-5">
            <h2 className="font-semibold">Repetir como nueva solicitud</h2>
            <p className="mt-2 text-sm text-content-secondary">
              Conserve rutas y pasajeros. Seleccione la nueva fecha inicial y
              revise horarios, pasajeros y condiciones; la cotización y las
              asignaciones se prepararán nuevamente.
            </p>
            {repeatLoading ? (
              <p className="mt-3 text-sm">Consultando servicio anterior…</p>
            ) : repeatFailed ? (
              <p role="alert" className="mt-3 text-sm text-red-700">
                No pudimos recuperar este servicio. Puede continuar con una
                solicitud nueva.
              </p>
            ) : (
              repeatTemplate && (
                <>
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <label className="text-sm">
                      Nueva fecha inicial
                      <input
                        aria-label="Nueva fecha inicial"
                        type="date"
                        min={businessDateKey()}
                        value={startDate}
                        onChange={(event) => setStartDate(event.target.value)}
                        className="mt-2 block min-h-11 rounded-xl border border-line-control p-2"
                      />
                    </label>
                    <button
                      type="button"
                      className="portal-secondary"
                      disabled={!startDate}
                      onClick={prepareRepeat}
                    >
                      Preparar borrador
                    </button>
                  </div>
                  {repeatTemplate.segments.some(
                    (segment) =>
                      segment.originalPassengerCount >
                      segment.passengerKeys.length,
                  ) && (
                    <p className="mt-4 text-sm text-content-secondary">
                      El servicio anterior incluye pasajeros sin un nombre
                      individual registrado. Complete la lista y revise la
                      asignación antes de enviar.
                    </p>
                  )}
                </>
              )
            )}
          </section>
        )}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <PageHeading
              title="Solicitar servicio"
              subtitle="Pasajeros, itinerario y revisión. DIVOC preparará su propuesta después de recibir la solicitud."
              action={false}
            />
          </div>
          <div data-tour="request-steps" className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setStep('passengers')}
              aria-current={step === 'passengers' ? 'step' : undefined}
              className={phaseCls('passengers')}
            >
              <Users className="h-3.5 w-3.5" />
              Pasajeros
            </button>
            <button
              type="button"
              onClick={goToItinerary}
              aria-current={step === 'itinerary' ? 'step' : undefined}
              className={phaseCls('itinerary')}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Itinerario
            </button>
            <button
              type="button"
              disabled={!reviewAvailable}
              onClick={() => setStep('review')}
              aria-current={step === 'review' ? 'step' : undefined}
              title={
                reviewAvailable
                  ? undefined
                  : 'Confirme el itinerario con «Revisar solicitud» para habilitar este paso.'
              }
              className={`${phaseCls('review')} disabled:opacity-50`}
            >
              <Route className="h-3.5 w-3.5" />
              Revisión
            </button>
          </div>
        </div>

        {error && !uncertain && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        {step === 'passengers' && (
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <form
              onSubmit={addPassenger}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary mb-4">
                Agregue sus pasajeros
              </p>
              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-500">
                    Pasajero del directorio
                  </span>
                  {directoryFailed && (
                    <p role="alert" className="mb-3 text-sm text-red-700">
                      No pudimos cargar el directorio.{' '}
                      <button
                        type="button"
                        onClick={loadDirectory}
                        className="underline"
                      >
                        Reintentar
                      </button>
                    </p>
                  )}
                  <select
                    value={selectedPassengerId}
                    onChange={(event) => choosePassenger(event.target.value)}
                    className={inputCls}
                  >
                    <option value="">Capturar pasajero manualmente</option>
                    {savedPassengers.map((passenger) => (
                      <option key={passenger.id} value={passenger.id}>
                        {passenger.name}
                        {passenger.costCenter
                          ? ` · ${passenger.costCenter}`
                          : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-xs font-medium text-slate-500">
                      Nombre del pasajero *
                    </span>
                    <input
                      value={passengerForm.name}
                      onChange={(event) =>
                        setPassengerField('name', event.target.value)
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-500">
                      Teléfono
                    </span>
                    <input
                      value={passengerForm.phone}
                      onChange={(event) =>
                        setPassengerField('phone', event.target.value)
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-500">
                      Correo
                    </span>
                    <input
                      type="email"
                      value={passengerForm.email}
                      onChange={(event) =>
                        setPassengerField('email', event.target.value)
                      }
                      className={inputCls}
                    />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!canAddPassenger}
                    className="inline-flex items-center gap-2 rounded-xl bg-divoc-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-divoc-navy-2 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    Agregar pasajero
                  </button>
                </div>
              </div>
            </form>

            <aside className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary">
                Pasajeros incluidos
              </p>
              <div className="mt-4 space-y-2">
                {manifest.length === 0 ? (
                  <p className="rounded-xl bg-white px-4 py-6 text-center text-sm text-content-secondary">
                    Aún no hay pasajeros en esta solicitud.
                  </p>
                ) : (
                  manifest.map((passenger) => (
                    <div
                      key={passenger.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-divoc-navy">
                          {passenger.name}
                        </p>
                        <p className="truncate text-xs text-content-secondary">
                          {passenger.phone ||
                            passenger.email ||
                            (passenger.passengerId ? 'Directorio' : 'Manual')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removePassenger(passenger.key)}
                        aria-label={`Quitar a ${passenger.name} de la solicitud`}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-content-secondary transition hover:bg-red-50 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={goToItinerary}
                disabled={manifest.length === 0}
                className="mt-5 w-full rounded-xl bg-divoc-gold px-4 py-2.5 text-sm font-semibold text-divoc-navy transition hover:opacity-90 disabled:opacity-50"
              >
                Continuar al itinerario
              </button>
            </aside>
          </section>
        )}

        {/* Rendered unconditionally and hidden with CSS: `ItineraryBuilder` keeps its
          segments in local state and accepts no initial value, so unmounting it on a
          step change silently destroyed the whole itinerary (backlog UX-100). */}
        <section className={step === 'itinerary' ? 'space-y-4' : 'hidden'}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2 text-divoc-navy">
                <Users className="h-4 w-4" />
                <p className="text-xs font-medium text-content-secondary">
                  Pasajeros
                </p>
              </div>
              <p className="mt-1 text-lg font-bold text-divoc-ink">
                {manifest.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2 text-divoc-navy">
                <CalendarDays className="h-4 w-4" />
                <p className="text-xs font-medium text-content-secondary">
                  Flujo
                </p>
              </div>
              <p className="mt-1 text-sm font-semibold text-divoc-ink">
                Itinerario por fechas
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2 text-divoc-navy">
                <Route className="h-4 w-4" />
                <p className="text-xs font-medium text-content-secondary">
                  Modo de envío
                </p>
              </div>
              <p className="mt-1 text-sm font-semibold text-divoc-ink">
                Solicitud a validar
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary">
                  Construcción de tramos
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {manifest.length} pasajero{manifest.length === 1 ? '' : 's'}{' '}
                  disponible{manifest.length === 1 ? '' : 's'} para asignar por
                  tramo.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Su itinerario se conserva si regresa a editar los pasajeros.
                  Revise horarios de Ciudad Juárez.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('passengers')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
              >
                <UserCheck className="h-4 w-4" />
                Editar pasajeros
              </button>
            </div>
            <ItineraryBuilder
              key={builderEpoch}
              initialSegments={seedSegments}
              onDraftChange={trackDraft}
              syncPassengers
              onConfirm={captureSegments}
              onCancel={() => setStep('passengers')}
              minDate={businessDateKey()}
              busy={loading}
              errorMessage={error}
              passengers={passengerOptions}
              showEstimates={false}
              dayDensity="compact"
              showDaySubtotals={false}
              dateRangeVariant="wide"
              selectSingleDayOnFirstPick
              segmentModalVariant="opsCompact"
              timePickerVariant="compact"
              confirmLabel="Revisar solicitud"
              cancelLabel="Volver"
              segmentLabels={{
                vehicleClass: 'Preferencia de vehículo',
                category: 'Tipo de servicio',
                waitingHours: 'Tiempo de espera requerido (horas)',
                notes: 'Indicaciones del tramo',
                notesPlaceholder:
                  'Vuelo, acceso, contacto en sitio o instrucción especial...',
              }}
            />
          </div>
        </section>

        {step === 'review' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-content-secondary">
                  Revisión final
                </p>
                <h2 className="mt-1 text-lg font-bold text-divoc-navy">
                  {segments.length} tramo{segments.length === 1 ? '' : 's'}{' '}
                  listos para enviar
                </h2>
              </div>
              <button
                type="button"
                onClick={goToItinerary}
                className="inline-flex min-h-11 items-center rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-600 transition hover:bg-gray-50"
              >
                Editar itinerario
              </button>
            </div>
            <div className="space-y-4">
              {segmentsByDay.map(([day, daySegments]) => (
                <div
                  key={day}
                  className="overflow-hidden rounded-xl border border-slate-200"
                >
                  <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5">
                    <p className="text-sm font-semibold capitalize text-divoc-ink">
                      {formatReviewDay(day)}
                    </p>
                    <p className="text-xs font-medium text-content-secondary">
                      {daySegments.length} tramo
                      {daySegments.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {daySegments.map((segment) => (
                      <div
                        key={segment.localId}
                        className="grid gap-3 px-4 py-3 lg:grid-cols-[96px_minmax(0,1fr)_220px] lg:items-center"
                      >
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-content-secondary">
                            Tramo{' '}
                            {segments.findIndex(
                              (item) => item.localId === segment.localId,
                            ) + 1}
                          </p>
                          <p className="text-sm font-bold text-divoc-navy">
                            {formatSegmentDate(segment)
                              .split(',')
                              .at(-1)
                              ?.trim() ?? segment.time}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium text-divoc-ink">
                            {segment.pickup} → {segment.dropoff}
                          </p>
                          <p className="mt-1 text-xs text-content-secondary">
                            {segment.passengerKeys.length} pax ·{' '}
                            {segment.luggage} maletas
                            {segment.vehicleClass
                              ? ` · ${RATE_VEHICLE_CLASS_LABELS[segment.vehicleClass]}`
                              : ''}
                          </p>
                        </div>
                        <p className="break-words text-sm text-slate-500">
                          {segment.passengerKeys
                            .map(
                              (key) =>
                                manifest.find(
                                  (passenger) => passenger.key === key,
                                )?.name,
                            )
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm leading-relaxed text-content-secondary">
              Al enviar solicita una propuesta de servicio. DIVOC verificará
              disponibilidad y condiciones; los traslados se confirmarán en su
              seguimiento.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={goToItinerary}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-gray-200 px-5 py-2.5 text-sm text-gray-600 transition hover:bg-gray-50"
              >
                Volver a tramos
              </button>
              <button
                type="button"
                onClick={submitRequest}
                disabled={loading}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-divoc-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-divoc-navy-2 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enviando...
                  </>
                ) : (
                  'Enviar solicitud'
                )}
              </button>
            </div>
          </section>
        )}
      </fieldset>
    </div>
  )
}
