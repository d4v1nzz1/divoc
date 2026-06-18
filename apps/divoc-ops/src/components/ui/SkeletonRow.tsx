interface Props {
  cols: number
  rows?: number
}

export default function SkeletonRow({ cols, rows = 6 }: Props) {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-b border-slate-100">
          {Array.from({ length: cols }).map((_, j) => (
            <td key={j} className="px-4 py-3">
              <div className="h-4 bg-slate-200 rounded animate-pulse" style={{ width: `${60 + (j * 17 + i * 11) % 35}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}
