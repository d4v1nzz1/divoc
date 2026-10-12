import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, X, Compass } from 'lucide-react'
import { api, ApiError } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import type { ClientTutorialProgress } from '@/types'

interface TutorialContextValue {
  progress: ClientTutorialProgress | null
  error: string
  saving: boolean
  start: (resume?: boolean) => void
  refresh: () => void
}
const TutorialContext = createContext<TutorialContextValue | null>(null)
export function useTutorial() {
  const value = useContext(TutorialContext)
  if (!value) throw new Error('Tutorial context unavailable')
  return value
}

const steps = [
  {
    title: 'Su próximo traslado',
    text: 'En Inicio encontrará los traslados activos. “Ver detalles” abre el servicio y resalta el traslado seleccionado: pasajero, fecha, ruta y estado.',
    route: '/',
    target: '[data-tour="home-details"]',
    example:
      'Si aún no tiene traslados activos, Inicio le ofrecerá solicitar su primer servicio.',
  },
  {
    title: 'Encuentre sus servicios',
    text: 'Busque por pasajero, ruta o folio. Use Activos para los servicios en preparación o ejecución e Historial para consultar los anteriores. Las solicitudes tienen su propio seguimiento.',
    route: '/servicios',
    target: '[data-tour="service-search"]',
    example: 'Puede buscar un folio como ITN o el nombre de un pasajero.',
  },
  {
    title: 'Prepare una solicitud',
    text: 'Seleccione pasajeros del directorio o agregue sus datos. Después prepare fechas y tramos, asigne pasajeros y revise el itinerario. Enviar una solicitud permite a DIVOC revisar disponibilidad; todavía no confirma los traslados.',
    route: '/solicitar',
    target: '[data-tour="request-steps"]',
    example:
      'El recorrido explica este proceso. Para crear una solicitud, finalice el tutorial y utilice “Solicitar servicio”.',
  },
  {
    title: 'Seguimiento y cotización',
    text: 'Su solicitud tiene un folio y un siguiente paso. En el detalle del servicio puede consultar el itinerario, conductor, unidad e importes. Revise vigencia y condiciones antes de aceptar la cotización; consulte la confirmación de cada traslado.',
    route: '/servicios',
    target: '[data-tour="service-views"]',
    example:
      'Solicitud recibida → revisión de DIVOC → cotización → aceptación → preparación de los traslados.',
  },
  {
    title: 'Consulte sus documentos',
    text: 'Estado de cuenta reúne importes, anticipos y documentos. Verifique la moneda de cada importe y abra el documento para conocer los servicios relacionados y los movimientos registrados.',
    route: '/cuenta',
    target: '[data-tour="account-heading"]',
    example:
      'Los importes en MXN y USD se consultan por separado. Una nota emitida no acredita por sí sola un pago.',
  },
  {
    title: 'Su empresa y este tutorial',
    text: 'En Mi empresa puede consultar sus datos corporativos y condiciones comerciales. Aquí encontrará “Realizar tutorial de navegación” para repetir el recorrido, o continuar un tutorial que haya quedado pendiente.',
    route: '/empresa',
    target: '[data-tour="tutorial-launcher"]',
    example:
      'Al terminar podrá seguir utilizando el portal. El tutorial permanece disponible desde Mi empresa.',
  },
]

export function TutorialProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [progress, setProgress] = useState<ClientTutorialProgress | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [detailRoute, setDetailRoute] = useState<string | null>(null)
  const [highlight, setHighlight] = useState<{
    x: number
    y: number
    w: number
    h: number
  } | null>(null)
  const background = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const returnRoute = useRef('/')
  const generation = useRef(0)
  const claiming = useRef(false)
  const autoFailed = useRef(false)
  const command = useRef(false)
  const openRef = useRef(false)
  const initialAuto = useRef(false)
  const progressRef = useRef(progress)
  progressRef.current = progress
  function hasPendingSend() {
    try {
      return !!sessionStorage.getItem(
        `divoc_client_pending_request:${user?.id}`,
      )
    } catch {
      return true
    }
  }
  const refresh = useCallback(async () => {
    const current = generation.current
    try {
      const result = await api.getClientTutorial()
      if (current === generation.current) {
        setProgress(result.progress)
        progressRef.current = result.progress
        setError('')
        return result.progress
      }
    } catch {
      if (current === generation.current)
        setError(
          'No pudimos consultar el avance del tutorial. Intente nuevamente.',
        )
    }
    return null
  }, [])
  useEffect(() => {
    generation.current++
    setProgress(null)
    progressRef.current = null
    autoFailed.current = false
    setOpen(false)
    openRef.current = false
    setError('')
    if (user) void refresh()
    return () => {
      generation.current++
      openRef.current = false
    }
  }, [user?.id, refresh])
  function reveal(auto: boolean, stage = 0) {
    initialAuto.current = auto
    returnFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    returnRoute.current = location.pathname + location.search
    setStep(stage)
    setError('')
    setOpen(true)
    openRef.current = true
    setDetailRoute(null)
    const current = generation.current
    void api
      .getMyItineraries(1, 1)
      .then((result) => {
        if (openRef.current && current === generation.current)
          setDetailRoute(
            result.itineraries[0]
              ? `/servicios/${result.itineraries[0].id}`
              : null,
          )
      })
      .catch(() => {
        if (current === generation.current) setDetailRoute(null)
      })
  }
  useEffect(() => {
    if (
      !user ||
      progress?.status !== 'pending' ||
      open ||
      !['/', '/empresa'].includes(location.pathname)
    )
      return
    let cancelled = false
    const current = generation.current
    const check = async () => {
      if (
        cancelled ||
        claiming.current ||
        autoFailed.current ||
        hasPendingSend() ||
        document.querySelector('[aria-busy="true"]')
      )
        return
      claiming.current = true
      try {
        const result = await api.claimClientTutorial()
        if (cancelled || current !== generation.current) return
        setProgress(result.progress)
        if (result.claimed && result.progress.status === 'presented')
          reveal(true)
      } catch {
        if (!cancelled) {
          autoFailed.current = true
          setError(
            'No pudimos preparar el tutorial. Puede abrirlo desde Mi empresa.',
          )
        }
      } finally {
        claiming.current = false
      }
    }
    const timer = window.setInterval(() => {
      void check()
    }, 250)
    void check()
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [user?.id, progress?.status, location.pathname, open])
  async function persist(
    action: 'start' | 'resume' | 'advance' | 'complete' | 'skip',
    next: number,
  ) {
    const current = progressRef.current
    if (!current || command.current) return false
    command.current = true
    setSaving(true)
    setError('')
    const epoch = generation.current
    try {
      const result = await api.updateClientTutorial({
        action,
        step: next,
        revision: current.revision,
      })
      if (epoch !== generation.current) return false
      setProgress(result.progress)
      progressRef.current = result.progress
      return true
    } catch (failure) {
      if (epoch !== generation.current) return false
      if (failure instanceof ApiError && failure.status === 409) {
        const latest = await refresh()
        if (openRef.current && latest)
          setStep(latest.status === 'in_progress' ? latest.step : 0)
        setError(
          'El avance cambió en otra sesión. Intente nuevamente para continuar con el estado actualizado.',
        )
      } else
        setError(
          'No pudimos guardar su avance. Intente nuevamente; puede salir del tutorial en cualquier momento.',
        )
      return false
    } finally {
      command.current = false
      setSaving(false)
    }
  }
  async function start(resume = false) {
    if (openRef.current || command.current) return
    let current = progressRef.current
    if (!current) {
      await refresh()
      current = progressRef.current
    }
    if (!current) return
    if (current.status === 'pending') {
      try {
        const result = await api.claimClientTutorial()
        current = result.progress
        setProgress(current)
        progressRef.current = current
      } catch {
        setError('No pudimos preparar el tutorial. Intente nuevamente.')
        return
      }
    }
    if (resume && current.step > 0 && current.status !== 'completed') {
      if (await persist('resume', current.step)) reveal(false, current.step)
    } else reveal(false)
  }
  function close() {
    openRef.current = false
    setOpen(false)
    setHighlight(null)
    navigate(returnRoute.current, { replace: true })
    window.setTimeout(() => {
      if (
        returnFocus.current?.isConnected &&
        returnFocus.current.matches(
          'button, a, input, select, textarea, [tabindex]',
        )
      )
        returnFocus.current.focus()
      else
        document
          .querySelector<HTMLElement>(
            '[data-tour="tutorial-launcher"] button, #portal-main',
          )
          ?.focus()
    }, 100)
  }
  async function dismiss() {
    if (step === 0 && initialAuto.current && !command.current)
      void persist('skip', 0)
    close()
  }
  async function move(next: number) {
    if (next === 0) {
      setStep(0)
      return
    }
    if (await persist(step === 0 ? 'start' : 'advance', next)) {
      if (openRef.current) setStep(next)
    }
  }
  async function finish() {
    if (await persist('complete', 6)) close()
  }
  useEffect(() => {
    if (!open || step === 0) {
      setHighlight(null)
      return
    }
    const item = steps[step - 1]!
    const path =
      step === 4 && detailRoute
        ? detailRoute
        : step === 3 && hasPendingSend()
          ? '/servicios'
          : item.route
    if (location.pathname + location.search !== path)
      navigate(path, { replace: true })
    let scrolled = false
    function measure() {
      const target =
        document.querySelector<HTMLElement>(item.target) ??
        document.querySelector<HTMLElement>('[data-tour="page-heading"]')
      if (!target || document.querySelector('[aria-busy="true"]')) {
        setHighlight(null)
        return
      }
      if (!scrolled) {
        target.scrollIntoView({ block: 'start', behavior: 'auto' })
        scrolled = true
      }
      const rect = target.getBoundingClientRect()
      setHighlight({
        x: Math.max(8, rect.left - 5),
        y: Math.max(8, rect.top - 5),
        w: Math.min(rect.width + 10, innerWidth - 16),
        h: Math.min(rect.height + 10, innerHeight - 16),
      })
    }
    const timer = window.setInterval(measure, 250)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    measure()
    return () => {
      clearInterval(timer)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open, step, detailRoute, location.pathname, location.search])
  useEffect(() => {
    if (background.current) background.current.inert = open
    if (!open) return
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.querySelector<HTMLElement>('[data-dialog-title]')?.focus()
    function keyboard(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        void dismiss()
      }
      if (event.key !== 'Tab') return
      const nodes = Array.from(
        dialog.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href]',
        ) ?? [],
      )
      const first = nodes[0],
        last = nodes.at(-1)
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !nodes.includes(document.activeElement as HTMLElement))
      ) {
        event.preventDefault()
        last?.focus()
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !nodes.includes(document.activeElement as HTMLElement))
      ) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', keyboard)
    return () => {
      document.body.style.overflow = old
      document.removeEventListener('keydown', keyboard)
      if (background.current) background.current.inert = false
    }
  }, [open, step])
  const item = step > 0 ? steps[step - 1]! : null
  return (
    <TutorialContext.Provider
      value={{ progress, error, saving, start, refresh }}
    >
      <div ref={background}>{children}</div>
      {open && (
        <div className="fixed inset-0 z-[80]">
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <path
              fill="rgba(11,27,43,0.68)"
              fillRule="evenodd"
              d={`M0,0 H${innerWidth} V${innerHeight} H0 Z ${highlight ? `M${highlight.x},${highlight.y} h${highlight.w} v${highlight.h} h-${highlight.w} Z` : ''}`}
            />
          </svg>
          {highlight && (
            <div
              data-tour-highlight
              aria-hidden="true"
              className="pointer-events-none fixed rounded-xl border-2 border-divoc-gold"
              style={{
                left: highlight.x,
                top: highlight.y,
                width: highlight.w,
                height: highlight.h,
              }}
            />
          )}
          <div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="portal-tutorial-title"
            className={`fixed max-h-[70dvh] overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-xl sm:p-6 ${step === 0 ? 'left-1/2 top-1/2 w-[calc(100%-32px)] max-w-lg -translate-x-1/2 -translate-y-1/2' : 'bottom-4 left-4 right-4 sm:left-auto sm:right-8 sm:w-[420px]'}`}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="portal-eyebrow flex items-center gap-2">
                <Compass size={16} />
                GUÍA DEL PORTAL DIVOC
              </p>
              <button
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
                aria-label="Salir del tutorial"
                onClick={dismiss}
              >
                <X size={18} />
              </button>
            </div>
            <h2
              id="portal-tutorial-title"
              data-dialog-title
              tabIndex={-1}
              className="text-xl font-semibold tracking-tight"
            >
              {item?.title ?? 'Bienvenido a su portal DIVOC'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-content-secondary">
              {item?.text ??
                'Conozca cómo solicitar, seguir y consultar sus servicios con un recorrido breve. Puede salir cuando lo necesite y volver a realizarlo desde Mi empresa.'}
            </p>
            {item && (
              <div className="mt-4 rounded-xl border border-line bg-surface-raised p-3 text-xs leading-relaxed text-content-secondary">
                <p className="mb-1 font-semibold text-content">
                  {step === 4 && !detailRoute
                    ? 'Ejemplo del proceso'
                    : 'Para tener en cuenta'}
                </p>
                {item.example}
              </div>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {step === 0 ? (
                <>
                  <button className="portal-secondary" onClick={dismiss}>
                    Ahora no
                  </button>
                  <button
                    className="portal-primary"
                    disabled={saving}
                    onClick={() => move(1)}
                  >
                    Iniciar recorrido
                    <ArrowRight size={16} />
                  </button>
                </>
              ) : (
                <>
                  <p
                    className="w-full text-xs text-content-secondary"
                    aria-live="polite"
                  >
                    Paso {step} de 6{saving ? ' · Guardando…' : ''}
                  </p>
                  <button
                    className="portal-secondary"
                    disabled={saving}
                    onClick={() => move(step - 1)}
                  >
                    <ArrowLeft size={15} />
                    Anterior
                  </button>
                  <button
                    className="portal-primary"
                    disabled={saving}
                    onClick={() => (step === 6 ? finish() : move(step + 1))}
                  >
                    {step === 6 ? 'Terminar tutorial' : 'Siguiente'}
                    <ArrowRight size={15} />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </TutorialContext.Provider>
  )
}

export function TutorialLauncher() {
  const { progress, error, saving, start, refresh } = useTutorial()
  return (
    <section data-tour="tutorial-launcher" className="portal-panel p-5">
      <div className="flex items-start gap-3">
        <Compass className="shrink-0 text-content-accent" size={24} />
        <div>
          <h2 className="text-lg font-semibold">Conozca su portal DIVOC</h2>
          <p className="mt-2 text-sm leading-relaxed text-content-secondary">
            Realice el tutorial para aprender a solicitar, seguir y consultar
            sus servicios.
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          className="portal-primary"
          disabled={saving}
          onClick={() => start(false)}
        >
          Realizar tutorial de navegación
        </button>
        {progress && progress.step > 0 && progress.status !== 'completed' && (
          <button
            className="portal-secondary"
            disabled={saving}
            onClick={() => start(true)}
          >
            Continuar tutorial
          </button>
        )}
      </div>
      {error && (
        <div role="alert" className="mt-4 text-sm text-red-700">
          {error}
          <button className="ml-2 underline" onClick={refresh}>
            Actualizar avance
          </button>
        </div>
      )}
    </section>
  )
}
