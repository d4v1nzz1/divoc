import { useState } from 'react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Hero from '@/sections/Hero'
import ComoOperamos from '@/sections/ComoOperamos'
import Servicios from '@/sections/Servicios'
import type { ServiceSelection } from '@/lib/services'
import Testimonios from '@/sections/Testimonios'
import AcercaDe from '@/sections/AcercaDe'
import PorQueElegirnos from '@/sections/PorQueElegirnos'
import Flotilla from '@/sections/Flotilla'
import Reservar from '@/sections/Reservar'
import Contacto from '@/sections/Contacto'
import Preguntas from '@/sections/Preguntas'
import { usePublicAnalytics } from '@/lib/analytics'

export default function App() {
  usePublicAnalytics()
  const [preferredVehicle, setPreferredVehicle] = useState('')
  const [preferredService, setPreferredService] = useState<ServiceSelection>('')
  const [submitting, setSubmitting] = useState(false)
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <Servicios onRequest={setPreferredService} disabled={submitting} />
        <ComoOperamos />
        <PorQueElegirnos />
        <Flotilla onRequest={setPreferredVehicle} disabled={submitting} />
        <AcercaDe />
        <Testimonios />
        <Preguntas />
        <Reservar preferredVehicle={preferredVehicle} onClearVehicle={() => setPreferredVehicle('')}
          preferredService={preferredService} onChangeService={setPreferredService} onSubmittingChange={setSubmitting} />
        <Contacto />
      </main>
      <Footer />
    </>
  )
}
