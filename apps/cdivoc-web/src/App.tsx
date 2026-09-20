import { useState } from 'react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Hero from '@/sections/Hero'
import Partners from '@/sections/Partners'
import AcercaDe from '@/sections/AcercaDe'
import PorQueElegirnos from '@/sections/PorQueElegirnos'
import Flotilla from '@/sections/Flotilla'
import Reservar from '@/sections/Reservar'
import Contacto from '@/sections/Contacto'

export default function App() {
  const [preferredVehicle, setPreferredVehicle] = useState('')
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <Partners />
        <AcercaDe />
        <PorQueElegirnos />
        <Flotilla onRequest={setPreferredVehicle} />
        <Reservar preferredVehicle={preferredVehicle} onClearVehicle={() => setPreferredVehicle('')} />
        <Contacto />
      </main>
      <Footer />
    </>
  )
}
