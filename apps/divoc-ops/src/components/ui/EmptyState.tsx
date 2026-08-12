interface Props {
  title: string
  subtitle?: string
}

export default function EmptyState({ title, subtitle }: Props) {
  return (
    <tbody>
    <tr>
      <td colSpan={99}>
        <div className="flex flex-col items-center justify-center py-16 text-content-secondary">
          <svg className="w-12 h-12 mb-4 text-slate-200" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="8" y="20" width="48" height="36" rx="4" stroke="currentColor" strokeWidth="2.5" />
            <path d="M8 28h48" stroke="currentColor" strokeWidth="2.5" />
            <path d="M24 8l-6 12M40 8l6 12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M22 40h20M27 48h10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <p className="font-semibold text-sm text-slate-500">{title}</p>
          {subtitle && <p className="text-xs mt-1 text-content-secondary">{subtitle}</p>}
        </div>
      </td>
    </tr>
    </tbody>
  )
}
