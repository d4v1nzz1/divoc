/**
 * Controlled transfer of real client and driver master data between DIVOC databases.
 *
 * Export (source database):
 *   pnpm --filter @divoc/db master-data:export > master-data.json
 *
 * Validate without writing (target database):
 *   pnpm --filter @divoc/db master-data:import < master-data.json
 *
 * Apply (target database, only after a verified backup):
 *   pnpm --filter @divoc/db master-data:import:apply < master-data.json
 *
 * The payload contains password hashes. Transfer it through a protected pipe and do
 * not commit it or retain it on disk. Client users are always deactivated on import
 * because the development roster uses temporary credentials; driver users retain
 * their source status. Vehicles and operational/financial records are intentionally
 * outside this tool's scope.
 */
import {
  AuditAction,
  DriverModality,
  DriverStatus,
  Prisma,
  PrismaClient,
  RateServiceType,
  RateVehicleClass,
  UserRole,
} from '@prisma/client'

const prisma = new PrismaClient()

const PAYLOAD_VERSION = 1
const DEMO_CLIENT_RFCS = new Set([
  'ABC010101XYZ',
  'CEN011204EF8',
  'DPA870910CD2',
  'EMP800101AAA',
  'TAM930401GH7',
])
const DEMO_USER_EMAILS = new Set(['juan@empresa-demo.com'])

interface RateGroupRow {
  id: string
  name: string
  notes: string | null
}

interface TariffRateRow {
  id: string
  rateGroupId: string
  vehicleClass: RateVehicleClass
  serviceType: RateServiceType
  currency: string
  amount: string
}

interface ClientRow {
  id: string
  rfc: string
  name: string
  commercialName: string | null
  address: string | null
  phone: string | null
  email: string | null
  contactName: string | null
  contactRole: string | null
  apContactName: string | null
  apContactPhone: string | null
  apContactEmail: string | null
  apContactRole: string | null
  apContactArea: string | null
  apNotes: string | null
  invoiceRecipient: string | null
  invoiceAuthorizer: string | null
  invoicePayer: string | null
  receptionDays: number | null
  creditDays: number
  creditLimit: string | null
  paymentTerms: string | null
  tipAllowed: boolean
  active: boolean
  rateGroupId: string | null
}

interface DriverRow {
  id: string
  name: string
  phone: string | null
  email: string | null
  license: string
  licenseExpiry: string | null
  documents: Prisma.JsonValue | null
  status: DriverStatus
  modality: DriverModality
  commissionPct: string | null
  baseSalary: string | null
  rating: string | null
  notes: string | null
}

interface UserRow {
  email: string
  passwordHash: string
  name: string
  role: UserRole
  active: boolean
  clientId: string | null
  driverId: string | null
}

interface PassengerRow {
  id: string
  name: string
  phone: string | null
  email: string | null
  clientId: string
  frequent: boolean
  active: boolean
  position: string | null
  department: string | null
  documentType: 'ine' | 'passport' | 'drivers_license' | 'visa' | 'other' | null
  documentNumber: string | null
  nationality: string | null
  costCenter: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
  notes: string | null
}

interface MasterDataPayload {
  version: number
  exportedAt: string
  rateGroups: RateGroupRow[]
  tariffRates: TariffRateRow[]
  clients: ClientRow[]
  drivers: DriverRow[]
  users: UserRow[]
  passengers: PassengerRow[]
}

function decimal(value: Prisma.Decimal | null): string | null {
  return value?.toString() ?? null
}

async function exportMasterData(): Promise<void> {
  const clients = await prisma.client.findMany({
    where: { active: true, rfc: { notIn: [...DEMO_CLIENT_RFCS] } },
    orderBy: { name: 'asc' },
  })
  const clientIds = clients.map(client => client.id)
  const rateGroupIds = [...new Set(clients.flatMap(client => client.rateGroupId ? [client.rateGroupId] : []))]

  const [rateGroups, tariffRates, drivers, users, passengers] = await Promise.all([
    prisma.rateGroup.findMany({ where: { id: { in: rateGroupIds } }, orderBy: { name: 'asc' } }),
    prisma.tariffRate.findMany({ where: { rateGroupId: { in: rateGroupIds } } }),
    prisma.driver.findMany({
      where: { userAccount: { is: { role: UserRole.driver, active: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.user.findMany({
      where: {
        active: true,
        email: { notIn: [...DEMO_USER_EMAILS] },
        OR: [
          { role: UserRole.client, clientId: { in: clientIds } },
          { role: UserRole.driver, driverId: { not: null } },
        ],
      },
      orderBy: { email: 'asc' },
    }),
    prisma.passenger.findMany({
      where: { clientId: { in: clientIds } },
      orderBy: { name: 'asc' },
    }),
  ])

  const driverIds = new Set(drivers.map(driver => driver.id))
  const payload: MasterDataPayload = {
    version: PAYLOAD_VERSION,
    exportedAt: new Date().toISOString(),
    rateGroups: rateGroups.map(({ id, name, notes }) => ({ id, name, notes })),
    tariffRates: tariffRates.map(rate => ({
      id: rate.id,
      rateGroupId: rate.rateGroupId,
      vehicleClass: rate.vehicleClass,
      serviceType: rate.serviceType,
      currency: rate.currency,
      amount: rate.amount.toString(),
    })),
    clients: clients.map(client => ({
      id: client.id,
      rfc: client.rfc,
      name: client.name,
      commercialName: client.commercialName,
      address: client.address,
      phone: client.phone,
      email: client.email,
      contactName: client.contactName,
      contactRole: client.contactRole,
      apContactName: client.apContactName,
      apContactPhone: client.apContactPhone,
      apContactEmail: client.apContactEmail,
      apContactRole: client.apContactRole,
      apContactArea: client.apContactArea,
      apNotes: client.apNotes,
      invoiceRecipient: client.invoiceRecipient,
      invoiceAuthorizer: client.invoiceAuthorizer,
      invoicePayer: client.invoicePayer,
      receptionDays: client.receptionDays,
      creditDays: client.creditDays,
      creditLimit: decimal(client.creditLimit),
      paymentTerms: client.paymentTerms,
      tipAllowed: client.tipAllowed,
      active: client.active,
      rateGroupId: client.rateGroupId,
    })),
    drivers: drivers.map(driver => ({
      id: driver.id,
      name: driver.name,
      phone: driver.phone,
      email: driver.email,
      license: driver.license,
      licenseExpiry: driver.licenseExpiry?.toISOString() ?? null,
      documents: driver.documents,
      status: driver.status,
      modality: driver.modality,
      commissionPct: decimal(driver.commissionPct),
      baseSalary: decimal(driver.baseSalary),
      rating: decimal(driver.rating),
      notes: driver.notes,
    })),
    users: users
      .filter(user => user.role === UserRole.client || (user.driverId !== null && driverIds.has(user.driverId)))
      .map(user => ({
        email: user.email,
        passwordHash: user.passwordHash,
        name: user.name,
        role: user.role,
        active: user.active,
        clientId: user.clientId,
        driverId: user.driverId,
      })),
    passengers: passengers.flatMap(passenger => passenger.clientId ? [{
      id: passenger.id,
      name: passenger.name,
      phone: passenger.phone,
      email: passenger.email,
      clientId: passenger.clientId,
      frequent: passenger.frequent,
      active: passenger.active,
      position: passenger.position,
      department: passenger.department,
      documentType: passenger.documentType,
      documentNumber: passenger.documentNumber,
      nationality: passenger.nationality,
      costCenter: passenger.costCenter,
      emergencyContactName: passenger.emergencyContactName,
      emergencyContactPhone: passenger.emergencyContactPhone,
      notes: passenger.notes,
    }] : []),
  }

  process.stderr.write(
    `Export ready: ${payload.drivers.length} drivers, ${payload.clients.length} clients, `
    + `${payload.users.length} portal users, ${payload.passengers.length} passengers, `
    + `${payload.tariffRates.length} tariff rates. Vehicles: 0.\n`,
  )
  process.stdout.write(`${JSON.stringify(payload)}\n`)
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}

function parsePayload(raw: string): MasterDataPayload {
  const parsed = JSON.parse(raw) as Partial<MasterDataPayload>
  if (parsed.version !== PAYLOAD_VERSION) throw new Error(`Unsupported payload version: ${parsed.version}`)
  for (const key of ['rateGroups', 'tariffRates', 'clients', 'drivers', 'users', 'passengers'] as const) {
    if (!Array.isArray(parsed[key])) throw new Error(`Invalid payload: ${key} must be an array`)
  }
  return parsed as MasterDataPayload
}

async function validateTarget(payload: MasterDataPayload): Promise<void> {
  const targetUsers = await prisma.user.findMany({
    where: { email: { in: payload.users.map(user => user.email) } },
    select: { email: true, role: true },
  })
  const expectedRoles = new Map(payload.users.map(user => [user.email, user.role]))
  const roleConflicts = targetUsers.filter(user => expectedRoles.get(user.email) !== user.role)
  if (roleConflicts.length > 0) {
    throw new Error(`Role conflict for existing target users: ${roleConflicts.map(user => user.email).join(', ')}`)
  }

  const linkedDriverUsers = payload.users.filter(user => user.role === UserRole.driver && user.driverId)
  const linkedClientUsers = payload.users.filter(user => user.role === UserRole.client && user.clientId)
  if (linkedDriverUsers.length !== payload.drivers.length) {
    throw new Error(`Expected one active portal user per driver; found ${linkedDriverUsers.length} for ${payload.drivers.length} drivers`)
  }
  if (new Set(payload.clients.map(client => client.rfc)).size !== payload.clients.length) {
    throw new Error('Duplicate RFC in payload')
  }
  if (new Set(payload.drivers.map(driver => driver.license)).size !== payload.drivers.length) {
    throw new Error('Duplicate driver license in payload')
  }
  if (payload.clients.some(client => DEMO_CLIENT_RFCS.has(client.rfc))) {
    throw new Error('Payload contains a known demo client')
  }
  if (payload.users.some(user => DEMO_USER_EMAILS.has(user.email))) {
    throw new Error('Payload contains a known demo user')
  }

  process.stderr.write(
    `Validated: ${payload.drivers.length} drivers, ${payload.clients.length} clients, `
    + `${linkedClientUsers.length} client users, ${payload.passengers.length} passengers, `
    + `${payload.tariffRates.length} tariff rates. Vehicles: 0.\n`,
  )
}

async function importMasterData(apply: boolean): Promise<void> {
  const payload = parsePayload(await readStdin())
  await validateTarget(payload)
  if (!apply) {
    process.stderr.write('Dry run complete. Re-run with the apply command after verifying a production backup.\n')
    return
  }

  await prisma.$transaction(async tx => {
    const rateGroupMap = new Map<string, string>()
    for (const group of payload.rateGroups) {
      const target = await tx.rateGroup.upsert({
        where: { name: group.name },
        update: { notes: group.notes },
        create: { name: group.name, notes: group.notes },
      })
      rateGroupMap.set(group.id, target.id)
    }

    for (const rate of payload.tariffRates) {
      const rateGroupId = rateGroupMap.get(rate.rateGroupId)
      if (!rateGroupId) throw new Error(`Missing rate group mapping for tariff ${rate.id}`)
      await tx.tariffRate.upsert({
        where: {
          rateGroupId_vehicleClass_serviceType_currency: {
            rateGroupId,
            vehicleClass: rate.vehicleClass,
            serviceType: rate.serviceType,
            currency: rate.currency,
          },
        },
        update: { amount: new Prisma.Decimal(rate.amount) },
        create: {
          rateGroupId,
          vehicleClass: rate.vehicleClass,
          serviceType: rate.serviceType,
          currency: rate.currency,
          amount: new Prisma.Decimal(rate.amount),
        },
      })
    }

    const clientMap = new Map<string, string>()
    for (const client of payload.clients) {
      const data = {
        name: client.name,
        commercialName: client.commercialName,
        address: client.address,
        phone: client.phone,
        email: client.email,
        contactName: client.contactName,
        contactRole: client.contactRole,
        apContactName: client.apContactName,
        apContactPhone: client.apContactPhone,
        apContactEmail: client.apContactEmail,
        apContactRole: client.apContactRole,
        apContactArea: client.apContactArea,
        apNotes: client.apNotes,
        invoiceRecipient: client.invoiceRecipient,
        invoiceAuthorizer: client.invoiceAuthorizer,
        invoicePayer: client.invoicePayer,
        receptionDays: client.receptionDays,
        creditDays: client.creditDays,
        creditLimit: client.creditLimit === null ? null : new Prisma.Decimal(client.creditLimit),
        paymentTerms: client.paymentTerms,
        tipAllowed: client.tipAllowed,
        active: client.active,
        rateGroupId: client.rateGroupId ? rateGroupMap.get(client.rateGroupId) ?? null : null,
      }
      const target = await tx.client.upsert({
        where: { rfc: client.rfc },
        update: data,
        create: { rfc: client.rfc, ...data },
      })
      clientMap.set(client.id, target.id)
    }

    const driverMap = new Map<string, string>()
    for (const driver of payload.drivers) {
      const data = {
        name: driver.name,
        phone: driver.phone,
        email: driver.email,
        licenseExpiry: driver.licenseExpiry ? new Date(driver.licenseExpiry) : null,
        documents: driver.documents === null ? Prisma.JsonNull : driver.documents,
        status: driver.status,
        modality: driver.modality,
        commissionPct: driver.commissionPct === null ? null : new Prisma.Decimal(driver.commissionPct),
        baseSalary: driver.baseSalary === null ? null : new Prisma.Decimal(driver.baseSalary),
        rating: driver.rating === null ? null : new Prisma.Decimal(driver.rating),
        notes: driver.notes,
      }
      const target = await tx.driver.upsert({
        where: { license: driver.license },
        update: data,
        create: { license: driver.license, ...data },
      })
      driverMap.set(driver.id, target.id)
    }

    for (const user of payload.users) {
      const clientId = user.clientId ? clientMap.get(user.clientId) ?? null : null
      const driverId = user.driverId ? driverMap.get(user.driverId) ?? null : null
      const active = user.role === UserRole.client ? false : user.active
      await tx.user.upsert({
        where: { email: user.email },
        update: {
          passwordHash: user.passwordHash,
          name: user.name,
          role: user.role,
          active,
          clientId,
          driverId,
        },
        create: {
          email: user.email,
          passwordHash: user.passwordHash,
          name: user.name,
          role: user.role,
          active,
          clientId,
          driverId,
        },
      })
    }

    for (const passenger of payload.passengers) {
      const clientId = clientMap.get(passenger.clientId)
      if (!clientId) throw new Error(`Missing client mapping for passenger ${passenger.id}`)
      const data = {
        name: passenger.name,
        phone: passenger.phone,
        email: passenger.email,
        clientId,
        frequent: passenger.frequent,
        active: passenger.active,
        position: passenger.position,
        department: passenger.department,
        documentType: passenger.documentType,
        documentNumber: passenger.documentNumber,
        nationality: passenger.nationality,
        costCenter: passenger.costCenter,
        emergencyContactName: passenger.emergencyContactName,
        emergencyContactPhone: passenger.emergencyContactPhone,
        notes: passenger.notes,
      }
      await tx.passenger.upsert({ where: { id: passenger.id }, update: data, create: { id: passenger.id, ...data } })
    }

    await tx.auditLog.create({
      data: {
        action: AuditAction.CREATE,
        resource: 'master_data_import',
        payload: {
          sourceExportedAt: payload.exportedAt,
          clients: payload.clients.length,
          drivers: payload.drivers.length,
          users: payload.users.length,
          clientUsersActivated: 0,
          passengers: payload.passengers.length,
          rateGroups: payload.rateGroups.length,
          tariffRates: payload.tariffRates.length,
          vehicles: 0,
        },
      },
    })
  })

  process.stderr.write('Master data import committed successfully.\n')
}

async function main(): Promise<void> {
  const [command, flag] = process.argv.slice(2)
  if (command === 'export') return exportMasterData()
  if (command === 'import') return importMasterData(flag === '--apply')
  throw new Error('Usage: sync-master-data.ts export | import [--apply]')
}

main()
  .catch(error => {
    process.stderr.write(`Master data sync failed: ${(error as Error).message}\n`)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
