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
 * their source status. Only the approved VIN allowlist is retained for vehicles.
 * Operational/financial records and passengers are intentionally outside this tool's
 * scope.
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
  VehicleSentriStatus,
  VehicleStatus,
  VatRate,
  ClientContractType,
} from '@prisma/client'

const prisma = new PrismaClient()

const PAYLOAD_VERSION = 2
const DEMO_CLIENT_RFCS = new Set([
  'ABC010101XYZ',
  'CEN011204EF8',
  'DPA870910CD2',
  'EMP800101AAA',
  'TAM930401GH7',
])
const DEMO_USER_EMAILS = new Set(['juan@empresa-demo.com'])
const APPROVED_STAFF_EMAILS = [
  'jesparza@cdivoc.com',
  'mpineda@cdivoc.com',
  'bguzman@cdivoc.com',
  'coordinador@cdivoc.com',
  'reservaciones@cdivoc.com',
  'contabilidad@cdivoc.com',
  'administracion@cdivoc.com',
  '6571015307@drivers.cdivoc.mx',
  '6571015301@drivers.cdivoc.mx',
  '6571010480@drivers.cdivoc.mx',
  '6571010531@drivers.cdivoc.mx',
  '6571015306@drivers.cdivoc.mx',
  '6571015092@drivers.cdivoc.mx',
  '6571010522@drivers.cdivoc.mx',
  '6571014986@drivers.cdivoc.mx',
  '6571015308@drivers.cdivoc.mx',
  '6571014988@drivers.cdivoc.mx',
  '6571015305@drivers.cdivoc.mx',
] as const
const APPROVED_VINS = [
  '3KPF54AD5ME294531',
  '3N1AB8AE0PY304794',
  '58AC11D14PU010430',
  '3N8CP5HE3JL485944',
  '1GNSK8KD6MR337234',
  '1GNSK8KL3PR535734',
  '1GNSK9KLXPR536420',
  '3N8AP6HE8SL347704',
  'JTFJM9CP3N6004951',
  'JTFJM9CP9P6005878',
  'W1Y3FBFZ8RP619037',
  'W1Y5KD3Z8RP625425',
  '1GNSC8KC5GR266956',
  '3C6SRADT9PG572562',
] as const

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
  vatRate: VatRate
  contractType: ClientContractType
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

interface VehicleRow {
  id: string
  plate: string
  econNumber: string | null
  ownerName: string | null
  vehicleType: string | null
  brand: string
  model: string
  year: number
  color: string | null
  capacity: number
  vin: string
  insurance: Prisma.JsonValue | null
  oilType: string | null
  aquacarClubAmount: string | null
  sentriStatus: VehicleSentriStatus
  status: VehicleStatus
  notes: string | null
  lastService: string | null
  nextService: string | null
  pettyCashBalance: string | null
}

interface MasterDataPayload {
  version: number
  exportedAt: string
  rateGroups: RateGroupRow[]
  tariffRates: TariffRateRow[]
  clients: ClientRow[]
  drivers: DriverRow[]
  users: UserRow[]
  vehicles: VehicleRow[]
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

  const [rateGroups, tariffRates, drivers, users, vehicles] = await Promise.all([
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
          { email: { in: [...APPROVED_STAFF_EMAILS] } },
        ],
      },
      orderBy: { email: 'asc' },
    }),
    prisma.vehicle.findMany({
      where: { vin: { in: [...APPROVED_VINS] } },
      orderBy: [{ brand: 'asc' }, { model: 'asc' }],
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
      vatRate: client.vatRate,
      contractType: client.contractType,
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
      .filter(user => user.role !== UserRole.driver || user.driverId === null || driverIds.has(user.driverId))
      .map(user => ({
        email: user.email,
        passwordHash: user.passwordHash,
        name: user.name,
        role: user.role,
        active: user.active,
        clientId: user.clientId,
        driverId: user.driverId,
      })),
    vehicles: vehicles.flatMap(vehicle => vehicle.vin ? [{
      id: vehicle.id,
      plate: vehicle.plate,
      econNumber: vehicle.econNumber,
      ownerName: vehicle.ownerName,
      vehicleType: vehicle.vehicleType,
      brand: vehicle.brand,
      model: vehicle.model,
      year: vehicle.year,
      color: vehicle.color,
      capacity: vehicle.capacity,
      vin: vehicle.vin,
      insurance: vehicle.insurance,
      oilType: vehicle.oilType,
      aquacarClubAmount: decimal(vehicle.aquacarClubAmount),
      sentriStatus: vehicle.sentriStatus,
      status: vehicle.status,
      notes: vehicle.notes,
      lastService: vehicle.lastService?.toISOString() ?? null,
      nextService: vehicle.nextService?.toISOString() ?? null,
      pettyCashBalance: decimal(vehicle.pettyCashBalance),
    }] : []),
  }

  process.stderr.write(
    `Export ready: ${payload.drivers.length} drivers, ${payload.clients.length} clients, `
    + `${payload.users.length} portal users, 0 passengers, ${payload.tariffRates.length} tariff rates, `
    + `${payload.vehicles.length}/${APPROVED_VINS.length} approved vehicles found in source.\n`,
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
  for (const key of ['rateGroups', 'tariffRates', 'clients', 'drivers', 'users', 'vehicles'] as const) {
    if (!Array.isArray(parsed[key])) throw new Error(`Invalid payload: ${key} must be an array`)
  }
  return parsed as MasterDataPayload
}

async function validateTarget(payload: MasterDataPayload, allowMissingVehicles: boolean): Promise<void> {
  const [targetUsers, targetApprovedVehicles] = await Promise.all([
    prisma.user.findMany({
      where: { email: { in: payload.users.map(user => user.email) } },
      select: { email: true, role: true },
    }),
    prisma.vehicle.findMany({
      where: { vin: { in: [...APPROVED_VINS] } },
      select: { vin: true },
    }),
  ])
  const expectedRoles = new Map(payload.users.map(user => [user.email, user.role]))
  const roleConflicts = targetUsers.filter(user => expectedRoles.get(user.email) !== user.role)
  if (roleConflicts.length > 0) {
    throw new Error(`Role conflict for existing target users: ${roleConflicts.map(user => user.email).join(', ')}`)
  }

  const linkedDriverUsers = payload.users.filter(user => user.role === UserRole.driver && user.driverId)
  const linkedClientUsers = payload.users.filter(user => user.role === UserRole.client && user.clientId)
  const staffCounts = {
    admin: payload.users.filter(user => user.role === UserRole.admin).length,
    ops: payload.users.filter(user => user.role === UserRole.ops).length,
    driver: payload.users.filter(user => user.role === UserRole.driver).length,
  }
  if (staffCounts.admin !== 3 || staffCounts.ops !== 4 || staffCounts.driver !== 11) {
    throw new Error(
      `Credential roster mismatch: expected 3 admin, 4 ops and 11 driver users; found `
      + `${staffCounts.admin} admin, ${staffCounts.ops} ops and ${staffCounts.driver} driver users`,
    )
  }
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
  const payloadVins = new Set(payload.vehicles.map(vehicle => vehicle.vin))
  if (payloadVins.size !== payload.vehicles.length) throw new Error('Duplicate vehicle VIN in payload')
  const approvedVinSet = new Set<string>(APPROVED_VINS)
  const unexpectedVins = [...payloadVins].filter(vin => !approvedVinSet.has(vin))
  if (unexpectedVins.length > 0) throw new Error(`Payload contains unapproved VINs: ${unexpectedVins.join(', ')}`)
  const availableVins = new Set([
    ...payloadVins,
    ...targetApprovedVehicles.flatMap(vehicle => vehicle.vin ? [vehicle.vin] : []),
  ])
  const missingVins = APPROVED_VINS.filter(vin => !availableVins.has(vin))
  if (missingVins.length > 0 && !allowMissingVehicles) {
    throw new Error(
      `Approved vehicles missing from both source and target: ${missingVins.join(', ')}. `
      + 'No vehicle cleanup was performed.',
    )
  }
  if (missingVins.length > 0) {
    process.stderr.write(`Approved vehicles deferred for manual entry: ${missingVins.join(', ')}.\n`)
  }

  process.stderr.write(
    `Validated: ${payload.drivers.length} drivers, ${payload.clients.length} clients, `
    + `${staffCounts.admin} admin, ${staffCounts.ops} ops, ${staffCounts.driver} driver accounts, `
    + `${linkedClientUsers.length} inactive client users, 0 passengers, `
    + `${payload.tariffRates.length} tariff rates and ${availableVins.size}/${APPROVED_VINS.length} approved vehicles.\n`,
  )
}

async function importMasterData(apply: boolean, allowMissingVehicles: boolean): Promise<void> {
  const payload = parsePayload(await readStdin())
  await validateTarget(payload, allowMissingVehicles)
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
        vatRate: client.vatRate,
        contractType: client.contractType,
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

    for (const vehicle of payload.vehicles) {
      const data = {
        plate: vehicle.plate,
        econNumber: vehicle.econNumber,
        ownerName: vehicle.ownerName,
        vehicleType: vehicle.vehicleType,
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year,
        color: vehicle.color,
        capacity: vehicle.capacity,
        insurance: vehicle.insurance === null ? Prisma.JsonNull : vehicle.insurance,
        oilType: vehicle.oilType,
        aquacarClubAmount: vehicle.aquacarClubAmount === null ? null : new Prisma.Decimal(vehicle.aquacarClubAmount),
        sentriStatus: vehicle.sentriStatus,
        status: vehicle.status,
        notes: vehicle.notes,
        lastService: vehicle.lastService ? new Date(vehicle.lastService) : null,
        nextService: vehicle.nextService ? new Date(vehicle.nextService) : null,
        pettyCashBalance: vehicle.pettyCashBalance === null ? null : new Prisma.Decimal(vehicle.pettyCashBalance),
      }
      await tx.vehicle.upsert({
        where: { vin: vehicle.vin },
        update: data,
        create: { vin: vehicle.vin, ...data },
      })
    }

    const unapprovedVehicles = await tx.vehicle.findMany({
      where: { OR: [{ vin: null }, { vin: { notIn: [...APPROVED_VINS] } }] },
      select: { id: true, plate: true },
    })
    const unapprovedIds = unapprovedVehicles.map(vehicle => vehicle.id)
    if (unapprovedIds.length > 0) {
      const [expenses, fuelLogs, accountingEntries] = await Promise.all([
        tx.vehicleExpense.count({ where: { vehicleId: { in: unapprovedIds } } }),
        tx.fuelLog.count({ where: { vehicleId: { in: unapprovedIds } } }),
        tx.accountingEntry.count({ where: { vehicleId: { in: unapprovedIds } } }),
      ])
      if (expenses + fuelLogs + accountingEntries > 0) {
        throw new Error(
          `Cannot delete unapproved vehicles with financial history: `
          + `${expenses} expenses, ${fuelLogs} fuel logs, ${accountingEntries} accounting entries`,
        )
      }
      await tx.patrimonialRecord.deleteMany({ where: { vehicleId: { in: unapprovedIds } } })
      await tx.vehicle.deleteMany({ where: { id: { in: unapprovedIds } } })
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
          passengers: 0,
          rateGroups: payload.rateGroups.length,
          tariffRates: payload.tariffRates.length,
          vehicles: payload.vehicles.length,
          vehiclesDeferred: APPROVED_VINS.filter(vin => !payload.vehicles.some(vehicle => vehicle.vin === vin)),
          vehiclesDeleted: unapprovedVehicles.length,
        },
      },
    })
  })

  process.stderr.write('Master data import committed successfully.\n')
}

async function main(): Promise<void> {
  const [command, ...flags] = process.argv.slice(2)
  if (command === 'export') return exportMasterData()
  if (command === 'import') {
    const allowMissingVehicles = flags.includes('--allow-missing-vehicles')
      || process.env.ALLOW_MISSING_VEHICLES === 'true'
    return importMasterData(flags.includes('--apply'), allowMissingVehicles)
  }
  throw new Error('Usage: sync-master-data.ts export | import [--apply] [--allow-missing-vehicles]')
}

main()
  .catch(error => {
    process.stderr.write(`Master data sync failed: ${(error as Error).message}\n`)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
