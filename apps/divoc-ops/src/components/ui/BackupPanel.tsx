import { useEffect, useState } from 'react'
import { DatabaseBackup, Download, Loader2, ShieldCheck } from 'lucide-react'
import type { BackupFileDto } from '@divoc/shared-types'
import { api } from '@/lib/api'

function bytes(value: number): string {
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}

export default function BackupPanel() {
  const [files, setFiles] = useState<BackupFileDto[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.backups.list()
      .then(result => setFiles(result.data))
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [])

  async function download(filename: string) {
    setBusy(filename); setError('')
    try { await api.backups.download(filename) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy('') }
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-lux">
      <div className="mb-4 flex items-center gap-3">
        <DatabaseBackup className="h-5 w-5 text-divoc-gold" />
        <div>
          <h2 className="text-sm font-semibold text-divoc-ink">Respaldos de PostgreSQL</h2>
          <p className="text-xs text-content-secondary">Archivos automáticos verificados mediante SHA-256</p>
        </div>
      </div>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}
      {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-content-secondary" /> : files.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-content-secondary">Aún no hay respaldos verificados disponibles.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {files.map(file => (
            <div key={file.filename} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-xs text-divoc-ink">{file.filename}</p>
                <p className="text-xs text-content-secondary">{new Date(file.createdAt).toLocaleString('es-MX')} · {bytes(file.size)}</p>
              </div>
              <span className="flex items-center gap-1 text-xs text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" /> Verificado</span>
              <button onClick={() => download(file.filename)} disabled={busy !== ''}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:border-divoc-gold disabled:opacity-50">
                {busy === file.filename ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                Descargar
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
