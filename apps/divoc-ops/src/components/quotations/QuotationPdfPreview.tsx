import { useEffect, useState } from 'react'
import { Download, ExternalLink, FileText, Loader2, RefreshCw } from 'lucide-react'
import type { QuotationDetail } from '@divoc/shared-types'
import { api } from '@/lib/api'

const actionClass = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-divoc-navy hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-divoc-gold'

export default function QuotationPdfPreview({ detail, dirty }: { detail: QuotationDetail | null; dirty: boolean }) {
  const [document, setDocument] = useState<{ key: string; url: string } | null>(null)
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const quoteId = detail?.quote && ['published', 'accepted'].includes(detail.quote.status) ? detail.quote.id : undefined
  const available = Boolean(detail && (detail.state !== 'rejected' || quoteId))
  const key = `${detail?.id}:${detail?.revision}:${quoteId}:${detail?.state}:${attempt}`
  const url = document?.key === key ? document.url : null
  const error = failure?.key === key ? failure.message : null

  useEffect(() => {
    if (!detail || !available) return
    const controller = new AbortController()
    let objectUrl: string | undefined
    void api.quotations.pdf(detail.id, quoteId, controller.signal).then(blob => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      setDocument({ key, url: objectUrl })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setFailure({ key, message: error instanceof Error ? error.message : 'No se pudo cargar el PDF.' })
    })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [key, available])

  return <section aria-label="Vista previa del PDF" className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-sm">
    <div className="space-y-3 border-b border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-divoc-navy"><FileText className="h-4 w-4 text-divoc-gold" />Vista previa del PDF</h3>
        <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">{quoteId ? detail?.state === 'accepted' ? 'Aceptada' : 'Emitida' : 'Borrador'}</span>
      </div>
      <p className="text-xs leading-relaxed text-slate-500">{dirty ? 'Cambios sin guardar. ' : ''}{quoteId ? 'Documento de la versión emitida.' : 'Última versión guardada. Guarda los cambios para actualizar el PDF.'}</p>
      {url && <div className="flex flex-wrap gap-2">
        <a className={actionClass} href={url} target="_blank" rel="noopener noreferrer" aria-label="Ampliar PDF en otra pestaña"><ExternalLink className="h-3.5 w-3.5" />Ampliar</a>
        <a className={actionClass} href={url} download={`${detail?.folio ?? 'cotizacion'}${quoteId ? '' : '-borrador'}.pdf`}><Download className="h-3.5 w-3.5" />Descargar</a>
      </div>}
    </div>
    {!available ? <p className="p-6 text-sm text-slate-500">{detail ? 'Esta cotización está cerrada. Consulta sus documentos en el historial de versiones.' : 'Guarda el borrador para consultar su PDF.'}</p>
      : error ? <div className="space-y-3 p-6"><p role="alert" className="break-words text-sm text-red-700">{error}</p><button type="button" className={actionClass} onClick={() => setAttempt(value => value + 1)}><RefreshCw className="h-3.5 w-3.5" />Reintentar</button></div>
      : url ? <><iframe key={url} title="PDF de la cotización" src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="h-[560px] w-full border-0 bg-slate-200 xl:h-[650px]" /><p className="px-4 py-3 text-xs text-slate-500">Usa Ampliar para consultar el documento con zoom o si tu navegador no lo muestra aquí.</p></>
      : <div role="status" className="flex min-h-64 items-center justify-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando PDF…</div>}
  </section>
}
