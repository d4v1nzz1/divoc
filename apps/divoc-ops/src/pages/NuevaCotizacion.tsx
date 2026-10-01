import { DirectCollectionModeSelector } from '@/components/ui/DirectCollectionModeSelector'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import TopBar from '@/components/layout/TopBar'
import { ItineraryBuilder, diagnoseSegments, useAssistanceSource, type AssistanceItem, type SegmentDraft, type SegmentWithEstimate, type TariffRateLike } from '@divoc/ui'
import {
  PAYMENT_TYPES, PAYMENT_TYPE_LABELS,
  businessDateKey, businessTimeValue, businessDateTimeToInstant, quotationDraftSchema, type QuotationDetail,
  type PaymentType,
} from '@divoc/shared-types'
import { InlineError } from '@/components/ui/ErrorState'
import { api } from '@/lib/api'
import type { PassengerSummary, ClientSummary, RateGroupSummary } from '@/types'

const CHANNELS = ['whatsapp','phone','email','in_person'] as const
// UX-086: the UI is in Spanish; never surface raw API identifiers to the operator.
const CHANNEL_LABELS: Record<string, string> = {
  web: 'Sitio web',
  whatsapp: 'WhatsApp',
  phone: 'Teléfono',
  email: 'Correo electrónico',
  in_person: 'Presencial',
}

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

export default function NuevaCotizacion() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const requestId = searchParams.get('request')
  const editId = searchParams.get('edit')
  const [quotation, setQuotation] = useState<QuotationDetail | null>(null)
  const [commandId] = useState(() => crypto.randomUUID())
  const [loadingDesign, setLoadingDesign] = useState(Boolean(editId))
  const [contractTerms, setContractTerms] = useState<{ servicePercent: 0 | 10; vatPercent: 8 | 16 }>({ servicePercent: 0, vatPercent: 16 })


  const [passengerName, setPassengerName] = useState('')
  const [passengerPhone, setPassengerPhone] = useState('')
  const [passengerEmail, setPassengerEmail] = useState('')
  const [passengerId, setPassengerId] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientName, setClientName] = useState('')
  const [channel, setChannel] = useState('phone')
  const [directCollectionMode, setDirectCollectionMode] = useState<'per_segment' | 'at_end'>('per_segment')
  const [paymentType, setPaymentType] = useState<PaymentType>('direct')
  const [internalNotes, setInternalNotes] = useState('')
  const [manifest, setManifest] = useState<ManifestPassengerDraft[]>([])
  const [sourceFolio, setSourceFolio] = useState('')
  const [sourceOrigin, setSourceOrigin] = useState('cdivoc_web')
  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerCompany, setCustomerCompany] = useState('')
  const [customerDecision, setCustomerDecision] = useState<'pending' | 'public' | 'client'>('pending')
  const [initialSegments, setInitialSegments] = useState<SegmentDraft[]>([])
  const [particularInclusions, setParticularInclusions] = useState('')
  const [particularExclusions, setParticularExclusions] = useState('')
  const [particularCharges, setParticularCharges] = useState('')
  const [particularCancellation, setParticularCancellation] = useState('')

  const [passengerSuggestions, setPassengerSuggestions] = useState<PassengerSummary[]>([])
  const [showPassengerSuggestions, setShowPassengerSuggestions] = useState(false)
  const [passengerActiveIndex, setPassengerActiveIndex] = useState(-1)
  const [clientSuggestions, setClientSuggestions] = useState<ClientSummary[]>([])
  const [showClientSuggestions, setShowClientSuggestions] = useState(false)
  const [clientActiveIndex, setClientActiveIndex] = useState(-1)
  const [rateGroups, setRateGroups] = useState<RateGroupSummary[]>([])
  const [rateGroupsLoading, setRateGroupsLoading] = useState(true)
  const [rateGroupsError, setRateGroupsError] = useState('')
  const [contractRateGroupId, setContractRateGroupId] = useState<string | null>(null)

  const [tariff, setTariff] = useState<{ rateGroupId: string | null; rateGroupName: string | null; rates: TariffRateLike[] }>({
    rateGroupId: null, rateGroupName: null, rates: [],
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Errors render next to the block that raised them, not at the bottom of the page.
  const [passengerError, setPassengerError] = useState('')
  const [passengerLookupError, setPassengerLookupError] = useState('')
  const [clientLookupError, setClientLookupError] = useState('')
  const passengerNameRef = useRef<HTMLInputElement>(null)
  const focusField = useCallback((id: string) => {
    const element = document.getElementById(id)
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    element?.focus({ preventScroll: true })
  }, [])
  const reviewTariff = useCallback(() => focusField('reservation-corp'), [focusField])
  const formTasks = useMemo(() => {
    const tasks: AssistanceItem[] = []
    const add = (id: string, detail: string, severity: AssistanceItem['severity'] = 'blocking') => tasks.push({
      id: `${id}:${tasks.length}`, title: 'Datos de la cotización', detail, severity, actionLabel: 'Completar dato', action: () => focusField(id),
    })
    if (!manifest.length) tasks.push({ id: 'manifest', title: 'Pasajeros', detail: 'Agregue al menos un pasajero al servicio.', severity: 'blocking', actionLabel: 'Agregar pasajero', action: () => passengerNameRef.current?.focus() })
    if (requestId && customerDecision === 'pending') add('client-name', 'Confirme el cliente registrado o seleccione Público general.')
    const name = customerName.trim() || (!requestId ? manifest[0]?.name : '') || ''
    const email = customerEmail.trim() || (!requestId ? manifest[0]?.email : '') || ''
    const phone = customerPhone.trim() || (!requestId ? manifest[0]?.phone : '') || ''
    const fields = quotationDraftSchema.innerType().shape
    if (!fields.customerName.safeParse(name).success) add('customer-name', 'Complete el nombre del contacto (2 a 200 caracteres).')
    if ((requestId && !email) || !fields.customerEmail.safeParse(email).success) add('customer-email', 'Ingrese un correo válido para el contacto.')
    else if (!email) add('customer-email', 'Agregue un correo antes de enviar la cotización por email.', 'info')
    if ((requestId && (phone.length < 7 || phone.length > 20)) || !fields.customerPhone.safeParse(phone).success) add('customer-phone', 'Revise el teléfono del contacto.')
    if (paymentType === 'cxc' && !clientId) add('client-name', 'Seleccione un cliente registrado para el pago a crédito, o cambie la forma de pago.')
    if (rateGroupsError) tasks.push({ id: 'tariff-load', title: 'Catálogo CORP', detail: rateGroupsError, severity: 'warning', actionLabel: 'Revisar CORP', action: reviewTariff })
    return tasks
  }, [manifest, requestId, customerDecision, customerName, customerEmail, customerPhone, paymentType, clientId, rateGroupsError, focusField, reviewTariff])
  useAssistanceSource('quotation', formTasks)

  useEffect(() => {
    let cancelled = false
    setRateGroupsLoading(true)
    api.rateGroups.list()
      .then(({ data }) => {
        if (cancelled) return
        setRateGroups(data.filter(group => group.systemKey == null))
        setRateGroupsError('')
      })
      .catch((e: Error) => {
        if (!cancelled) setRateGroupsError(`No se pudo cargar el catálogo de CORP: ${e.message}`)
      })
      .finally(() => { if (!cancelled) setRateGroupsLoading(false) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!requestId) return
    let cancelled = false
    api.reservationRequests.get(requestId).then(({ request }) => {
      if (cancelled) return
      const requestPassengers = request.requestPassengers.length > 0
        ? request.requestPassengers.map(passenger => ({
            key: passenger.key,
            passengerId: passenger.passengerId ?? undefined,
            name: passenger.name,
            phone: passenger.phone ?? undefined,
            email: passenger.email ?? undefined,
          }))
        : [{ key: manifestKey(), name: request.passengerName, phone: request.passengerPhone, email: request.passengerEmail }]
      const passengerKeyById = new Map(request.requestPassengers.map(passenger => [passenger.id, passenger.key]))
      const toLocalParts = (instant: string) => {
        const scheduled = new Date(instant)
        return {
          date: new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Ciudad_Juarez', year: 'numeric', month: '2-digit', day: '2-digit',
          }).format(scheduled),
          time: new Intl.DateTimeFormat('en-GB', {
            timeZone: 'America/Ciudad_Juarez', hour: '2-digit', minute: '2-digit', hour12: false,
          }).format(scheduled),
        }
      }
      setSourceFolio(request.folio)
      setSourceOrigin(request.origin)
      setCustomerName(request.passengerName)
      setCustomerEmail(request.passengerEmail)
      setCustomerPhone(request.passengerPhone)
      setCustomerCompany(request.company ?? '')
      setClientName(request.client?.commercialName ?? request.client?.name ?? request.company ?? request.passengerEmail)
      setChannel('web')
      setManifest(requestPassengers)
      setInternalNotes([request.flightNumber ? `Vuelo: ${request.flightNumber}` : '', request.notes ?? ''].filter(Boolean).join(' · '))
      setInitialSegments(request.segments.map(segment => {
        const local = toLocalParts(segment.scheduledAt)
        return {
          localId: `request-${segment.id}`,
          date: local.date,
          time: local.time,
          pickup: segment.pickup,
          dropoff: segment.dropoff,
          passengerKeys: segment.assignments.map(assignment => passengerKeyById.get(assignment.requestPassengerId)).filter(Boolean) as string[],
          luggage: segment.luggage,
          vehicleClass: segment.requestedVehicleClass ?? '',
          category: segment.category ?? '',
          dispositionHours: segment.dispositionHours === 8 || segment.dispositionHours === 12 ? segment.dispositionHours : '',
          waitingHours: Number(segment.waitingHours ?? 0),
          notes: segment.notes ?? '',
        }
      }))
      if (request.client) void applyClient(request.client.id, request.client.commercialName ?? request.client.name)
    }).catch((e: Error) => setError(e.message))
    return () => { cancelled = true }
  }, [requestId])

  useEffect(() => {
    if (!editId) return
    let cancelled = false
    setLoadingDesign(true)
    api.quotations.get(editId).then(async ({ quotation: saved }) => {
      if (cancelled) return
      if (saved.state === 'accepted' || saved.state === 'rejected') throw new Error('Esta cotización está cerrada.')
      const draft = saved.draft
      const design = draft.serviceDesign
      if (!design) throw new Error('Abra esta propuesta desde la bandeja de Cotizaciones.')
      setQuotation(saved)
      setManifest(design.passengers)
      setCustomerName(draft.customerName); setCustomerEmail(draft.customerEmail); setCustomerPhone(draft.customerPhone); setCustomerCompany(draft.customerCompany)
      setClientId(draft.clientId ?? ''); setClientName(draft.customerCompany)
      setChannel(draft.channel); setPaymentType(draft.paymentType)
      setDirectCollectionMode(design.directCollectionMode ?? 'per_segment')
      setInternalNotes(design.reservations[0]?.internalNotes ?? '')
      setParticularInclusions(draft.inclusions); setParticularExclusions(draft.exclusions)
      setParticularCharges(draft.additionalCharges ?? ''); setParticularCancellation(draft.cancellationPolicy ?? '')
      setContractTerms({ servicePercent: draft.servicePercent, vatPercent: draft.vatPercent })
      if (design.rateGroupId) {
        const { group } = await api.rateGroups.get(design.rateGroupId)
        if (cancelled) return
        setTariff({ rateGroupId: group.id, rateGroupName: group.name, rates: group.rates })
      }
      setInitialSegments(design.reservations.map((segment, index) => ({
        ...segment, localId: draft.segments[index]!.key,
        date: businessDateKey(segment.scheduledAt), time: businessTimeValue(segment.scheduledAt),
        vehicleClass: segment.requestedVehicleClass ?? '', category: segment.category ?? '',
        dispositionHours: segment.dispositionHours === 8 || segment.dispositionHours === 12 ? segment.dispositionHours : '',
        waitingHours: segment.waitingHours ?? 0, notes: segment.notes ?? '',
      })))
    }).catch((e: Error) => setError(e.message)).finally(() => { if (!cancelled) setLoadingDesign(false) })
    return () => { cancelled = true }
  }, [editId])

  async function selectPublicCustomer() {
    setClientId('')
    setCustomerDecision('public')
    setShowClientSuggestions(false)
    try {
      const { data } = await api.rateGroups.list()
      const standard = data.find(group => group.systemKey === 'STANDARD_PUBLIC')
      if (!standard) throw new Error('Administración aún no ha generado el tarifario estándar')
      const { group } = await api.rateGroups.get(standard.id)
      setContractRateGroupId(null)
      setTariff({ rateGroupId: group.id, rateGroupName: group.name, rates: group.rates })
      setError('')
    } catch (e) {
      setTariff({ rateGroupId: null, rateGroupName: null, rates: [] })
      setError((e as Error).message)
    }
  }

  function reportPassengerError(message: string) {
    setPassengerError(message)
    passengerNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    passengerNameRef.current?.focus({ preventScroll: true })
  }

  // Passenger autocomplete — select an existing passenger or keep typing to create a one-off
  useEffect(() => {
    if (passengerId || passengerName.trim().length < 2) {
      setPassengerSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      api.passengers.list({ search: passengerName.trim(), limit: 5 })
        .then(r => { setPassengerSuggestions(r.data); setShowPassengerSuggestions(true); setPassengerActiveIndex(-1); setPassengerLookupError('') })
        .catch((e: Error) => {
          // Without this notice a failed lookup looks exactly like "no matches",
          // and the operator ends up creating a duplicate passenger.
          setPassengerSuggestions([])
          setPassengerLookupError(`No se pudo consultar el directorio de pasajeros: ${e.message}`)
        })
    }, 300)
    return () => clearTimeout(timer)
  }, [passengerName, passengerId])

  function selectPassenger(p: PassengerSummary) {
    setPassengerId(p.id)
    setPassengerName(p.name)
    if (p.phone) setPassengerPhone(p.phone)
    if (p.email) setPassengerEmail(p.email)
    setShowPassengerSuggestions(false)
    setPassengerActiveIndex(-1)
    if (p.clientId && p.client) applyClient(p.clientId, p.client.name)
  }

  function addPassengerToManifest() {
    const name = passengerName.trim()
    if (name.length < 2) {
      reportPassengerError('Capture el nombre del pasajero antes de agregarlo al servicio.')
      return
    }
    if (manifest.some(item => passengerId ? item.passengerId === passengerId : item.name.toLocaleLowerCase('es-MX') === name.toLocaleLowerCase('es-MX'))) {
      reportPassengerError('Este pasajero ya forma parte del servicio.')
      return
    }
    setManifest(current => [...current, {
      key: manifestKey(),
      passengerId: passengerId || undefined,
      name,
      phone: passengerPhone.trim() || undefined,
      email: passengerEmail.trim() || undefined,
    }])
    setPassengerId('')
    setPassengerName('')
    setPassengerPhone('')
    setPassengerEmail('')
    setPassengerError('')
    setError('')
  }

  function handlePassengerKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showPassengerSuggestions || passengerSuggestions.length === 0) return
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setPassengerActiveIndex(i => Math.min(i + 1, passengerSuggestions.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setPassengerActiveIndex(i => Math.max(i - 1, 0))
        break
      case 'Enter': {
        const active = passengerSuggestions[passengerActiveIndex]
        if (passengerActiveIndex >= 0 && active) {
          e.preventDefault()
          selectPassenger(active)
        }
        break
      }
      case 'Escape':
        e.preventDefault()
        setShowPassengerSuggestions(false)
        setPassengerActiveIndex(-1)
        break
    }
  }

  // Client autocomplete — selecting a client loads its tariff group for the fare estimate
  useEffect(() => {
    if (clientId || clientName.trim().length < 2) {
      setClientSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      api.clients.list({ search: clientName.trim(), limit: 5 })
        .then(r => { setClientSuggestions(r.data); setShowClientSuggestions(true); setClientActiveIndex(-1); setClientLookupError('') })
        .catch((e: Error) => {
          setClientSuggestions([])
          setClientLookupError(`No se pudo consultar el catálogo de clientes: ${e.message}`)
        })
    }, 300)
    return () => clearTimeout(timer)
  }, [clientName, clientId])

  async function applyClient(id: string, name: string) {
    setClientId(id)
    setClientName(name)
    setShowClientSuggestions(false)
    setClientActiveIndex(-1)
    setCustomerDecision('client')
    try {
      const { client } = await api.clients.get(id)
      setContractTerms({ servicePercent: client.contractType === 'service_included' ? 10 : 0, vatPercent: client.vatRate === 'reduced_8' ? 8 : 16 })
      if (client.rateGroupId) {
        const { group } = await api.rateGroups.get(client.rateGroupId)
        setContractRateGroupId(group.id)
        setTariff({ rateGroupId: group.id, rateGroupName: group.name, rates: group.rates })
        return
      }
    } catch {
      // Tariff lookup is informational only — a failure just means no fare estimate.
    }
    setContractRateGroupId(null)
    setTariff({ rateGroupId: null, rateGroupName: null, rates: [] })
  }

  async function selectRateGroup(rateGroupId: string) {
    if (!rateGroupId) {
      setTariff({ rateGroupId: null, rateGroupName: null, rates: [] })
      if (requestId && !clientId) setCustomerDecision('pending')
      return
    }
    try {
      const { group } = await api.rateGroups.get(rateGroupId)
      setTariff({ rateGroupId: group.id, rateGroupName: group.name, rates: group.rates })
      if (requestId && !clientId) {
        setCustomerDecision(group.systemKey === 'STANDARD_PUBLIC' ? 'public' : 'client')
      }
      setError('')
    } catch (e) {
      setTariff({ rateGroupId: null, rateGroupName: null, rates: [] })
      setError((e as Error).message)
    }
  }

  async function selectClient(c: ClientSummary) {
    await applyClient(c.id, c.commercialName ?? c.name)
  }

  function handleClientKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showClientSuggestions || clientSuggestions.length === 0) return
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setClientActiveIndex(i => Math.min(i + 1, clientSuggestions.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setClientActiveIndex(i => Math.max(i - 1, 0))
        break
      case 'Enter': {
        const active = clientSuggestions[clientActiveIndex]
        if (clientActiveIndex >= 0 && active) {
          e.preventDefault()
          selectClient(active)
        }
        break
      }
      case 'Escape':
        e.preventDefault()
        setShowClientSuggestions(false)
        setClientActiveIndex(-1)
        break
    }
  }

  async function handleConfirm(segments: SegmentWithEstimate[]) {
    const missingField = formTasks.find(item => item.severity === 'blocking')
    if (missingField) { setError(missingField.detail); missingField.action(); return }
    const missing = diagnoseSegments(segments, manifest.map(passenger => passenger.key), tariff)
    if (missing.length) {
      setError('')
      document.getElementById('itinerary-pending')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      document.querySelector<HTMLButtonElement>('#itinerary-pending button')?.focus({ preventScroll: true })
      return
    }
    if (requestId && customerDecision === 'pending') {
      setError('Confirme expresamente un cliente registrado o seleccione Público general.')
      return
    }
    if (manifest.length === 0) {
      reportPassengerError('Agregue al menos un pasajero al servicio.')
      return
    }
    if (!tariff.rateGroupId && segments.some(segment => segment.category !== 'foraneo')) {
      setError('Seleccione el CORP que regirá este servicio antes de crear el itinerario.')
      return
    }
    const manifestKeys = new Set(manifest.map(passenger => passenger.key))
    if (segments.some(segment => segment.passengerKeys.length === 0
      || segment.passengerKeys.some(key => !manifestKeys.has(key)))) {
      setError('Todos los tramos deben tener al menos un pasajero vigente asignado.')
      return
    }
    setBusy(true); setError(''); setPassengerError('')
    try {
      const reservations = segments.map(seg => {
        const primary = manifest.find(passenger => passenger.key === seg.passengerKeys[0])!
        const notesParts = [internalNotes.trim()].filter(Boolean)
        return {
          passengerId: primary.passengerId,
          passengerName: primary.name,
          passengerPhone: primary.phone,
          passengerEmail: primary.email,
          pickup: seg.pickup,
          pickupLat: seg.pickupLat ?? undefined,
          pickupLng: seg.pickupLng ?? undefined,
          pickupCountryCode: seg.pickupCountryCode ?? undefined,
          pickupPlaceId: seg.pickupPlaceId ?? undefined,
          pickupVerificationToken: seg.pickupVerificationToken ?? undefined,
          dropoff: seg.dropoff,
          dropoffLat: seg.dropoffLat ?? undefined,
          dropoffLng: seg.dropoffLng ?? undefined,
          dropoffCountryCode: seg.dropoffCountryCode ?? undefined,
          dropoffPlaceId: seg.dropoffPlaceId ?? undefined,
          dropoffVerificationToken: seg.dropoffVerificationToken ?? undefined,
          scheduledAt: businessDateTimeToInstant(seg.date, seg.time).toISOString(),
          passengers: seg.passengerKeys.length,
          passengerKeys: seg.passengerKeys,
          luggage: seg.luggage,
          notes: seg.notes || undefined,
          internalNotes: notesParts.length > 0 ? notesParts.join(' · ') : undefined,
          channel,
          clientId: clientId || undefined,
          category: seg.category || undefined,
          requestedVehicleClass: seg.vehicleClass || undefined,
          dispositionHours: seg.dispositionHours || undefined,
          waitingHours: seg.waitingHours || undefined,
          paymentType,
          budgetAmount: seg.estimatedAmount ?? undefined,
        }
      })
      if (requestId) {
        const { itinerary } = await api.reservationRequests.design(requestId, {
          clientId: clientId || null,
          rateGroupId: tariff.rateGroupId,
          customerName,
          customerEmail,
          customerPhone,
          customerCompany: customerCompany.trim() || null,
          passengers: manifest,
          reservations,
          directCollectionMode: paymentType === 'direct' ? directCollectionMode : 'per_segment',
          quoteTermsAddendum: {
            inclusions: particularInclusions.split('\n').map(value => value.trim()).filter(Boolean),
            exclusions: particularExclusions.split('\n').map(value => value.trim()).filter(Boolean),
            ...(particularCharges.trim() ? { additionalCharges: particularCharges.trim() } : {}),
            ...(particularCancellation.trim() ? { cancellationPolicy: particularCancellation.trim() } : {}),
          },
        })
        navigate(`/cotizaciones?open=${itinerary.id}`)
      } else {
        const draft = quotationDraftSchema.parse({
          ...(quotation?.draft ?? {}),
          clientId: clientId || null,
          customerName: customerName.trim() || manifest[0]!.name,
          customerEmail: customerEmail.trim() || manifest[0]!.email || '',
          customerPhone: customerPhone.trim() || manifest[0]!.phone || '',
          customerCompany: customerCompany.trim() || clientName.trim(),
          channel, paymentType, paymentMethod: quotation?.draft.paymentMethod ?? 'transfer',
          validUntil: quotation?.draft.validUntil ?? new Date(Date.now() + 7 * 86400000).toISOString(),
          segments: reservations.map((row, index) => ({
            key: segments[index]!.localId,
            pickup: row.pickup, dropoff: row.dropoff, scheduledAt: row.scheduledAt, passengers: row.passengers,
            vehicleClass: row.requestedVehicleClass || 'sedan',
            amount: row.category === 'foraneo' ? quotation?.draft.segments.find(segment => segment.key === segments[index]!.localId)?.amount ?? 0 : row.budgetAmount ?? 0,
          })),
          serviceDesign: {
            passengers: manifest, reservations,
            directCollectionMode: paymentType === 'direct' ? directCollectionMode : 'per_segment',
            ...(tariff.rateGroupId ? { rateGroupId: tariff.rateGroupId } : {}),
            customerCompany: customerCompany.trim() || clientName.trim() || null,
          },
          ...contractTerms,
          tolls: quotation?.draft.tolls ?? 0, floorFee: quotation?.draft.floorFee ?? 0,
          pets: quotation?.draft.pets ?? 0, additionalPurchases: quotation?.draft.additionalPurchases ?? 0,
          discount: quotation?.draft.discount ?? { type: 'none', value: 0, reason: '' },
          inclusions: particularInclusions, exclusions: particularExclusions, paymentConditions: quotation?.draft.paymentConditions ?? '',
          additionalCharges: particularCharges, cancellationPolicy: particularCancellation,
        })
        const { quotation: saved } = await api.quotations.save({ id: quotation?.id ?? commandId, revision: quotation?.revision ?? 0, draft })
        navigate(`/cotizaciones?open=${saved.id}`)

      }
    } catch (e) {
      setError(e instanceof Error && 'issues' in e ? 'Revise los datos del cliente, pasajeros y tramos antes de guardar.' : (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const inputClass = 'w-full text-sm border border-line-control rounded-xl px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 text-divoc-ink placeholder-content-secondary'
  const labelClass = 'block text-xs font-medium text-slate-500 mb-1'
  const today = businessDateKey()

  return (
    <>
      <TopBar title={editId ? "Editar cotización" : "Nueva cotización"} subtitle="Diseñar servicio, pasajeros y tramos" />
      <div className="p-8">
        <div className="space-y-6">
          {requestId && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Diseño desde solicitud {sourceFolio || '…'}</p>
              <p className="mt-1 text-sm text-amber-900">Revise los datos originales, confirme el tipo de cliente y complete los datos tarifarios de cada tramo.</p>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">Pasajero y cliente</p>
            {passengerError && (
              <div role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                {passengerError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="col-span-2 relative">
                <label className={labelClass} htmlFor="passenger-name">Nombre del pasajero *</label>
                <input
                  id="passenger-name"
                  ref={passengerNameRef}
                  className={inputClass}
                  value={passengerName}
                  onChange={e => { setPassengerName(e.target.value); if (passengerId) setPassengerId('') }}
                  onFocus={() => passengerSuggestions.length > 0 && setShowPassengerSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowPassengerSuggestions(false), 150)}
                  onKeyDown={handlePassengerKeyDown}
                  role="combobox"
                  aria-expanded={showPassengerSuggestions}
                  aria-autocomplete="list"
                  placeholder="Nombre completo — escribe para buscar pasajeros existentes"
                />
                {passengerLookupError && <InlineError className="mt-1" message={passengerLookupError} />}
                {passengerId && (
                  <span className="absolute right-3 top-8 text-[11px] font-medium text-emerald-600">Pasajero vinculado</span>
                )}
                {showPassengerSuggestions && passengerSuggestions.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lux overflow-hidden">
                    {passengerSuggestions.map((p, idx) => (
                      <button key={p.id} type="button" onClick={() => selectPassenger(p)}
                        className={`w-full text-left px-3 py-2 text-sm transition flex items-center justify-between gap-2 ${
                          idx === passengerActiveIndex ? 'bg-divoc-gold/10' : 'hover:bg-slate-50'
                        }`}>
                        <span className="text-divoc-ink">{p.name}</span>
                        <span className="text-xs text-content-secondary">{p.phone ?? p.email ?? ''}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="passenger-phone">Teléfono</label>
                <input id="passenger-phone" className={inputClass} value={passengerPhone} onChange={e => setPassengerPhone(e.target.value)} placeholder="(656) 000 0000" />
              </div>
              <div>
                <label className={labelClass} htmlFor="passenger-email">Correo</label>
                <input id="passenger-email" type="email" className={inputClass} value={passengerEmail} onChange={e => setPassengerEmail(e.target.value)} placeholder="correo@empresa.com" />
              </div>
              <div className="col-span-2 flex justify-end">
                <button type="button" onClick={addPassengerToManifest}
                  className="rounded-xl bg-divoc-navy px-4 py-2 text-sm font-semibold text-white">
                  Agregar pasajero al servicio
                </button>
              </div>
              <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Padrón del servicio · {manifest.length} pasajero{manifest.length === 1 ? '' : 's'}
                </p>
                {manifest.length === 0 ? (
                  <p className="text-sm text-slate-500">Agregue los pasajeros antes de construir los tramos.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {manifest.map(passenger => (
                      <span key={passenger.key} className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm text-divoc-ink shadow-sm">
                        {passenger.name}
                        <button type="button" aria-label={`Quitar a ${passenger.name}`}
                          onClick={() => setManifest(current => current.filter(item => item.key !== passenger.key))}
                          className="text-content-secondary hover:text-red-500">×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="col-span-2 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="relative">
                <label className={labelClass} htmlFor="client-name">Empresa / cliente</label>
                <input
                  id="client-name"
                  className={inputClass}
                  value={clientName}
                  onChange={e => {
                    setClientName(e.target.value)
                    if (clientId) {
                      setClientId('')
                      setContractRateGroupId(null)
                      setCustomerDecision('pending')
                      setTariff({ rateGroupId: null, rateGroupName: null, rates: [] })
                    }
                  }}
                  onFocus={() => clientSuggestions.length > 0 && setShowClientSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowClientSuggestions(false), 150)}
                  onKeyDown={handleClientKeyDown}
                  role="combobox"
                  aria-expanded={showClientSuggestions}
                  aria-autocomplete="list"
                  placeholder="Escribe para buscar clientes corporativos"
                />
                {clientLookupError && <InlineError className="mt-1" message={clientLookupError} />}
                {showClientSuggestions && clientSuggestions.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lux overflow-hidden">
                    {clientSuggestions.map((c, idx) => (
                      <button key={c.id} type="button" onClick={() => selectClient(c)}
                        className={`w-full text-left px-3 py-2 text-sm transition flex items-center justify-between gap-2 ${
                          idx === clientActiveIndex ? 'bg-divoc-gold/10' : 'hover:bg-slate-50'
                        }`}>
                        <span className="text-divoc-ink">{c.commercialName ?? c.name}</span>
                        <span className="text-xs text-content-secondary">{c.rfc}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className={labelClass} htmlFor="reservation-corp">CORP (opcional para Foráneo)</label>
                <select
                  id="reservation-corp"
                  className={inputClass}
                  value={tariff.rateGroupId ?? ''}
                  onChange={e => { void selectRateGroup(e.target.value) }}
                  disabled={rateGroupsLoading}
                >
                  <option value="">{rateGroupsLoading ? 'Cargando CORP…' : 'Selecciona un CORP'}</option>
                  {tariff.rateGroupId && !rateGroups.some(group => group.id === tariff.rateGroupId) && (
                    <option value={tariff.rateGroupId}>{tariff.rateGroupName ?? 'Tarifario vigente'}</option>
                  )}
                  {rateGroups.map(group => (
                    <option key={group.id} value={group.id}>{group.name}</option>
                  ))}
                </select>
                {tariff.rateGroupId && (
                  <p className={`mt-1 text-[11px] font-medium ${tariff.rateGroupId === contractRateGroupId ? 'text-emerald-600' : 'text-amber-700'}`}>
                    {tariff.rateGroupId === contractRateGroupId ? 'Vinculado al contrato del cliente' : 'Asignación definida para este servicio'}
                  </p>
                )}
                {rateGroupsError && <InlineError className="mt-1" message={rateGroupsError} />}
              </div>
              <div>
                <label className={labelClass} htmlFor="reservation-channel">{requestId ? 'Origen digital' : 'Canal de captura'}</label>
                {requestId ? (
                  <div id="reservation-channel" className={`${inputClass} bg-slate-50 font-semibold`}>
                    {sourceOrigin === 'client_portal' ? 'DIVOC-CLIENT' : 'CDIVOC.COM'}
                  </div>
                ) : (
                  <select id="reservation-channel" className={inputClass} value={channel} onChange={e => setChannel(e.target.value)}>
                    {CHANNELS.map(c => <option key={c} value={c}>{CHANNEL_LABELS[c] ?? c}</option>)}
                  </select>
                )}
              </div>
              </div>
              {requestId && (
                <div className="col-span-2 flex items-end md:col-span-1">
                  <button type="button" onClick={selectPublicCustomer}
                    className={`w-full rounded-xl border px-4 py-2 text-sm font-semibold ${customerDecision === 'public' ? 'border-divoc-navy bg-divoc-navy text-white' : 'border-slate-300 text-divoc-ink'}`}>
                    Público general
                  </button>
                </div>
              )}
              {(
                <>
                  <div>
                    <label className={labelClass} htmlFor="customer-name">Contacto de la cotización *</label>
                    <input id="customer-name" className={inputClass} value={customerName} onChange={e => setCustomerName(e.target.value)} />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="customer-company">Empresa</label>
                    <input id="customer-company" className={inputClass} value={customerCompany} onChange={e => setCustomerCompany(e.target.value)} />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="customer-email">Correo de cotización *</label>
                    <input id="customer-email" type="email" className={inputClass} value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="customer-phone">Teléfono *</label>
                    <input id="customer-phone" className={inputClass} value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} />
                  </div>
                </>
              )}
              <div className="col-span-2">
                <p className={labelClass} id="payment-type-label">Forma de pago</p>
                <div role="group" aria-labelledby="payment-type-label" className="flex flex-wrap gap-2">
                  {PAYMENT_TYPES.map(pt => (
                    <button key={pt} type="button" onClick={() => setPaymentType(pt)}
                      aria-pressed={paymentType === pt}
                      className={`px-3 py-1.5 rounded-lg text-sm border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1 ${
                        paymentType === pt ? 'bg-divoc-navy text-white border-divoc-navy' : 'border-slate-200 text-divoc-ink hover:border-divoc-gold'
                      }`}>
                      {PAYMENT_TYPE_LABELS[pt]}
                    </button>
                  ))}
                </div>
                {paymentType === 'direct' && <DirectCollectionModeSelector value={directCollectionMode} onChange={setDirectCollectionMode} />}
              </div>
              <div className="col-span-2">
                <label className={labelClass} htmlFor="internal-notes">Notas internas (aplican a todos los tramos, no visibles al cliente)</label>
                <textarea id="internal-notes" rows={2} className={`${inputClass} resize-none`} value={internalNotes} onChange={e => setInternalNotes(e.target.value)} placeholder="Observaciones internas…" />
              </div>
            </div>
          </div>

          {(
            <div className="rounded-2xl border border-slate-200 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Condiciones particulares</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="particular-inclusions">Inclusiones adicionales (una por línea)</label>
                  <textarea id="particular-inclusions" rows={3} className={`${inputClass} resize-y`} value={particularInclusions} onChange={e => setParticularInclusions(e.target.value)} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="particular-exclusions">Exclusiones adicionales (una por línea)</label>
                  <textarea id="particular-exclusions" rows={3} className={`${inputClass} resize-y`} value={particularExclusions} onChange={e => setParticularExclusions(e.target.value)} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="particular-charges">Cargos adicionales</label>
                  <textarea id="particular-charges" rows={3} className={`${inputClass} resize-y`} value={particularCharges} onChange={e => setParticularCharges(e.target.value)} />
                </div>
                <div>
                  <label className={labelClass} htmlFor="particular-cancellation">Condición de cancelación particular</label>
                  <textarea id="particular-cancellation" rows={3} className={`${inputClass} resize-y`} value={particularCancellation} onChange={e => setParticularCancellation(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          <ItineraryBuilder
            assistance
            onReviewTariff={reviewTariff}
            onConfirm={handleConfirm}
            onCancel={() => navigate('/cotizaciones')}
            tariff={tariff}
            minDate={today}
            busy={busy || loadingDesign}
            errorMessage={error}
            passengers={manifest.map(passenger => ({ key: passenger.key, name: passenger.name }))}
            initialSegments={initialSegments}
            confirmLabel="Guardar diseño y cotizar"
          />
        </div>
      </div>
    </>
  )
}
