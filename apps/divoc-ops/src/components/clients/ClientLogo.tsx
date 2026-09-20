import { useState } from 'react'
import { Building2 } from 'lucide-react'

export default function ClientLogo({ name, logo, large = false }: {
  name: string
  logo: string | null | undefined
  large?: boolean
}) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null)
  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-white p-1 ${large ? 'h-24 w-32' : 'h-10 w-16'}`}>
      {logo && logo !== failedLogo ? (
        <img src={logo} alt={`Logotipo de ${name}`} loading="lazy" decoding="async" className="h-full w-full object-contain" onError={() => setFailedLogo(logo)} />
      ) : (
        <span role="img" aria-label={`Sin logotipo de ${name}`} className="text-slate-300"><Building2 className={large ? 'h-8 w-8' : 'h-5 w-5'} aria-hidden="true" /></span>
      )}
    </div>
  )
}
