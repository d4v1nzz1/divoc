import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Hero from '@/sections/Hero'
import AcercaDe from '@/sections/AcercaDe'
import PorQueElegirnos from '@/sections/PorQueElegirnos'
import Flotilla from '@/sections/Flotilla'
import Reservar from '@/sections/Reservar'
import Contacto from '@/sections/Contacto'

export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <AcercaDe />
        <PorQueElegirnos />
        <Flotilla />
        <Reservar />
        <Contacto />
      </main>
      <Footer />
    </>
  )
}
