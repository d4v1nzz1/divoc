import { useState } from 'react'
import { UserRound } from 'lucide-react'

export default function DriverAvatar({ name, photo }: { name: string; photo: string | null }) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null)
  const showPhoto = photo && photo !== failedPhoto

  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-divoc-sand text-divoc-navy ring-1 ring-slate-200">
      {showPhoto ? (
        <img src={photo} alt={`Foto de ${name}`} width={40} height={40} loading="lazy" decoding="async" className="h-full w-full object-cover object-top" onError={() => setFailedPhoto(photo)} />
      ) : (
        <span role="img" aria-label={`${name}: sin foto de perfil`}>
          <UserRound className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
    </div>
  )
}
