import { Users, Briefcase, Star } from 'lucide-react'

const CATEGORIES = [
  {
    tier: 'Sedán Ejecutivo',
    models: 'Nissan Altima · Toyota Camry',
    capacity: '1–3 pasajeros',
    luggage: '2 maletas',
    ideal: 'Traslados aeropuerto, reuniones corporativas',
    features: ['Aire acondicionado', 'Wi-Fi a bordo', 'Agua cortesía', 'GPS tiempo real'],
    accent: 'from-white/5 to-white/0',
    badge: 'Más solicitado',
    badgeColor: 'bg-divoc-gold/20 text-divoc-gold',
  },
  {
    tier: 'SUV Premium',
    models: 'Chevrolet Tahoe · Ford Explorer',
    capacity: '1–5 pasajeros',
    luggage: '4 maletas',
    ideal: 'Grupos ejecutivos, viajes de negocios',
    features: ['Espacio ampliado', 'Asientos de piel', 'Cargadores USB', 'Privacidad total'],
    accent: 'from-divoc-gold/10 to-divoc-gold/0',
    badge: 'Más cómodo',
    badgeColor: 'bg-divoc-gold/20 text-divoc-gold',
  },
  {
    tier: 'Suburban / Van',
    models: 'Chevrolet Suburban · Ford Transit',
    capacity: '6–14 pasajeros',
    luggage: '8+ maletas',
    ideal: 'Grupos grandes, traslados de personal',
    features: ['Capacidad grupal', 'Carga extra', 'Rutas personalizadas', 'Servicio corporativo'],
    accent: 'from-white/5 to-white/0',
    badge: 'Para grupos',
    badgeColor: 'bg-white/10 text-white/60',
  },
]

export default function Flotilla() {
  return (
    <section id="flotilla" className="bg-divoc-navy">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">

        <div className="text-center max-w-2xl mx-auto mb-16">
          <p className="text-divoc-gold text-sm font-medium uppercase tracking-widest mb-4">Nuestra flotilla</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-white leading-tight">
            Vehículos para{' '}
            <span className="gold-gradient-text">cada ocasión</span>
          </h2>
          <p className="mt-5 text-white/50 leading-relaxed">
            14 unidades certificadas, mantenidas con los más altos estándares de seguridad y confort.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {CATEGORIES.map(cat => (
            <div
              key={cat.tier}
              className={`relative rounded-2xl border border-white/10 overflow-hidden bg-gradient-to-b ${cat.accent} bg-divoc-navy-2 p-8 flex flex-col`}
            >
              {/* Badge */}
              <span className={`absolute top-5 right-5 text-xs font-medium px-3 py-1 rounded-full ${cat.badgeColor}`}>
                {cat.badge}
              </span>

              {/* Vehicle icon placeholder */}
              <div className="w-full h-36 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center mb-6">
                <div className="text-center">
                  <div className="w-16 h-16 mx-auto mb-2 rounded-full bg-divoc-gold/10 flex items-center justify-center">
                    <Star className="w-8 h-8 text-divoc-gold/50" />
                  </div>
                  <p className="text-xs text-white/20">Foto próximamente</p>
                </div>
              </div>

              {/* Content */}
              <h3 className="font-display font-bold text-white text-xl mb-1">{cat.tier}</h3>
              <p className="text-divoc-gold text-sm mb-4">{cat.models}</p>

              <div className="flex items-center gap-4 mb-5">
                <div className="flex items-center gap-1.5 text-white/50 text-sm">
                  <Users className="w-4 h-4" />
                  {cat.capacity}
                </div>
                <div className="flex items-center gap-1.5 text-white/50 text-sm">
                  <Briefcase className="w-4 h-4" />
                  {cat.luggage}
                </div>
              </div>

              <p className="text-white/40 text-xs mb-5 italic">Ideal: {cat.ideal}</p>

              <ul className="space-y-2 mt-auto">
                {cat.features.map(feat => (
                  <li key={feat} className="flex items-center gap-2 text-sm text-white/60">
                    <span className="w-1.5 h-1.5 rounded-full bg-divoc-gold shrink-0" />
                    {feat}
                  </li>
                ))}
              </ul>

              <a
                href="#reservar"
                className="mt-7 block w-full py-3 rounded-xl text-center text-sm font-semibold
                           bg-gradient-to-r from-divoc-gold to-divoc-gold-2 text-divoc-navy
                           hover:opacity-90 transition shadow-gold"
              >
                Reservar este servicio
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
