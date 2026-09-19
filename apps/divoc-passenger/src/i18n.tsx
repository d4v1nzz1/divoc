import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export const locales = ['es-MX', 'en-US', 'fr-FR', 'de-DE', 'zh-TW', 'zh-CN'] as const
export type Locale = (typeof locales)[number]

export const localeNames: Record<Locale, string> = {
  'es-MX': 'Español (MX)', 'en-US': 'English (US)', 'fr-FR': 'Français',
  'de-DE': 'Deutsch', 'zh-TW': '繁體中文', 'zh-CN': '简体中文',
}

const es = {
  contactDriver: 'Contactar conductor', contactUnavailable: 'Teléfono no disponible', enRoute: 'En ruta', mapLegend: 'Leyenda',
  driverLabel: 'Su conductor', vehicleLabel: 'Unidad asignada', capacityLabel: 'Capacidad',
  driverPhotoAlt: 'Foto de {name}', photoPending: 'Foto por actualizar', vehiclePending: 'Su unidad está pendiente de asignación.',
  mapRetryHelp: 'Puede reintentar o consultar el trayecto en Google Maps. Las direcciones de su servicio siguen disponibles.',
  openGoogleMaps: 'Abrir en Google Maps', fitRoute: 'Ver trayecto',
  language: 'Idioma', executiveService: 'Servicio ejecutivo', loading: 'Cargando la información de su servicio…',
  loadErrorTitle: 'No pudimos cargar su servicio', loadErrorBody: 'Revise su conexión a internet e inténtelo de nuevo. Su enlace sigue siendo válido.', retry: 'Reintentar',
  invalidTitle: 'Enlace no válido o expirado', invalidBody: 'Este enlace de seguimiento ya no está disponible. Contacte a su coordinador de servicios si necesita asistencia.',
  live: 'Estado en vivo', connecting: 'Conectando', offline: 'Sin conexión', liveTitle: 'Actualizaciones del estado del servicio en tiempo real', connectingTitle: 'Intentando conectar con las actualizaciones de estado',
  privateLink: 'Este enlace contiene información privada de su traslado.', mapLoading: 'Cargando el mapa del trayecto…',
  serviceEyebrow: 'Su servicio ejecutivo', hello: 'Hola, {name}', welcome: 'Bienvenido a su servicio',
  mergedLabel: 'Servicio fusionado', mergedMessage: 'Este traslado fue integrado en otro servicio. Consulte los detalles actualizados.',
  pendingLabel: 'Pendiente de confirmación', pendingMessage: 'Nuestro equipo está revisando los detalles de su servicio.',
  confirmedLabel: 'Servicio confirmado', confirmedMessage: 'Su traslado está reservado y listo para la fecha programada.',
  assignedLabel: 'Conductor asignado', assignedMessage: 'Su conductor y unidad han sido preparados para el servicio.',
  inProgressLabel: 'Servicio en curso', inProgressMessage: 'Su traslado está en curso.',
  completedLabel: 'Servicio completado', completedMessage: 'Gracias por viajar con DIVOC. Esperamos atenderle nuevamente.',
  cancelledLabel: 'Servicio cancelado', cancelledMessage: 'Este traslado fue cancelado. Consulte el motivo en los detalles.',
  noShowLabel: 'Servicio no realizado', noShowMessage: 'El servicio fue marcado como no presentado. Contáctenos para reprogramar.',
  information: 'Información', serviceDetails: 'Detalles del servicio', dateTime: 'Fecha y hora', folio: 'Folio', passengers: 'Pasajeros', luggage: 'Equipaje', pieces: '{count} piezas', notes: 'Notas', cancellationReason: 'Motivo de cancelación',
  assignedTeam: 'Equipo asignado', driverVehicle: 'Conductor y unidad', verifiedDriver: 'Conductor asignado y verificado', passengerCount: '{count} pasajeros', plate: 'Placa',
  requestChange: 'Solicitar modificación', requestChangeHint: 'Origen, destino o indicaciones', requestDisclaimer: 'Su solicitud será atendida por el equipo de operaciones y no modifica el servicio automáticamente.',
  changeDescription: 'Descripción del cambio', changePlaceholder: 'Ej.: Necesito que me recojan en la entrada principal.', optional: '(opcional)', newPickup: 'Nuevo origen', newPickupPlaceholder: 'Nueva dirección de origen', newDropoff: 'Nuevo destino', newDropoffPlaceholder: 'Nueva dirección de destino',
  sending: 'Enviando…', sendRequest: 'Enviar solicitud', requestSent: 'Solicitud enviada', requestSentBody: 'Nuestro equipo de operaciones revisará su solicitud y se comunicará con usted de ser necesario.',
  changeMin: 'Por favor describa el cambio con al menos {count} caracteres.', changeMax: 'La descripción no puede exceder {count} caracteres.', addressMax: 'Cada dirección no puede exceder {count} caracteres.', requestError: 'No pudimos enviar su solicitud. Intente nuevamente.',
  mapUnavailable: 'El mapa no está disponible en este momento.', mapConfigError: 'No pudimos cargar la configuración del mapa.', routeError: 'No pudimos calcular la ruta vial del servicio.', mapsInitError: 'Google Maps no pudo inicializarse.',
  origin: 'Origen', destination: 'Destino', recentVehicle: 'Ubicación reciente de su vehículo', mapAria: 'Mapa de Google con la ruta vial de su servicio', addressesAvailable: 'Las direcciones del servicio siguen disponibles.',
  driverMapHelp: 'El marcador azul muestra la ubicación reciente del vehículo. La línea dorada indica la ruta vial estimada.', routeMapHelp: 'La línea dorada muestra la ruta vial estimada entre el origen y el destino.', routeEyebrow: 'Trayecto del servicio', roadRoute: 'Ruta vial', approxMinutes: '{distance} · {minutes} min aprox.',
} as const

type MessageKey = keyof typeof es
type Catalog = Record<MessageKey, string>

const en: Catalog = {
  contactDriver: 'Contact driver', contactUnavailable: 'Phone unavailable', enRoute: 'En route', mapLegend: 'Legend',
  driverLabel: 'Your driver', vehicleLabel: 'Assigned vehicle', capacityLabel: 'Capacity',
  driverPhotoAlt: 'Photo of {name}', photoPending: 'Photo pending', vehiclePending: 'Your vehicle is awaiting assignment.',
  mapRetryHelp: 'Try again or view the journey in Google Maps. Your service addresses are still available.',
  openGoogleMaps: 'Open in Google Maps', fitRoute: 'Fit route',
  language: 'Language', executiveService: 'Executive service', loading: 'Loading your service information…', loadErrorTitle: 'We could not load your service', loadErrorBody: 'Check your internet connection and try again. Your link is still valid.', retry: 'Try again', invalidTitle: 'Invalid or expired link', invalidBody: 'This tracking link is no longer available. Contact your service coordinator if you need assistance.', live: 'Live status', connecting: 'Connecting', offline: 'Offline', liveTitle: 'Real-time service status updates', connectingTitle: 'Connecting to status updates', privateLink: 'This link contains private information about your transfer.', mapLoading: 'Loading the route map…', serviceEyebrow: 'Your executive service', hello: 'Hello, {name}', welcome: 'Welcome to your service', mergedLabel: 'Service merged', mergedMessage: 'This transfer was merged into another service. See the updated details.', pendingLabel: 'Awaiting confirmation', pendingMessage: 'Our team is reviewing your service details.', confirmedLabel: 'Service confirmed', confirmedMessage: 'Your transfer is booked and ready for the scheduled date.', assignedLabel: 'Driver assigned', assignedMessage: 'Your driver and vehicle have been prepared for the service.', inProgressLabel: 'Service in progress', inProgressMessage: 'Your transfer is active. See the map and driver details.', completedLabel: 'Service completed', completedMessage: 'Thank you for traveling with DIVOC. We hope to serve you again.', cancelledLabel: 'Service cancelled', cancelledMessage: 'This transfer was cancelled. See the reason in the details.', noShowLabel: 'Service not completed', noShowMessage: 'The service was marked as a no-show. Contact us to reschedule.', information: 'Information', serviceDetails: 'Service details', dateTime: 'Date and time', folio: 'Reference', passengers: 'Passengers', luggage: 'Luggage', pieces: '{count} pieces', notes: 'Notes', cancellationReason: 'Cancellation reason', assignedTeam: 'Assigned team', driverVehicle: 'Driver and vehicle', verifiedDriver: 'Assigned and verified driver', passengerCount: '{count} passengers', plate: 'License plate', requestChange: 'Request a change', requestChangeHint: 'Pickup, destination, or instructions', requestDisclaimer: 'Our operations team will review your request; it does not change the service automatically.', changeDescription: 'Change description', changePlaceholder: 'Example: Please pick me up at the main entrance.', optional: '(optional)', newPickup: 'New pickup', newPickupPlaceholder: 'New pickup address', newDropoff: 'New destination', newDropoffPlaceholder: 'New destination address', sending: 'Sending…', sendRequest: 'Send request', requestSent: 'Request sent', requestSentBody: 'Our operations team will review your request and contact you if necessary.', changeMin: 'Please describe the change using at least {count} characters.', changeMax: 'The description cannot exceed {count} characters.', addressMax: 'Each address cannot exceed {count} characters.', requestError: 'We could not send your request. Please try again.', mapUnavailable: 'The map is currently unavailable.', mapConfigError: 'We could not load the map configuration.', routeError: 'We could not calculate the service route.', mapsInitError: 'Google Maps could not start.', origin: 'Pickup', destination: 'Destination', recentVehicle: 'Recent vehicle location', mapAria: 'Google Map showing your service route', addressesAvailable: 'The service addresses are still available.', driverMapHelp: 'The blue marker shows the vehicle’s recent location. The gold line is the estimated road route.', routeMapHelp: 'The gold line shows the estimated road route between pickup and destination.', routeEyebrow: 'Service journey', roadRoute: 'Road route', approxMinutes: '{distance} · approx. {minutes} min',
}

const fr: Catalog = {
  ...en, language: 'Langue', executiveService: 'Service exécutif', loading: 'Chargement des informations de votre service…', loadErrorTitle: 'Impossible de charger votre service', loadErrorBody: 'Vérifiez votre connexion Internet et réessayez. Votre lien reste valide.', retry: 'Réessayer', invalidTitle: 'Lien invalide ou expiré', invalidBody: "Ce lien de suivi n’est plus disponible. Contactez votre coordinateur de service si vous avez besoin d’aide.", live: 'Statut en direct', connecting: 'Connexion', offline: 'Hors ligne', privateLink: 'Ce lien contient des informations privées sur votre trajet.', mapLoading: 'Chargement de la carte…', serviceEyebrow: 'Votre service exécutif', hello: 'Bonjour, {name}', welcome: 'Bienvenue dans votre service', pendingLabel: 'En attente de confirmation', confirmedLabel: 'Service confirmé', assignedLabel: 'Chauffeur assigné', inProgressLabel: 'Service en cours', completedLabel: 'Service terminé', cancelledLabel: 'Service annulé', information: 'Informations', serviceDetails: 'Détails du service', dateTime: 'Date et heure', folio: 'Référence', passengers: 'Passagers', luggage: 'Bagages', pieces: '{count} pièces', notes: 'Notes', cancellationReason: "Motif de l’annulation", assignedTeam: 'Équipe assignée', driverVehicle: 'Chauffeur et véhicule', verifiedDriver: 'Chauffeur assigné et vérifié', passengerCount: '{count} passagers', plate: "Plaque d’immatriculation", requestChange: 'Demander une modification', requestChangeHint: 'Départ, destination ou instructions', changeDescription: 'Description de la modification', optional: '(facultatif)', newPickup: 'Nouveau départ', newDropoff: 'Nouvelle destination', sending: 'Envoi…', sendRequest: 'Envoyer la demande', requestSent: 'Demande envoyée', origin: 'Départ', destination: 'Destination', recentVehicle: 'Position récente de votre véhicule', addressesAvailable: 'Les adresses du service restent disponibles.', routeEyebrow: 'Trajet du service', roadRoute: 'Itinéraire routier', approxMinutes: '{distance} · env. {minutes} min',
  mapRetryHelp: 'Réessayez ou consultez le trajet dans Google Maps. Les adresses de votre service restent disponibles.',
  driverLabel: 'Votre chauffeur', vehicleLabel: 'Véhicule assigné', capacityLabel: 'Capacité',
  driverPhotoAlt: 'Photo de {name}', photoPending: 'Photo à venir', vehiclePending: 'Votre véhicule est en attente d’attribution.',
  openGoogleMaps: 'Ouvrir dans Google Maps', fitRoute: 'Voir le trajet',
  contactDriver: 'Contacter le chauffeur', contactUnavailable: 'Téléphone indisponible', enRoute: 'En route', mapLegend: 'Légende', inProgressMessage: 'Votre trajet est en cours.',
}

const de: Catalog = {
  ...en, language: 'Sprache', executiveService: 'Executive Fahrdienst', loading: 'Ihre Fahrtdaten werden geladen…', loadErrorTitle: 'Ihr Service konnte nicht geladen werden', loadErrorBody: 'Prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut. Ihr Link ist weiterhin gültig.', retry: 'Erneut versuchen', invalidTitle: 'Ungültiger oder abgelaufener Link', invalidBody: 'Dieser Tracking-Link ist nicht mehr verfügbar. Wenden Sie sich bei Bedarf an Ihren Servicekoordinator.', live: 'Live-Status', connecting: 'Verbindung wird hergestellt', offline: 'Offline', privateLink: 'Dieser Link enthält private Informationen zu Ihrer Fahrt.', mapLoading: 'Routenkarte wird geladen…', serviceEyebrow: 'Ihr Executive Fahrdienst', hello: 'Hallo, {name}', welcome: 'Willkommen zu Ihrer Fahrt', pendingLabel: 'Bestätigung ausstehend', confirmedLabel: 'Service bestätigt', assignedLabel: 'Fahrer zugewiesen', inProgressLabel: 'Fahrt läuft', completedLabel: 'Fahrt abgeschlossen', cancelledLabel: 'Fahrt storniert', information: 'Informationen', serviceDetails: 'Fahrtdetails', dateTime: 'Datum und Uhrzeit', folio: 'Referenz', passengers: 'Fahrgäste', luggage: 'Gepäck', pieces: '{count} Stück', notes: 'Hinweise', cancellationReason: 'Stornierungsgrund', assignedTeam: 'Zugewiesenes Team', driverVehicle: 'Fahrer und Fahrzeug', verifiedDriver: 'Zugewiesener und geprüfter Fahrer', passengerCount: '{count} Fahrgäste', plate: 'Kennzeichen', requestChange: 'Änderung anfragen', requestChangeHint: 'Abholort, Ziel oder Hinweise', changeDescription: 'Beschreibung der Änderung', optional: '(optional)', newPickup: 'Neuer Abholort', newDropoff: 'Neues Ziel', sending: 'Wird gesendet…', sendRequest: 'Anfrage senden', requestSent: 'Anfrage gesendet', origin: 'Abholort', destination: 'Ziel', recentVehicle: 'Letzter Fahrzeugstandort', addressesAvailable: 'Die Adressen der Fahrt bleiben verfügbar.', routeEyebrow: 'Fahrtstrecke', roadRoute: 'Straßenroute', approxMinutes: '{distance} · ca. {minutes} Min.',
  mapRetryHelp: 'Versuchen Sie es erneut oder öffnen Sie die Fahrt in Google Maps. Ihre Fahrtadressen bleiben verfügbar.',
  driverLabel: 'Ihr Fahrer', vehicleLabel: 'Zugewiesenes Fahrzeug', capacityLabel: 'Kapazität',
  driverPhotoAlt: 'Foto von {name}', photoPending: 'Foto ausstehend', vehiclePending: 'Ihr Fahrzeug wird noch zugewiesen.',
  openGoogleMaps: 'In Google Maps öffnen', fitRoute: 'Route anzeigen',
  contactDriver: 'Fahrer kontaktieren', contactUnavailable: 'Telefon nicht verfügbar', enRoute: 'Unterwegs', mapLegend: 'Legende', inProgressMessage: 'Ihre Fahrt läuft.',
}

const zhTW: Catalog = {
  ...en, language: '語言', executiveService: '尊榮接送服務', loading: '正在載入您的服務資訊…', loadErrorTitle: '無法載入您的服務', loadErrorBody: '請檢查網路連線後再試一次。您的連結仍然有效。', retry: '再試一次', invalidTitle: '連結無效或已過期', invalidBody: '此追蹤連結已無法使用。如需協助，請聯絡服務協調員。', live: '即時狀態', connecting: '連線中', offline: '離線', privateLink: '此連結包含您接送行程的私人資訊。', mapLoading: '正在載入路線地圖…', serviceEyebrow: '您的尊榮接送服務', hello: '您好，{name}', welcome: '歡迎使用您的接送服務', mergedLabel: '服務已合併', pendingLabel: '等待確認', confirmedLabel: '服務已確認', assignedLabel: '已指派司機', inProgressLabel: '服務進行中', completedLabel: '服務已完成', cancelledLabel: '服務已取消', noShowLabel: '服務未完成', information: '資訊', serviceDetails: '服務詳情', dateTime: '日期與時間', folio: '編號', passengers: '乘客', luggage: '行李', pieces: '{count} 件', notes: '備註', cancellationReason: '取消原因', assignedTeam: '服務團隊', driverVehicle: '司機與車輛', verifiedDriver: '已指派並驗證的司機', passengerCount: '{count} 位乘客', plate: '車牌', requestChange: '申請變更', requestChangeHint: '上車地點、目的地或指示', requestDisclaimer: '營運團隊將審核您的申請；服務不會自動變更。', changeDescription: '變更說明', changePlaceholder: '例如：請到正門接我。', optional: '（選填）', newPickup: '新上車地點', newPickupPlaceholder: '新的上車地址', newDropoff: '新目的地', newDropoffPlaceholder: '新的目的地地址', sending: '傳送中…', sendRequest: '送出申請', requestSent: '申請已送出', requestSentBody: '營運團隊將審核您的申請，並在需要時與您聯絡。', origin: '上車地點', destination: '目的地', recentVehicle: '車輛最近位置', addressesAvailable: '服務地址仍可查看。', driverMapHelp: '藍色標記顯示車輛最近位置，金色線條為預估行車路線。', routeMapHelp: '金色線條顯示上車地點與目的地之間的預估行車路線。', routeEyebrow: '服務行程', roadRoute: '行車路線', approxMinutes: '{distance} · 約 {minutes} 分鐘',
  mapRetryHelp: '請再試一次，或在 Google 地圖中查看行程。您的服務地址仍可查看。',
  driverLabel: '您的司機', vehicleLabel: '已指派車輛', capacityLabel: '可乘人數',
  driverPhotoAlt: '{name} 的照片', photoPending: '照片待更新', vehiclePending: '您的車輛尚待指派。',
  openGoogleMaps: '在 Google 地圖中開啟', fitRoute: '查看路線',
  contactDriver: '聯絡司機', contactUnavailable: '暫無聯絡電話', enRoute: '行程中', mapLegend: '圖例', inProgressMessage: '您的行程正在進行中。',
}

const zhCN: Catalog = {
  ...zhTW, language: '语言', executiveService: '尊享接送服务', loading: '正在加载您的服务信息…', loadErrorTitle: '无法加载您的服务', loadErrorBody: '请检查网络连接后重试。您的链接仍然有效。', retry: '重试', invalidTitle: '链接无效或已过期', invalidBody: '此跟踪链接已无法使用。如需帮助，请联系服务协调员。', live: '实时状态', connecting: '连接中', offline: '离线', privateLink: '此链接包含您接送行程的私人信息。', mapLoading: '正在加载路线地图…', serviceEyebrow: '您的尊享接送服务', hello: '您好，{name}', welcome: '欢迎使用您的接送服务', mergedLabel: '服务已合并', pendingLabel: '等待确认', confirmedLabel: '服务已确认', assignedLabel: '已指派司机', inProgressLabel: '服务进行中', completedLabel: '服务已完成', cancelledLabel: '服务已取消', noShowLabel: '服务未完成', information: '信息', serviceDetails: '服务详情', dateTime: '日期与时间', folio: '编号', passengers: '乘客', luggage: '行李', pieces: '{count} 件', notes: '备注', cancellationReason: '取消原因', assignedTeam: '服务团队', driverVehicle: '司机与车辆', verifiedDriver: '已指派并验证的司机', passengerCount: '{count} 位乘客', plate: '车牌', requestChange: '申请变更', requestChangeHint: '上车地点、目的地或说明', requestDisclaimer: '运营团队将审核您的申请；服务不会自动更改。', changeDescription: '变更说明', changePlaceholder: '例如：请到正门接我。', optional: '（选填）', newPickup: '新上车地点', newPickupPlaceholder: '新的上车地址', newDropoff: '新目的地', newDropoffPlaceholder: '新的目的地地址', sending: '发送中…', sendRequest: '提交申请', requestSent: '申请已提交', requestSentBody: '运营团队将审核您的申请，并在需要时与您联系。', origin: '上车地点', destination: '目的地', recentVehicle: '车辆最近位置', addressesAvailable: '服务地址仍可查看。', driverMapHelp: '蓝色标记显示车辆最近位置，金色线条为预计行车路线。', routeMapHelp: '金色线条显示上车地点与目的地之间的预计行车路线。', routeEyebrow: '服务行程', roadRoute: '行车路线', approxMinutes: '{distance} · 约 {minutes} 分钟',
  mapRetryHelp: '请重试，或在 Google 地图中查看行程。您的服务地址仍可查看。',
  driverLabel: '您的司机', vehicleLabel: '已指派车辆', capacityLabel: '可乘人数',
  driverPhotoAlt: '{name} 的照片', photoPending: '照片待更新', vehiclePending: '您的车辆尚待指派。',
  openGoogleMaps: '在 Google 地图中打开', fitRoute: '查看路线',
  contactDriver: '联系司机', contactUnavailable: '暂无联系电话', enRoute: '行程中', mapLegend: '图例', inProgressMessage: '您的行程正在进行中。',
}

const catalogs: Record<Locale, Catalog> = { 'es-MX': es, 'en-US': en, 'fr-FR': fr, 'de-DE': de, 'zh-TW': zhTW, 'zh-CN': zhCN }
const STORAGE_KEY = 'divoc.locale'

function normalize(value?: string | null): Locale | null {
  if (!value) return null
  const exact = locales.find(locale => locale.toLowerCase() === value.toLowerCase())
  if (exact) return exact
  const language = value.toLowerCase().split('-')[0]
  if (language === 'es') return 'es-MX'; if (language === 'en') return 'en-US'; if (language === 'fr') return 'fr-FR'; if (language === 'de') return 'de-DE'
  if (language === 'zh') return /tw|hk|hant/i.test(value) ? 'zh-TW' : 'zh-CN'
  return null
}

function initialLocale(): Locale {
  try { const stored = normalize(localStorage.getItem(STORAGE_KEY)); if (stored) return stored } catch { /* storage may be unavailable */ }
  const cookie = document.cookie.match(/(?:^|; )divoc_locale=([^;]+)/)?.[1]
  return normalize(cookie && decodeURIComponent(cookie)) ?? normalize(navigator.languages?.[0] ?? navigator.language) ?? 'es-MX'
}

interface I18nValue { locale: Locale; setLocale: (locale: Locale) => void; t: (key: MessageKey, values?: Record<string, string | number>) => string }
const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(initialLocale)
  useEffect(() => {
    document.documentElement.lang = locale
    try { localStorage.setItem(STORAGE_KEY, locale) } catch { /* storage may be unavailable */ }
    const sharedDomain = location.hostname === 'cdivoc.com' || location.hostname.endsWith('.cdivoc.com') ? '; Domain=.cdivoc.com' : ''
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `divoc_locale=${encodeURIComponent(locale)}; Max-Age=31536000; Path=/; SameSite=Lax${sharedDomain}${secure}`
  }, [locale])
  const value = useMemo<I18nValue>(() => ({ locale, setLocale, t: (key, values) => Object.entries(values ?? {}).reduce((text, [name, replacement]) => text.split(`{${name}}`).join(String(replacement)), catalogs[locale][key]) }), [locale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() { const value = useContext(I18nContext); if (!value) throw new Error('useI18n must be used within I18nProvider'); return value }
