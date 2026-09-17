import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export const locales = ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN'] as const
export type Locale = (typeof locales)[number]
export const localeNames: Record<Locale, string> = { 'es-MX': 'Español (MX)', 'en-US': 'English (US)', 'fr-FR': 'Français', 'de-DE': 'Deutsch', 'zh-TW': '繁體中文', 'zh-CN': '简体中文' }

const en: Record<string, string> = {
  Idioma: 'Language', Inicio: 'Home', 'Acerca de nosotros': 'About us', 'Por qué elegirnos': 'Why choose us', 'Nuestra flotilla': 'Our fleet', Contacto: 'Contact', 'Reservar Servicio': 'Book a ride', 'Reservar servicio': 'Book a ride', 'Transporte Ejecutivo': 'Executive Transportation', 'DIVOC · Transporte Ejecutivo en Ciudad Juárez': 'DIVOC · Executive Transportation in Ciudad Juárez',
  'Movilidad ejecutiva, orquestada': 'Executive mobility, orchestrated', 'Mover personas.': 'Moving people.', 'Proteger agendas.': 'Protecting schedules.', 'Traslados ejecutivos, aeroportuarios y fronterizos coordinados de principio a fin.': 'Executive, airport, and cross-border transportation coordinated from start to finish.', 'Ver cómo operamos': 'See how we operate', 'PRECISIÓN · PRESENCIA · CONTINUIDAD': 'PRECISION · PRESENCE · CONTINUITY',
  'Chofer Personal': 'Personal Driver', 'Contrate a su nuevo': 'Hire your new', 'Conductores certificados en inglés y español, altamente capacitados a su disposición.': 'Highly trained, English- and Spanish-speaking certified drivers at your service.',
  'Valores DIVOC': 'DIVOC Values', 'Seguridad, puntualidad': 'Safety, punctuality', 'y confianza': 'and trust', 'Los valores que nos distinguen en cada servicio que brindamos a nuestros clientes.': 'The values that set apart every service we provide.',
  'Nuestra promesa': 'Our promise', 'Garantizamos la': 'We guarantee', 'Satisfacción Total': 'Total Satisfaction', 'Su experiencia de viaje es nuestra prioridad número uno, sin excepciones.': 'Your travel experience is our number one priority, without exception.',
  'Ciudad Juárez · Empresa 100% Juarense': 'Ciudad Juárez · 100% local company', 'Conocer Más': 'Learn more', 'Quiénes somos': 'Who we are', 'Somos su transporte': 'Your trusted', ejecutivo: 'executive transportation',
  'Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales con conductores altamente capacitados con dominio del inglés y español, listos para atenderle en Ciudad Juárez y la región fronteriza.': 'A proudly local company providing professional transportation with highly trained English- and Spanish-speaking drivers throughout Ciudad Juárez and the border region.',
  'Años de experiencia': 'Years of experience', 'Operadores certificados': 'Certified drivers', 'Unidades en flotilla': 'Fleet vehicles', 'Clientes satisfechos': 'Satisfied clients', Misión: 'Mission', Visión: 'Vision',
  'Brindar transporte seguro y confiable generando valor al viaje mediante una cultura de servicio y mejora continua de los procesos.': 'To provide safe, reliable transportation that adds value through a culture of service and continuous improvement.',
  'Convertirnos en líderes del mercado ofreciendo un servicio excelente priorizando la satisfacción de nuestros clientes.': 'To become the market leader through excellent service focused on customer satisfaction.',
  'Nuestras ventajas': 'Our advantages', 'Por qué elegir': 'Why choose', 'No somos solo un servicio de transporte. Somos su socio de movilidad profesional en la frontera.': 'We are more than transportation—we are your professional mobility partner at the border.',
  'Seguridad Garantizada': 'Guaranteed Safety', 'Puntualidad Total': 'Complete Punctuality', 'Bilingüe Inglés–Español': 'English–Spanish Bilingual', 'Flota Ejecutiva': 'Executive Fleet', 'Atención 24 / 7': '24/7 Service', 'Cruce Fronterizo': 'Cross-border Travel',
  'Vehículos con GPS en tiempo real, conductores verificados y pólizas de seguro de pasajeros en cada viaje.': 'Real-time GPS vehicles, verified drivers, and passenger insurance on every ride.',
  'Monitoreo de vuelos y cruces fronterizos para ajustar horarios automáticamente. Nunca lo dejaremos esperando.': 'Flight and border-crossing monitoring to adjust schedules automatically. We will never leave you waiting.',
  'Todos nuestros conductores se comunican fluidamente en inglés y español para atender ejecutivos internacionales.': 'All our drivers communicate fluently in English and Spanish for international executives.',
  'Sedanes, SUVs y vans premium meticulosamente mantenidos para brindar la máxima comodidad en cada traslado.': 'Meticulously maintained premium sedans, SUVs, and vans for maximum comfort.',
  'Servicio disponible las 24 horas, los 365 días del año. Nuestro equipo siempre está listo para atenderle.': 'Available 24 hours a day, 365 days a year. Our team is always ready to help.',
  'Especialistas en la dinámica fronteriza Juárez–El Paso. Experiencia en puentes internacionales y aduanas.': 'Specialists in Juárez–El Paso border travel, international bridges, and customs.',
  'Vehículos para': 'Vehicles for', 'cada ocasión': 'every occasion', '14 unidades certificadas, mantenidas con los más altos estándares de seguridad y confort.': '14 certified vehicles maintained to the highest safety and comfort standards.',
  Ideal: 'Ideal', pasajeros: 'passengers', 'Reservar este servicio': 'Book this service', 'Sedán Ejecutivo': 'Executive Sedan', 'SUV Premium': 'Premium SUV', 'Suburban / Van': 'Suburban / Van', 'Más solicitado': 'Most requested', 'Más cómodo': 'Most comfortable', 'Para grupos': 'For groups',
  Reservaciones: 'Reservations', 'Reserve su': 'Book your', servicio: 'service', 'Complete el formulario y nuestro equipo le confirmará su reservación en menos de 30 minutos.': 'Complete the form and our team will confirm your reservation in under 30 minutes.',
  'Sus datos': 'Your details', 'Origen y destino': 'Pickup and destination', 'Fecha y hora': 'Date and time', 'Pasajeros y equipaje': 'Passengers and luggage', 'Información adicional': 'Additional information',
  'Nombre completo': 'Full name', Teléfono: 'Phone', 'Correo electrónico': 'Email', Correo: 'Email', 'Punto de recogida': 'Pickup point', Destino: 'Destination', 'Fecha del servicio': 'Service date', 'Hora de recogida': 'Pickup time', 'Número de pasajeros': 'Number of passengers', 'Maletas / bultos': 'Bags / items', 'Número de vuelo (si aplica)': 'Flight number (if applicable)', 'Empresa / razón social': 'Company', 'Notas especiales': 'Special notes',
  'Solicitar Reservación': 'Request reservation', 'Enviando solicitud…': 'Sending request…', '¡Solicitud recibida!': 'Request received!', 'Nuestro equipo revisará su solicitud y le contactará en breve para confirmar su reservación. Revise su correo electrónico o teléfono.': 'Our team will review your request and contact you shortly to confirm. Check your email or phone.', 'Folio de solicitud: {folio}': 'Request folio: {folio}', 'Realizar otra reservación': 'Make another reservation',
  Contáctenos: 'Contact us', 'Estamos para': 'We are here to', servirle: 'help you', '¿Tiene preguntas o necesita información adicional? Con gusto le atendemos.': 'Have questions or need more information? We are happy to help.', Dirección: 'Address', Disponibilidad: 'Availability', 'Servicio 24 horas\nLos 365 días del año': '24-hour service\n365 days a year',
  'Envíenos un mensaje': 'Send us a message', Nombre: 'Name', Mensaje: 'Message', 'Enviar mensaje': 'Send message', 'Enviando…': 'Sending…', '¡Mensaje enviado!': 'Message sent!', 'Le responderemos a la brevedad posible a su correo electrónico.': 'We will reply to your email as soon as possible.', 'Enviar otro mensaje': 'Send another message', 'Su nombre completo': 'Your full name', '¿En qué podemos ayudarle?': 'How can we help?', 'Ej. Juan Rodríguez': 'Example: John Smith', 'Hotel, aeropuerto, domicilio…': 'Hotel, airport, address…', 'Hotel, oficina, puente…': 'Hotel, office, border crossing…', 'Nombre de su empresa': 'Your company name', 'Paradas, preferencias, instrucciones…': 'Stops, preferences, instructions…',
  '1–3 pasajeros': '1–3 passengers', '1–5 pasajeros': '1–5 passengers', '6–14 pasajeros': '6–14 passengers', '2 maletas': '2 bags', '4 maletas': '4 bags', '8+ maletas': '8+ bags', 'Traslados aeropuerto, reuniones corporativas': 'Airport transfers, corporate meetings', 'Grupos ejecutivos, viajes de negocios': 'Executive groups, business travel', 'Grupos grandes, traslados de personal': 'Large groups, staff transportation', 'Aire acondicionado': 'Air conditioning', 'Wi-Fi a bordo': 'Onboard Wi-Fi', 'Agua cortesía': 'Complimentary water', 'GPS tiempo real': 'Real-time GPS', 'Espacio ampliado': 'Extra space', 'Asientos de piel': 'Leather seating', 'Cargadores USB': 'USB chargers', 'Privacidad total': 'Complete privacy', 'Capacidad grupal': 'Group capacity', 'Carga extra': 'Extra cargo', 'Rutas personalizadas': 'Custom routes', 'Servicio corporativo': 'Corporate service',
  Navegación: 'Navigation', 'Empresa 100% juarense dedicada a brindar soluciones de traslados profesionales en Ciudad Juárez y la región fronteriza.': 'A proudly local company providing professional transportation in Ciudad Juárez and the border region.', 'Todos los derechos reservados': 'All rights reserved',
  'Al enviar acepta nuestro aviso de privacidad. Sus datos son tratados de manera confidencial.': 'By submitting, you accept our privacy notice. Your information is handled confidentially.',
  'Cerrar menú': 'Close menu', 'Abrir menú': 'Open menu', 'Pausar la rotación de diapositivas': 'Pause slide rotation', 'Reanudar la rotación de diapositivas': 'Resume slide rotation', 'Ir a la sección Quiénes somos': 'Go to the About us section',
}

const fr: Record<string, string> = { ...en, Idioma: 'Langue', Inicio: 'Accueil', 'Acerca de nosotros': 'À propos', 'Por qué elegirnos': 'Pourquoi nous choisir', 'Nuestra flotilla': 'Notre flotte', Contacto: 'Contact', 'Reservar Servicio': 'Réserver', 'Reservar servicio': 'Réserver', 'Transporte Ejecutivo': 'Transport exécutif', 'Conocer Más': 'En savoir plus', 'Quiénes somos': 'Qui sommes-nous', 'Nuestras ventajas': 'Nos avantages', 'Por qué elegir': 'Pourquoi choisir', 'Vehículos para': 'Des véhicules pour', 'cada ocasión': 'chaque occasion', Reservaciones: 'Réservations', 'Reserve su': 'Réservez votre', servicio: 'service', 'Sus datos': 'Vos coordonnées', 'Origen y destino': 'Départ et destination', 'Fecha y hora': 'Date et heure', 'Pasajeros y equipaje': 'Passagers et bagages', 'Información adicional': 'Informations supplémentaires', 'Nombre completo': 'Nom complet', Teléfono: 'Téléphone', 'Correo electrónico': 'E-mail', 'Punto de recogida': 'Lieu de prise en charge', Destino: 'Destination', 'Fecha del servicio': 'Date du service', 'Hora de recogida': 'Heure de prise en charge', 'Número de pasajeros': 'Nombre de passagers', 'Solicitar Reservación': 'Demander une réservation', Contáctenos: 'Contactez-nous', 'Estamos para': 'Nous sommes là pour', servirle: 'vous aider', 'Envíenos un mensaje': 'Envoyez-nous un message', Nombre: 'Nom', Mensaje: 'Message', 'Enviar mensaje': 'Envoyer', Navegación: 'Navigation', pasajeros: 'passagers' }
const de: Record<string, string> = { ...en, Idioma: 'Sprache', Inicio: 'Startseite', 'Acerca de nosotros': 'Über uns', 'Por qué elegirnos': 'Warum wir', 'Nuestra flotilla': 'Unsere Flotte', Contacto: 'Kontakt', 'Reservar Servicio': 'Fahrt buchen', 'Reservar servicio': 'Fahrt buchen', 'Transporte Ejecutivo': 'Executive Fahrdienst', 'Conocer Más': 'Mehr erfahren', 'Quiénes somos': 'Über uns', 'Nuestras ventajas': 'Unsere Vorteile', 'Por qué elegir': 'Warum', 'Vehículos para': 'Fahrzeuge für', 'cada ocasión': 'jeden Anlass', Reservaciones: 'Reservierungen', 'Reserve su': 'Buchen Sie Ihren', servicio: 'Fahrdienst', 'Sus datos': 'Ihre Daten', 'Origen y destino': 'Abholung und Ziel', 'Fecha y hora': 'Datum und Uhrzeit', 'Pasajeros y equipaje': 'Fahrgäste und Gepäck', 'Información adicional': 'Weitere Informationen', 'Nombre completo': 'Vollständiger Name', Teléfono: 'Telefon', 'Correo electrónico': 'E-Mail', 'Punto de recogida': 'Abholort', Destino: 'Ziel', 'Fecha del servicio': 'Servicedatum', 'Hora de recogida': 'Abholzeit', 'Número de pasajeros': 'Anzahl Fahrgäste', 'Solicitar Reservación': 'Reservierung anfragen', Contáctenos: 'Kontakt', 'Estamos para': 'Wir sind für Sie', servirle: 'da', 'Envíenos un mensaje': 'Nachricht senden', Nombre: 'Name', Mensaje: 'Nachricht', 'Enviar mensaje': 'Nachricht senden', Navegación: 'Navigation', pasajeros: 'Fahrgäste' }
const zhTW: Record<string, string> = { ...en, Idioma: '語言', Inicio: '首頁', 'Acerca de nosotros': '關於我們', 'Por qué elegirnos': '選擇我們的理由', 'Nuestra flotilla': '我們的車隊', Contacto: '聯絡我們', 'Reservar Servicio': '預約服務', 'Reservar servicio': '預約服務', 'Transporte Ejecutivo': '尊榮接送', 'Conocer Más': '了解更多', 'Quiénes somos': '關於我們', 'Nuestras ventajas': '我們的優勢', 'Por qué elegir': '為何選擇', 'Vehículos para': '適合', 'cada ocasión': '各種場合的車輛', Reservaciones: '預約', 'Reserve su': '預約您的', servicio: '服務', 'Sus datos': '您的資料', 'Origen y destino': '上車地點與目的地', 'Fecha y hora': '日期與時間', 'Pasajeros y equipaje': '乘客與行李', 'Información adicional': '其他資訊', 'Nombre completo': '姓名', Teléfono: '電話', 'Correo electrónico': '電子郵件', 'Punto de recogida': '上車地點', Destino: '目的地', 'Fecha del servicio': '服務日期', 'Hora de recogida': '上車時間', 'Número de pasajeros': '乘客人數', 'Solicitar Reservación': '送出預約申請', Contáctenos: '聯絡我們', 'Estamos para': '我們隨時', servirle: '為您服務', 'Envíenos un mensaje': '傳送訊息給我們', Nombre: '姓名', Mensaje: '訊息', 'Enviar mensaje': '傳送訊息', Navegación: '導覽', pasajeros: '乘客' }
const zhCN: Record<string, string> = Object.fromEntries(Object.entries(zhTW).map(([key, value]) => [key, [['語', '语'], ['務', '务'], ['約', '约'], ['車', '车'], ['隊', '队'], ['為', '为'], ['資', '资'], ['訊', '讯'], ['與', '与'], ['電', '电'], ['郵', '邮'], ['間', '间'], ['數', '数'], ['傳', '发'], ['導覽', '导航']].reduce((text, [from, to]) => text.split(from).join(to), value)]))
Object.assign(fr, {
  'Movilidad ejecutiva, orquestada': 'Mobilité exécutive, orchestrée',
  'Mover personas.': 'Déplacer des personnes.',
  'Proteger agendas.': 'Préserver les agendas.',
  'Traslados ejecutivos, aeroportuarios y fronterizos coordinados de principio a fin.': 'Transferts exécutifs, aéroportuaires et transfrontaliers coordonnés de bout en bout.',
  'Ver cómo operamos': 'Voir comment nous opérons',
  'PRECISIÓN · PRESENCIA · CONTINUIDAD': 'PRÉCISION · PRÉSENCE · CONTINUITÉ',
})
Object.assign(de, {
  'Movilidad ejecutiva, orquestada': 'Orchestrierte Executive-Mobilität',
  'Mover personas.': 'Menschen bewegen.',
  'Proteger agendas.': 'Termine schützen.',
  'Traslados ejecutivos, aeroportuarios y fronterizos coordinados de principio a fin.': 'Fahrten für Führungskräfte, Flughafentransfers und grenzüberschreitende Mobilität – von Anfang bis Ende koordiniert.',
  'Ver cómo operamos': 'So arbeiten wir',
  'PRECISIÓN · PRESENCIA · CONTINUIDAD': 'PRÄZISION · PRÄSENZ · KONTINUITÄT',
})
Object.assign(zhTW, {
  'Movilidad ejecutiva, orquestada': '禮賓商務移動，周密協調',
  'Mover personas.': '載送人員。',
  'Proteger agendas.': '守護行程。',
  'Traslados ejecutivos, aeroportuarios y fronterizos coordinados de principio a fin.': '高階商務、機場與跨境接送，全程統籌。',
  'Ver cómo operamos': '了解我們的服務方式',
  'PRECISIÓN · PRESENCIA · CONTINUIDAD': '精準 · 專業 · 連貫',
})
Object.assign(zhCN, {
  'Movilidad ejecutiva, orquestada': '礼宾商务出行，周密协调',
  'Mover personas.': '载送人员。',
  'Proteger agendas.': '守护行程。',
  'Traslados ejecutivos, aeroportuarios y fronterizos coordinados de principio a fin.': '高端商务、机场与跨境接送，全程统筹。',
  'Ver cómo operamos': '了解我们的服务方式',
  'PRECISIÓN · PRESENCIA · CONTINUIDAD': '精准 · 专业 · 连贯',
})

const catalogs: Record<Locale, Record<string, string>> = { 'es-MX': {}, 'en-US': en, 'fr-FR': fr, 'de-DE': de, 'zh-TW': zhTW, 'zh-CN': zhCN }
const STORAGE_KEY = 'divoc.locale'

function normalize(value?: string | null): Locale | null { if (!value) return null; const exact = locales.find(item => item.toLowerCase() === value.toLowerCase()); if (exact) return exact; const lang = value.slice(0, 2).toLowerCase(); if (lang === 'es') return 'es-MX'; if (lang === 'en') return 'en-US'; if (lang === 'fr') return 'fr-FR'; if (lang === 'de') return 'de-DE'; if (lang === 'zh') return /tw|hk|hant/i.test(value) ? 'zh-TW' : 'zh-CN'; return null }
function initialLocale(): Locale { try { const value = normalize(localStorage.getItem(STORAGE_KEY)); if (value) return value } catch { /* unavailable */ } const cookie = document.cookie.match(/(?:^|; )divoc_locale=([^;]+)/)?.[1]; return normalize(cookie && decodeURIComponent(cookie)) ?? normalize(navigator.languages?.[0] ?? navigator.language) ?? 'es-MX' }

interface I18nValue { locale: Locale; setLocale: (locale: Locale) => void; t: (source: string, values?: Record<string, string | number>) => string }
const Context = createContext<I18nValue | null>(null)
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(initialLocale)
  const value = useMemo<I18nValue>(() => ({
    locale,
    setLocale,
    t: (source, values) => Object.entries(values ?? {}).reduce(
      (text, [key, replacement]) => text.split(`{${key}}`).join(String(replacement)),
      catalogs[locale][source] ?? (locale === 'es-MX' ? source : en[source] ?? source),
    ),
  }), [locale])
  useEffect(() => {
    document.documentElement.lang = locale
    document.title = value.t('DIVOC · Transporte Ejecutivo en Ciudad Juárez')
    try { localStorage.setItem(STORAGE_KEY, locale) } catch { /* unavailable */ }
    const domain = location.hostname === 'cdivoc.com' || location.hostname.endsWith('.cdivoc.com') ? '; Domain=.cdivoc.com' : ''
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `divoc_locale=${encodeURIComponent(locale)}; Max-Age=31536000; Path=/; SameSite=Lax${domain}${secure}`
  }, [locale, value])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useI18n() { const value = useContext(Context); if (!value) throw new Error('useI18n must be used within I18nProvider'); return value }
