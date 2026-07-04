import {
  PrismaClient,
  ReservationStatus,
  OperationalStatus,
  ReservationEventType,
  ReservationEventSource,
  ReservationChannel,
  DriverStatus,
  DriverModality,
  VehicleStatus,
  PaymentMethod,
  InvoiceStatus,
  UserRole,
  Prisma,
} from '@prisma/client'

const prisma = new PrismaClient()
const DEMO_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$Ef982imqmcxslhGHN2OH8g$d7QQ6li693ImtQgf+L3AruZ4iatTFygF1MEld/9NLVA'

async function main() {
  console.log('Seeding DIVOC demo data...')

  // Demo password for all portal users: DivocDemo2026!
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@divoc.mx' },
    update: {
      passwordHash: DEMO_PASSWORD_HASH,
      name: 'Admin DIVOC',
      role: UserRole.admin,
      active: true,
      clientId: null,
      driverId: null,
    },
    create: {
      email: 'admin@divoc.mx',
      passwordHash: DEMO_PASSWORD_HASH,
      name: 'Admin DIVOC',
      role: UserRole.admin,
      active: true,
    },
  })
  const adminId = adminUser.id

  // ---- SERVICE CATALOG ----
  console.log('  Service catalog...')
  await prisma.serviceCatalog.upsert({
    where: { slug: 'traslado-aeropuerto' },
    update: {},
    create: {
      slug: 'traslado-aeropuerto',
      name: 'Traslado al Aeropuerto',
      description: 'Servicio ejecutivo punto a punto hacia o desde el aeropuerto. Incluye monitoreo de vuelo y tiempo de espera sin costo adicional.',
      baseFare: 1800,
      order: 1,
      active: true,
    },
  })
  await prisma.serviceCatalog.upsert({
    where: { slug: 'servicio-ejecutivo-hora' },
    update: {},
    create: {
      slug: 'servicio-ejecutivo-hora',
      name: 'Servicio Ejecutivo por Hora',
      description: 'Chofer a disposición para diligencias, reuniones o traslados múltiples. Mínimo 2 horas.',
      baseFare: 950,
      order: 2,
      active: true,
    },
  })
  await prisma.serviceCatalog.upsert({
    where: { slug: 'tour-corporativo' },
    update: {},
    create: {
      slug: 'tour-corporativo',
      name: 'Tour Corporativo de Ciudad',
      description: 'Recorrido ejecutivo personalizado por la ciudad para ejecutivos visitantes o clientes especiales.',
      baseFare: 3200,
      order: 3,
      active: true,
    },
  })
  await prisma.serviceCatalog.upsert({
    where: { slug: 'traslado-eventos' },
    update: {},
    create: {
      slug: 'traslado-eventos',
      name: 'Traslado a Eventos Especiales',
      description: 'Servicio premium para bodas, galas y eventos corporativos. Decoración de vehículo disponible bajo solicitud.',
      baseFare: 4500,
      order: 4,
      active: true,
    },
  })

  // ---- CLIENTS ----
  console.log('  Clients...')
  const clientNorteno = await prisma.client.upsert({
    where: { rfc: 'GIN920315AB3' },
    update: {},
    create: {
      rfc: 'GIN920315AB3',
      name: 'Grupo Industrial Norteño S.A. de C.V.',
      commercialName: 'Grupo Norteño',
      address: 'Av. Constitución 1200, Monterrey, N.L.',
      phone: '+52 81 8888 1100',
      email: 'direccion@gruponorteno.com.mx',
      contactName: 'Lic. Fernando Ríos',
      contactRole: 'Director General',
      creditDays: 30,
      creditLimit: 120000,
      paymentTerms: 'Neto 30 días',
      active: true,
    },
  })
  const clientPacifico = await prisma.client.upsert({
    where: { rfc: 'DPA870910CD2' },
    update: {},
    create: {
      rfc: 'DPA870910CD2',
      name: 'Distribuidora del Pacífico S.A. de C.V.',
      commercialName: 'DistPacífico',
      address: 'Blvd. Ávila Camacho 450, Guadalajara, Jal.',
      phone: '+52 33 3777 2200',
      email: 'compras@distpacifico.mx',
      contactName: 'Ing. Mariana Solís',
      contactRole: 'Gerente de Compras',
      creditDays: 45,
      creditLimit: 80000,
      paymentTerms: 'Neto 45 días',
      active: true,
    },
  })
  const clientConsultores = await prisma.client.upsert({
    where: { rfc: 'CEN011204EF8' },
    update: {},
    create: {
      rfc: 'CEN011204EF8',
      name: 'Consultores Empresariales del Norte S.C.',
      commercialName: 'CEN Consultores',
      address: 'Torre Acero, piso 12, San Pedro Garza García, N.L.',
      phone: '+52 81 8222 5500',
      email: 'admin@cenconsultores.mx',
      contactName: 'Dr. Alejandro Vega',
      contactRole: 'Socio Director',
      creditDays: 30,
      creditLimit: 60000,
      paymentTerms: 'Neto 30 días',
      active: true,
    },
  })
  const clientTecno = await prisma.client.upsert({
    where: { rfc: 'TAM930401GH7' },
    update: {},
    create: {
      rfc: 'TAM930401GH7',
      name: 'Tecnologías Avanzadas de Monterrey S.A.',
      commercialName: 'TecAvanzada',
      address: 'Parque Industrial Stiva, Apodaca, N.L.',
      phone: '+52 81 8100 3300',
      email: 'cuentas@tecavanzada.com',
      contactName: 'Ing. Patricia Garza',
      contactRole: 'Coordinadora Administrativa',
      creditDays: 0,
      creditLimit: 30000,
      paymentTerms: 'Contado',
      active: true,
    },
  })

  await prisma.user.upsert({
    where: { email: 'juan@empresa-demo.com' },
    update: {
      passwordHash: DEMO_PASSWORD_HASH,
      name: 'Juan Empresa Demo',
      role: UserRole.client,
      active: true,
      clientId: clientNorteno.id,
      driverId: null,
    },
    create: {
      email: 'juan@empresa-demo.com',
      passwordHash: DEMO_PASSWORD_HASH,
      name: 'Juan Empresa Demo',
      role: UserRole.client,
      active: true,
      clientId: clientNorteno.id,
    },
  })

  // ---- DRIVERS ----
  console.log('  Drivers...')
  const driverCarlos = await prisma.driver.upsert({
    where: { license: 'NL-2019-CMD-001' },
    update: {},
    create: {
      name: 'Carlos Mendoza Reyes',
      phone: '+52 81 9911 2233',
      email: 'c.mendoza@divoc.mx',
      license: 'NL-2019-CMD-001',
      licenseExpiry: new Date('2027-06-30'),
      status: DriverStatus.available,
      modality: DriverModality.commission,
      commissionPct: 25,
      rating: 4.8,
      notes: 'Especialidad: traslados VIP y aeropuerto.',
    },
  })
  const driverRoberto = await prisma.driver.upsert({
    where: { license: 'NL-2018-RGS-002' },
    update: {},
    create: {
      name: 'Roberto García Salinas',
      phone: '+52 81 8855 6677',
      email: 'r.garcia@divoc.mx',
      license: 'NL-2018-RGS-002',
      licenseExpiry: new Date('2026-12-15'),
      status: DriverStatus.busy,
      modality: DriverModality.salary,
      baseSalary: 18000,
      rating: 4.6,
    },
  })
  const driverLuis = await prisma.driver.upsert({
    where: { license: 'NL-2021-LHM-003' },
    update: {},
    create: {
      name: 'Luis Hernández Mora',
      phone: '+52 81 7744 9900',
      email: 'l.hernandez@divoc.mx',
      license: 'NL-2021-LHM-003',
      licenseExpiry: new Date('2028-03-20'),
      status: DriverStatus.off_duty,
      modality: DriverModality.commission,
      commissionPct: 22,
      rating: 4.9,
      notes: 'Especialidad: grupos y tours corporativos.',
    },
  })
  const driverMiguel = await prisma.driver.upsert({
    where: { license: 'NL-2020-MAT-004' },
    update: {},
    create: {
      name: 'Miguel Ángel Torres Vega',
      phone: '+52 81 6633 8811',
      email: 'm.torres@divoc.mx',
      license: 'NL-2020-MAT-004',
      licenseExpiry: new Date('2027-09-10'),
      status: DriverStatus.available,
      modality: DriverModality.mixed,
      baseSalary: 10000,
      commissionPct: 12,
      rating: 4.7,
    },
  })

  await prisma.user.upsert({
    where: { email: 'carlos@divoc.mx' },
    update: {
      passwordHash: DEMO_PASSWORD_HASH,
      name: 'Carlos Mendoza',
      role: UserRole.driver,
      active: true,
      clientId: null,
      driverId: driverCarlos.id,
    },
    create: {
      email: 'carlos@divoc.mx',
      passwordHash: DEMO_PASSWORD_HASH,
      name: 'Carlos Mendoza',
      role: UserRole.driver,
      active: true,
      driverId: driverCarlos.id,
    },
  })

  // ---- VEHICLES ----
  console.log('  Vehicles...')
  const vehLincoln = await prisma.vehicle.upsert({
    where: { plate: 'ABC123MX' },
    update: {
      ownerName: 'Comercializadora DIVOC SA de CV',
      vehicleType: 'Sedan',
      oilType: 'Sintetico 5W30',
      aquacarClubAmount: 449,
      sentriStatus: 'pending',
    },
    create: {
      plate: 'ABC123MX',
      econNumber: 'DIV-001',
      ownerName: 'Comercializadora DIVOC SA de CV',
      vehicleType: 'Sedan',
      brand: 'Lincoln',
      model: 'Continental',
      year: 2023,
      color: 'Negro',
      capacity: 4,
      status: VehicleStatus.available,
      oilType: 'Sintetico 5W30',
      aquacarClubAmount: 449,
      sentriStatus: 'pending',
      insurance: { company: 'AXA', policy: 'AXA-MX-001234', expiry: '2027-01-31' },
      nextService: new Date('2026-09-01'),
    },
  })
  const vehSuburban = await prisma.vehicle.upsert({
    where: { plate: 'DEF456MX' },
    update: {
      ownerName: 'Comercializadora DIVOC SA de CV',
      vehicleType: 'Vagoneta',
      oilType: 'Sintetico 5W30',
      aquacarClubAmount: 449,
      sentriStatus: 'pending',
    },
    create: {
      plate: 'DEF456MX',
      econNumber: 'DIV-002',
      ownerName: 'Comercializadora DIVOC SA de CV',
      vehicleType: 'Vagoneta',
      brand: 'Chevrolet',
      model: 'Suburban',
      year: 2022,
      color: 'Negro',
      capacity: 7,
      status: VehicleStatus.in_service,
      oilType: 'Sintetico 5W30',
      aquacarClubAmount: 449,
      sentriStatus: 'pending',
      insurance: { company: 'GNP', policy: 'GNP-MX-005678', expiry: '2026-11-30' },
      nextService: new Date('2026-08-15'),
    },
  })
  const vehSprinter = await prisma.vehicle.upsert({
    where: { plate: 'GHI789MX' },
    update: {
      ownerName: 'Mercedes Benz Mobility Mexico S de RL de CV',
      vehicleType: 'Van',
      oilType: 'Sintetico 5W30',
      sentriStatus: 'pending',
    },
    create: {
      plate: 'GHI789MX',
      econNumber: 'DIV-003',
      ownerName: 'Mercedes Benz Mobility Mexico S de RL de CV',
      vehicleType: 'Van',
      brand: 'Mercedes-Benz',
      model: 'Sprinter 2500',
      year: 2021,
      color: 'Blanco Perla',
      capacity: 14,
      status: VehicleStatus.available,
      oilType: 'Sintetico 5W30',
      sentriStatus: 'pending',
      insurance: { company: 'Qualitas', policy: 'QUA-MX-009012', expiry: '2026-10-31' },
      nextService: new Date('2026-07-20'),
    },
  })
  const vehBMW = await prisma.vehicle.upsert({
    where: { plate: 'JKL012MX' },
    update: {
      ownerName: 'Contreras Alvarez Rosa Maria',
      vehicleType: 'Sedan',
      oilType: 'Sintetico 5W30',
      aquacarClubAmount: 449,
      sentriStatus: 'pending',
    },
    create: {
      plate: 'JKL012MX',
      econNumber: 'DIV-004',
      ownerName: 'Contreras Alvarez Rosa Maria',
      vehicleType: 'Sedan',
      brand: 'BMW',
      model: 'Serie 7 750i',
      year: 2023,
      color: 'Gris Carbón',
      capacity: 4,
      status: VehicleStatus.available,
      oilType: 'Sintetico 5W30',
      aquacarClubAmount: 449,
      sentriStatus: 'pending',
      insurance: { company: 'AXA', policy: 'AXA-MX-003456', expiry: '2027-03-31' },
      nextService: new Date('2026-12-01'),
    },
  })
  await prisma.vehicle.upsert({
    where: { plate: 'MNO345MX' },
    update: {
      ownerName: 'Toyota Financial Services Mexico SA de CV',
      vehicleType: 'Van',
      oilType: 'Sintetico 5W30',
      sentriStatus: 'pending',
    },
    create: {
      plate: 'MNO345MX',
      econNumber: 'DIV-005',
      ownerName: 'Toyota Financial Services Mexico SA de CV',
      vehicleType: 'Van',
      brand: 'Toyota',
      model: 'Hiace',
      year: 2022,
      color: 'Plateado',
      capacity: 10,
      status: VehicleStatus.maintenance,
      oilType: 'Sintetico 5W30',
      sentriStatus: 'pending',
      notes: 'En servicio de transmisión. Retorno estimado 2026-06-10.',
      insurance: { company: 'HDI', policy: 'HDI-MX-007890', expiry: '2026-09-30' },
    },
  })

  // ---- RESERVATIONS ----
  console.log('  Reservations...')
  const now = new Date()
  const h = (hrs: number) => new Date(now.getTime() + hrs * 60 * 60 * 1000)
  const d = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000)

  const reservationDefs = [
    // pending x2
    {
      folio: 'DIV-2026-001',
      clientId: clientNorteno.id,
      passengerName: 'Lic. Fernando Ríos',
      passengerPhone: '+52 81 8888 1100',
      pickup: 'Aeropuerto Internacional de Monterrey, Terminal A',
      dropoff: 'Av. Constitución 1200, Monterrey, N.L.',
      scheduledAt: d(2),
      passengers: 1,
      luggage: 2,
      status: ReservationStatus.pending,
      channel: ReservationChannel.web,
      createdById: adminId,
      notes: 'Vuelo AM-456 llegada 14:30. Tiempo de espera incluido.',
    },
    {
      folio: 'DIV-2026-002',
      clientId: clientPacifico.id,
      passengerName: 'Ing. Mariana Solís',
      passengerPhone: '+52 33 3777 2200',
      pickup: 'Hotel Camino Real, Monterrey',
      dropoff: 'Parque Industrial Stiva, Apodaca, N.L.',
      scheduledAt: d(3),
      passengers: 2,
      luggage: 0,
      status: ReservationStatus.pending,
      channel: ReservationChannel.whatsapp,
      createdById: adminId,
    },
    // confirmed x2
    {
      folio: 'DIV-2026-003',
      clientId: clientConsultores.id,
      passengerName: 'Dr. Alejandro Vega',
      passengerPhone: '+52 81 8222 5500',
      pickup: 'Torre Acero, San Pedro Garza García',
      dropoff: 'Aeropuerto Internacional de Monterrey',
      scheduledAt: d(1),
      passengers: 1,
      luggage: 1,
      status: ReservationStatus.confirmed,
      channel: ReservationChannel.phone,
      createdById: adminId,
      confirmedAt: h(-2),
    },
    {
      folio: 'DIV-2026-004',
      clientId: clientTecno.id,
      passengerName: 'Ing. Patricia Garza',
      passengerPhone: '+52 81 8100 3300',
      pickup: 'Parque Industrial Stiva, Apodaca',
      dropoff: 'Centro de Convenciones Cintermex, Monterrey',
      scheduledAt: h(4),
      passengers: 3,
      luggage: 0,
      status: ReservationStatus.confirmed,
      channel: ReservationChannel.email,
      createdById: adminId,
      confirmedAt: h(-1),
    },
    // assigned x2
    {
      folio: 'DIV-2026-005',
      clientId: clientNorteno.id,
      passengerName: 'Sr. Ricardo Morales',
      passengerPhone: '+52 81 9900 1122',
      pickup: 'Hotel Safi Royal Luxury Valle, Monterrey',
      dropoff: 'Plaza Fiesta San Agustín, Garza García',
      scheduledAt: h(2),
      passengers: 2,
      luggage: 0,
      status: ReservationStatus.assigned,
      channel: ReservationChannel.in_person,
      createdById: adminId,
      confirmedAt: h(-3),
      driverId: driverMiguel.id,
      vehicleId: vehLincoln.id,
    },
    {
      folio: 'DIV-2026-006',
      clientId: clientPacifico.id,
      passengerName: 'Sra. Claudia Espinoza',
      passengerPhone: '+52 81 7755 8899',
      pickup: 'Aeropuerto Internacional de Monterrey, Terminal B',
      dropoff: 'Hotel The Westin Santa Fe, Monterrey',
      scheduledAt: h(1),
      passengers: 1,
      luggage: 3,
      status: ReservationStatus.assigned,
      channel: ReservationChannel.web,
      createdById: adminId,
      confirmedAt: h(-4),
      driverId: driverCarlos.id,
      vehicleId: vehBMW.id,
    },
    // in_progress x1
    {
      folio: 'DIV-2026-007',
      clientId: clientConsultores.id,
      passengerName: 'Lic. Ana Beltrán',
      passengerPhone: '+52 81 8111 4455',
      pickup: 'Torre KOI, San Pedro Garza García',
      dropoff: 'Aeropuerto Internacional de Monterrey',
      scheduledAt: h(-0.5),
      passengers: 1,
      luggage: 2,
      status: ReservationStatus.in_progress,
      channel: ReservationChannel.phone,
      createdById: adminId,
      confirmedAt: h(-5),
      driverId: driverRoberto.id,
      vehicleId: vehSuburban.id,
      startedAt: h(-0.4),
    },
    // completed x4
    {
      folio: 'DIV-2026-008',
      clientId: clientNorteno.id,
      passengerName: 'Lic. Fernando Ríos',
      passengerPhone: '+52 81 8888 1100',
      pickup: 'Av. Constitución 1200, Monterrey',
      dropoff: 'Aeropuerto Internacional de Monterrey',
      scheduledAt: d(-2),
      passengers: 1,
      luggage: 1,
      status: ReservationStatus.completed,
      channel: ReservationChannel.phone,
      createdById: adminId,
      confirmedAt: new Date(d(-2).getTime() - 3 * 60 * 60 * 1000),
      driverId: driverCarlos.id,
      vehicleId: vehLincoln.id,
      startedAt: new Date(d(-2).getTime() + 10 * 60 * 1000),
      completedAt: new Date(d(-2).getTime() + 55 * 60 * 1000),
    },
    {
      folio: 'DIV-2026-009',
      clientId: clientPacifico.id,
      passengerName: 'Sr. Arturo Leal',
      passengerPhone: '+52 81 9988 7766',
      pickup: 'Centro de Convenciones Cintermex',
      dropoff: 'Hotel Fiesta Americana, Monterrey',
      scheduledAt: d(-3),
      passengers: 4,
      luggage: 2,
      status: ReservationStatus.completed,
      channel: ReservationChannel.whatsapp,
      createdById: adminId,
      confirmedAt: new Date(d(-3).getTime() - 2 * 60 * 60 * 1000),
      driverId: driverLuis.id,
      vehicleId: vehSprinter.id,
      startedAt: new Date(d(-3).getTime() + 5 * 60 * 1000),
      completedAt: new Date(d(-3).getTime() + 40 * 60 * 1000),
    },
    {
      folio: 'DIV-2026-010',
      clientId: clientConsultores.id,
      passengerName: 'Dr. Alejandro Vega',
      passengerPhone: '+52 81 8222 5500',
      pickup: 'Aeropuerto Internacional de Monterrey',
      dropoff: 'Torre Acero, San Pedro Garza García',
      scheduledAt: d(-5),
      passengers: 1,
      luggage: 1,
      status: ReservationStatus.completed,
      channel: ReservationChannel.email,
      createdById: adminId,
      confirmedAt: new Date(d(-5).getTime() - 4 * 60 * 60 * 1000),
      driverId: driverMiguel.id,
      vehicleId: vehBMW.id,
      startedAt: new Date(d(-5).getTime() + 5 * 60 * 1000),
      completedAt: new Date(d(-5).getTime() + 50 * 60 * 1000),
    },
    {
      folio: 'DIV-2026-011',
      clientId: clientTecno.id,
      passengerName: 'Ing. Patricia Garza',
      passengerPhone: '+52 81 8100 3300',
      pickup: 'Parque Industrial Stiva, Apodaca',
      dropoff: 'Aeropuerto Internacional de Monterrey',
      scheduledAt: d(-7),
      passengers: 2,
      luggage: 3,
      status: ReservationStatus.completed,
      channel: ReservationChannel.web,
      createdById: adminId,
      confirmedAt: new Date(d(-7).getTime() - 5 * 60 * 60 * 1000),
      driverId: driverCarlos.id,
      vehicleId: vehSuburban.id,
      startedAt: new Date(d(-7).getTime() + 8 * 60 * 1000),
      completedAt: new Date(d(-7).getTime() + 45 * 60 * 1000),
    },
    // cancelled x2
    {
      folio: 'DIV-2026-012',
      passengerName: 'Sr. Joaquín Garza',
      passengerPhone: '+52 81 7744 0011',
      pickup: 'Centro Comercial Galerías, Monterrey',
      dropoff: 'Hotel Krystal Grand, Monterrey',
      scheduledAt: d(-1),
      passengers: 1,
      luggage: 0,
      status: ReservationStatus.cancelled,
      channel: ReservationChannel.web,
      createdById: adminId,
      cancelledAt: new Date(d(-1).getTime() - 60 * 60 * 1000),
      cancellationReason: 'Cliente canceló por cambio de planes.',
    },
    {
      folio: 'DIV-2026-013',
      clientId: clientNorteno.id,
      passengerName: 'Sra. Mónica Ríos',
      passengerPhone: '+52 81 9900 5544',
      pickup: 'Torre Líderes, Santa Catarina, N.L.',
      dropoff: 'Aeropuerto Internacional de Monterrey',
      scheduledAt: d(-4),
      passengers: 1,
      luggage: 2,
      status: ReservationStatus.cancelled,
      channel: ReservationChannel.whatsapp,
      createdById: adminId,
      cancelledAt: new Date(d(-4).getTime() - 2 * 60 * 60 * 1000),
      cancellationReason: 'Vuelo reprogramado por aerolínea.',
    },
    // no_show x1
    {
      folio: 'DIV-2026-014',
      passengerName: 'Sr. Ernesto Sánchez',
      passengerPhone: '+52 81 6655 4433',
      pickup: 'Hotel Novotel, Monterrey',
      dropoff: 'Parque Fundidora, Monterrey',
      scheduledAt: d(-6),
      passengers: 1,
      luggage: 0,
      status: ReservationStatus.no_show,
      channel: ReservationChannel.phone,
      createdById: adminId,
      confirmedAt: new Date(d(-6).getTime() - 3 * 60 * 60 * 1000),
      driverId: driverMiguel.id,
      vehicleId: vehLincoln.id,
      cancelledAt: new Date(d(-6).getTime() + 30 * 60 * 1000),
      cancellationReason: 'Pasajero no se presentó después de 30 minutos de espera.',
    },
  ] satisfies Prisma.ReservationUncheckedCreateInput[]

  const reservationMap: Record<string, string> = {}
  for (const data of reservationDefs) {
    const operationalStatus =
      data.status === ReservationStatus.assigned ? OperationalStatus.assigned
      : data.status === ReservationStatus.in_progress ? OperationalStatus.in_transit
      : data.status === ReservationStatus.completed ? OperationalStatus.completed
      : data.status === ReservationStatus.cancelled || data.status === ReservationStatus.no_show
        ? OperationalStatus.cancelled
        : undefined
    const reservationData = { ...data, operationalStatus }
    const r = await prisma.reservation.upsert({
      where: { folio: data.folio },
      update: reservationData,
      create: reservationData,
    })
    reservationMap[data.folio] = r.id
    const createdEvent = await prisma.reservationEvent.findFirst({
      where: { reservationId: r.id, type: ReservationEventType.service_created },
      select: { id: true },
    })
    if (!createdEvent) {
      await prisma.reservationEvent.create({
        data: {
          reservationId: r.id,
          type: ReservationEventType.service_created,
          source: ReservationEventSource.system,
          newValue: data.status,
          metadata: { seeded: true },
          createdAt: r.createdAt,
        },
      })
    }
  }
  console.log(`  ${Object.keys(reservationMap).length} reservations seeded`)

  // ---- SERVICES (viajes completados) ----
  console.log('  Services...')
  const serviceData = [
    { folio: 'DIV-2026-008', fare: 1800, tip: 200, total: 2000, method: PaymentMethod.transfer },
    { folio: 'DIV-2026-009', fare: 3200, tip: 0,   total: 3200, method: PaymentMethod.credit },
    { folio: 'DIV-2026-010', fare: 1800, tip: 300, total: 2100, method: PaymentMethod.card_zettle },
    { folio: 'DIV-2026-011', fare: 1800, tip: 150, total: 1950, method: PaymentMethod.transfer },
  ]
  let odometer = 42000
  for (const { folio, fare, tip, total, method } of serviceData) {
    const reservationId = reservationMap[folio]
    if (!reservationId) continue
    const existing = await prisma.service.findUnique({ where: { reservationId } })
    if (!existing) {
      await prisma.service.create({
        data: {
          reservationId,
          startOdometer: odometer,
          endOdometer: odometer + 38,
          fare,
          tip,
          total,
          paymentMethod: method,
          paidAt: new Date(),
          notes: 'Servicio completado sin incidencias.',
        },
      })
    }
    odometer += 38
  }

  // ---- INVOICES ----
  console.log('  Invoices...')
  await prisma.invoice.upsert({
    where: { folio: 'FACT-2026-001' },
    update: {},
    create: {
      folio: 'FACT-2026-001',
      clientId: clientNorteno.id,
      amount: 14400,
      amountPaid: 0,
      currency: 'MXN',
      issuedAt: d(-15),
      dueAt: d(15),
      status: InvoiceStatus.emitted,
      notes: 'Servicios ejecutivos mayo 2026 — 8 traslados.',
    },
  })
  await prisma.invoice.upsert({
    where: { folio: 'FACT-2026-002' },
    update: {},
    create: {
      folio: 'FACT-2026-002',
      clientId: clientPacifico.id,
      amount: 9500,
      amountPaid: 0,
      currency: 'MXN',
      issuedAt: d(-50),
      dueAt: d(-5),
      status: InvoiceStatus.overdue,
      notes: 'Servicios ejecutivos abril 2026 — 5 traslados.',
    },
  })
  await prisma.invoice.upsert({
    where: { folio: 'FACT-2026-003' },
    update: {},
    create: {
      folio: 'FACT-2026-003',
      clientId: clientConsultores.id,
      amount: 28800,
      amountPaid: 28800,
      currency: 'MXN',
      issuedAt: d(-45),
      dueAt: d(-15),
      status: InvoiceStatus.paid,
      notes: 'Servicios Q1 2026 — 16 traslados. Liquidada.',
    },
  })

  console.log('Seed complete.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
