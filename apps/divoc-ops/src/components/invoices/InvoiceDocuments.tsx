import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'

export default function InvoiceDocuments({ id, readOnly = false }: { id: string; readOnly?: boolean }) {
  const [documents, setDocuments] = useState<Array<{ kind: 'pdf' | 'xml'; filename: string; size: number }>>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(() => api.invoices.documents(id).then(result => setDocuments(result.documents)), [id])
  useEffect(() => { void load().catch(e => setError((e as Error).message)) }, [load])

  async function upload(kind: 'pdf' | 'xml', file?: File) {
    if (!file) return
    setBusy(true); setError('')
    try {
      if (file.size === 0 || file.size > 5 * 1024 * 1024) throw new Error('Adjunte un archivo de hasta 5 MB')
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('No se pudo leer el archivo'))
        reader.onload = () => resolve(String(reader.result).split(',')[1]!)
        reader.readAsDataURL(file)
      })
      await api.invoices.uploadDocument(id, kind, file.name, base64)
      await load()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return <section className="my-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <h3 className="text-sm font-semibold text-divoc-navy">Archivos de la factura</h3>
    <p className="mt-1 text-xs text-slate-600">PDF y XML, máximo 5 MB por archivo. El cliente puede descargarlos cuando el CFDI está emitido. Adjuntarlos no modifica el saldo.</p>
    {error && <p role="alert" className="my-2 text-sm text-red-700">{error}</p>}
    <div className="mt-3 flex flex-wrap gap-4">{(['pdf', 'xml'] as const).map(kind => {
      const document = documents.find(item => item.kind === kind)
      return <div key={kind} className="min-w-0 flex-1">
        {document && <button type="button" className="mb-2 block max-w-full truncate text-sm text-blue-800 underline" onClick={() => { setError(''); void api.invoices.downloadDocument(id, kind).catch(e => setError((e as Error).message)) }}>{document.filename} · Descargar</button>}
        {!readOnly && <label className="block text-xs font-medium text-slate-700">{document ? 'Sustituir' : 'Adjuntar'} {kind.toUpperCase()}
          <input aria-label={`${document ? 'Sustituir' : 'Adjuntar'} ${kind.toUpperCase()}`} type="file" accept={kind === 'pdf' ? '.pdf,application/pdf' : '.xml,application/xml,text/xml'} disabled={busy} className="mt-1 block w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-blue-100 file:px-3 file:py-2 file:text-blue-900" onChange={event => { void upload(kind, event.target.files?.[0]); event.target.value = '' }} />
        </label>}
      </div>
    })}</div>
    {busy && <p role="status" className="mt-2 text-xs text-blue-800">Guardando documento…</p>}
  </section>
}
