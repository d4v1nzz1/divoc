import { useState } from 'react'
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import type { ExportFormat, ExportReportKey } from '@divoc/shared-types'
import { api } from '@/lib/api'
import { canAccessOpsModule } from '@divoc/shared-types'
import { useAuth } from '@/contexts/AuthContext'

interface Props {
  reportKey?: ExportReportKey
  params?: Record<string, string>
  reservationId?: string
  itineraryId?: string
  compact?: boolean
  onError?: (message: string) => void
}

export default function ExportButtons({
  reportKey,
  params = {},
  reservationId,
  itineraryId,
  compact = false,
  onError,
}: Props) {
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const { user } = useAuth()
  if (reportKey && !reservationId && !itineraryId && !canAccessOpsModule(user, '/reportes')) return null

  async function download(format: ExportFormat) {
    setBusy(format)
    try {
      if (reservationId) await api.exports.reservationLog(reservationId, format)
      else if (itineraryId) await api.exports.itineraryLog(itineraryId, format)
      else if (reportKey) await api.exports.download(reportKey, format, params)
    } catch (error) {
      onError?.((error as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const base = compact
    ? 'flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-divoc-gold disabled:opacity-50'
    : 'flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 hover:border-divoc-gold disabled:opacity-50'

  return (
    <div className="flex items-center gap-2">
      <button type="button" className={base} disabled={busy !== null} onClick={() => download('pdf')}>
        {busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 text-red-500" />}
        PDF
      </button>
      <button type="button" className={base} disabled={busy !== null} onClick={() => download('xlsx')}>
        {busy === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-600" />}
        Excel
      </button>
    </div>
  )
}
