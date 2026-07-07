/**
 * One-off import: 10 corporate rate groups (transcribed from Janeth's
 * tarifario spreadsheet) + the real client roster, replacing the fictional
 * demo clients. Idempotent for rate groups/rates (upsert by unique keys);
 * clients are created once (skipped if a client with that commercial name
 * already exists) so re-running after manual edits doesn't clobber them.
 *
 * Run: npx dotenv -e ../../.env -- tsx import-tariffs-and-clients.ts
 */
import { PrismaClient, Prisma } from '@prisma/client'

const prisma = new PrismaClient()

type VehicleClass = 'sedan' | 'suv_compact' | 'suv' | 'suv_premium' | 'van_11' | 'van_14' | 'van_20'
type ServiceType =
  | 'local_cd_juarez' | 'local_el_paso' | 'cruce_regular' | 'cruce_express'
  | 'waiting_hour' | 'disposicion_8h' | 'disposicion_12h' | 'disposicion_waiting_hour'

interface RateEntry { vehicleClass: VehicleClass; serviceType: ServiceType; currency: string; amount: number }

function rates(vehicleClass: VehicleClass, values: Partial<Record<ServiceType, number>>, currency = 'MXN'): RateEntry[] {
  return Object.entries(values).map(([serviceType, amount]) => ({
    vehicleClass, serviceType: serviceType as ServiceType, currency, amount: amount as number,
  }))
}

interface RateGroupDef {
  name: string
  notes: string
  clients: string[]
  rates: RateEntry[]
}

const GROUPS: RateGroupDef[] = [
  {
    name: 'COPR 1',
    notes: 'Público en general / ALQUIMAVI / JVP. Contiene el 10% de servicio dentro de la tarifa.',
    clients: ['ALQUIMAVI', 'JVP'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 1089, local_el_paso: 1389, cruce_regular: 2518, cruce_express: 3100, waiting_hour: 380, disposicion_8h: 9082.80, disposicion_12h: 13953.06, disposicion_waiting_hour: 600 }),
      ...rates('suv', { local_cd_juarez: 1453, local_el_paso: 1753, cruce_regular: 3875, cruce_express: 4480, waiting_hour: 380, disposicion_8h: 10778.26, disposicion_12h: 16948.06, disposicion_waiting_hour: 600 }),
      ...rates('suv_premium', { local_cd_juarez: 1840, local_el_paso: 2136, cruce_regular: 4844, cruce_express: 5691, waiting_hour: 380, disposicion_8h: 12912.19, disposicion_12h: 19835.79, disposicion_waiting_hour: 600 }),
      ...rates('van_11', { local_cd_juarez: 1840, local_el_paso: 2136, cruce_regular: 4844, cruce_express: 5691, waiting_hour: 550, disposicion_8h: 11868.00, disposicion_12h: 18234.99, disposicion_waiting_hour: 700 }),
      ...rates('van_14', { local_cd_juarez: 2543, local_el_paso: 2843, cruce_regular: 6600, cruce_express: 7750, waiting_hour: 550, disposicion_8h: 13079.00, disposicion_12h: 20092.39, disposicion_waiting_hour: 700 }),
      ...rates('van_20', { local_cd_juarez: 2543, local_el_paso: 2843, cruce_regular: 6600, cruce_express: 7750, waiting_hour: 550, disposicion_8h: 13079.00, disposicion_12h: 20092.39, disposicion_waiting_hour: 700 }),
    ],
  },
  {
    name: 'CORP 2',
    notes: 'TYCO, FLEX, DESMA, NN Mobile Solutions, ALIGN, MGS, NOVAMEX, BD, BRP, COFICAB, Hampton Inn. Se queda igual.',
    clients: ['TYCO', 'FLEX', 'DESMA', 'NN MOBILE SOLUTIONS', 'ALIGN', 'MGS', 'NOVAMEX', 'BD', 'BRP', 'COFICAB', 'HAMPTON INN'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 900, local_el_paso: 1100, cruce_regular: 1980, cruce_express: 2400, waiting_hour: 400, disposicion_12h: 8510 }),
      ...rates('suv', { local_cd_juarez: 1200, local_el_paso: 1400, cruce_regular: 2500, cruce_express: 2900, waiting_hour: 500, disposicion_12h: 11000 }),
      ...rates('suv_compact', { local_cd_juarez: 1320, local_el_paso: 1520, cruce_regular: 2800, cruce_express: 3200, waiting_hour: 500, disposicion_12h: 11000 }),
      ...rates('van_14', { local_cd_juarez: 1320, local_el_paso: 1520, cruce_regular: 2800, cruce_express: 3200, waiting_hour: 600, disposicion_12h: 14000 }),
      ...rates('van_20', { local_cd_juarez: 1980, local_el_paso: 2120, cruce_regular: 3700, cruce_express: 4600, waiting_hour: 600, disposicion_12h: 16900 }),
    ],
  },
  {
    name: 'CORP 3',
    notes: 'SHURE. Siempre agregarle el 10% en cada viaje.',
    clients: ['SHURE'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 858, local_el_paso: 1131, cruce_regular: 2223, cruce_express: 2671.50, waiting_hour: 292.50, disposicion_12h: 9750 }),
      ...rates('suv', { local_cd_juarez: 975, local_el_paso: 1228.50, cruce_regular: 2710.50, cruce_express: 3217.50, waiting_hour: 292.50, disposicion_12h: 11758.50 }),
      ...rates('van_14', { local_cd_juarez: 1501.50, local_el_paso: 1735.50, cruce_regular: 2983.50, cruce_express: 3471, waiting_hour: 585, disposicion_12h: 11758.50 }),
      ...rates('van_20', { local_cd_juarez: 1599, local_el_paso: 1833, cruce_regular: 3588, cruce_express: 4504.50, waiting_hour: 585, disposicion_12h: 25350 }),
    ],
  },
  {
    name: 'CORP 4',
    notes: 'Cardinal Health, Sage, Seisa, Cooper Standard (PD). Se ajusta al aumento 4.4%.',
    clients: ['CARDINAL HEALTH', 'SAGE', 'SEISA', 'COOPER STANDARD (PD)'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 814, local_el_paso: 1079, cruce_regular: 2117.31, cruce_express: 2585.51, waiting_hour: 244.34, disposicion_8h: 6500, disposicion_12h: 9750 }),
      ...rates('suv', { local_cd_juarez: 936, local_el_paso: 1080, cruce_regular: 2585, cruce_express: 3053, waiting_hour: 244.34, disposicion_8h: 7850, disposicion_12h: 11758.50 }),
      ...rates('van_14', { local_cd_juarez: 1425, local_el_paso: 1648, cruce_regular: 2829, cruce_express: 3298, waiting_hour: 610, disposicion_8h: 8200, disposicion_12h: 11758.50 }),
      ...rates('van_20', { local_cd_juarez: 3868, local_el_paso: 4030, cruce_regular: 4723, cruce_express: 5191, waiting_hour: 610, disposicion_8h: 9000, disposicion_12h: 13494 }),
    ],
  },
  {
    name: 'CORP 5',
    notes: 'Ingetex, Ambu, Cooper CXC, Honeywell, Eaton, Monster Digital, Versigent, GE Vernova, Wistron, Sanmina, Integer, Cummins. Incluye tarifa 2026 en USD.',
    clients: ['INGETEX', 'AMBU', 'COOPER CXC', 'HONEYWELL', 'EATON', 'MONSTER DIGITAL', 'VERSIGENT', 'GE VERNOVA', 'WISTRON', 'SANMINA', 'INTEGER', 'CUMMINS'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 793, local_el_paso: 936, cruce_regular: 2015, cruce_express: 2544, waiting_hour: 305, disposicion_8h: 6800, disposicion_12h: 9000 }),
      ...rates('suv', { local_cd_juarez: 997, local_el_paso: 1140, cruce_regular: 2544.75, cruce_express: 2992, waiting_hour: 305, disposicion_8h: 8200, disposicion_12h: 10200 }),
      ...rates('van_14', { local_cd_juarez: 1343, local_el_paso: 1506, cruce_regular: 2870, cruce_express: 3318, waiting_hour: 407, disposicion_8h: 8600, disposicion_12h: 10600 }),
      ...rates('van_20', { local_cd_juarez: 1506, local_el_paso: 1730, cruce_regular: 3399, cruce_express: 4275, waiting_hour: 407, disposicion_8h: 9400, disposicion_12h: 11900 }),
      ...rates('sedan', { local_cd_juarez: 51, local_el_paso: 60, cruce_regular: 130, cruce_express: 164, waiting_hour: 20 }, 'USD'),
      ...rates('suv', { local_cd_juarez: 64, local_el_paso: 73, cruce_regular: 164, cruce_express: 193, waiting_hour: 20 }, 'USD'),
      ...rates('van_14', { local_cd_juarez: 87, local_el_paso: 97, cruce_regular: 185, cruce_express: 214, waiting_hour: 26 }, 'USD'),
      ...rates('van_20', { local_cd_juarez: 97, local_el_paso: 112, cruce_regular: 219, cruce_express: 276, waiting_hour: 26 }, 'USD'),
    ],
  },
  {
    name: 'COPR 6',
    notes: 'Variosystems. Se aumenta el 4.4%. Tarifario simplificado (sin cruce express ni disposición).',
    clients: ['VARIOSYSTEMS'],
    rates: [
      ...rates('suv', { local_cd_juarez: 678.60, local_el_paso: 1099.33, cruce_regular: 2422.60, waiting_hour: 305 }),
      ...rates('van_14', { local_cd_juarez: 908.28, local_el_paso: 1547.20, cruce_regular: 2870.48, waiting_hour: 305 }),
      ...rates('van_20', { local_cd_juarez: 1127.52, local_el_paso: 2198.66, cruce_regular: 3521.93, waiting_hour: 410 }),
    ],
  },
  {
    name: 'CORP 7',
    notes: 'Amamex, Davlyn Group.',
    clients: ['AMAMEX', 'DAVLYN GROUP'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 600, local_el_paso: 897, cruce_regular: 1930, cruce_express: 2437, waiting_hour: 290, disposicion_8h: 6800, disposicion_12h: 9000 }),
      ...rates('suv', { local_cd_juarez: 955, local_el_paso: 1092, cruce_regular: 2437, cruce_express: 2866, waiting_hour: 290, disposicion_8h: 8200, disposicion_12h: 10200 }),
      ...rates('van_14', { local_cd_juarez: 1287, local_el_paso: 1443, cruce_regular: 2749, cruce_express: 3178, waiting_hour: 390, disposicion_8h: 8600, disposicion_12h: 10600 }),
      ...rates('van_20', { local_cd_juarez: 1443, local_el_paso: 1657, cruce_regular: 3256, cruce_express: 4095, waiting_hour: 390, disposicion_8h: 9400, disposicion_12h: 11900 }),
    ],
  },
  {
    name: 'CORP 8',
    notes: 'Wiwynn México y El Paso. Tarifas establecidas 2026.',
    clients: ['WIWYNN'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 781.75, local_el_paso: 922.06, cruce_regular: 1984.44, cruce_express: 2505.60, waiting_hour: 292.50 }),
      ...rates('suv', { local_cd_juarez: 982.20, local_el_paso: 1122.51, cruce_regular: 2505.60, cruce_express: 2946.59, waiting_hour: 292.50 }),
      ...rates('van_14', { local_cd_juarez: 1322.96, local_el_paso: 1483.32, cruce_regular: 2826.32, cruce_express: 3267.30, waiting_hour: 390 }),
      ...rates('van_20', { local_cd_juarez: 1483.32, local_el_paso: 1730.43, cruce_regular: 3347.48, cruce_express: 4209.41, waiting_hour: 390 }),
    ],
  },
  {
    name: 'CORP 9',
    notes: 'Cummins Departamento Médico. Tarifa 2026, tarifario reducido (solo local Cd. Juárez).',
    clients: ['CUMMINS DPTO MEDICO'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 600, waiting_hour: 290 }),
      ...rates('suv', { local_cd_juarez: 900, waiting_hour: 290 }),
      ...rates('van_14', { local_cd_juarez: 1200, waiting_hour: 390 }),
    ],
  },
  {
    name: 'CORP 10',
    notes: 'Schneider Electric. Tarifas establecidas incluye tarifa en USD.',
    clients: ['SCHNEIDER ELECTRIC'],
    rates: [
      ...rates('sedan', { local_cd_juarez: 1033.50, local_el_paso: 1176.50, cruce_regular: 2496, cruce_express: 3100, waiting_hour: 305, disposicion_8h: 7300, disposicion_12h: 11000 }),
      ...rates('suv', { local_cd_juarez: 1337, local_el_paso: 2817, cruce_regular: 2925, cruce_express: 3372, waiting_hour: 305, disposicion_8h: 8600, disposicion_12h: 12900 }),
      ...rates('van_14', { local_cd_juarez: 2063, local_el_paso: 2226, cruce_regular: 3250, cruce_express: 3698, waiting_hour: 407, disposicion_8h: 9100, disposicion_12h: 13600 }),
      ...rates('van_20', { local_cd_juarez: 1845, local_el_paso: 2070, cruce_regular: 3779, cruce_express: 4655, waiting_hour: 407, disposicion_8h: 10000, disposicion_12h: 15000 }),
      ...rates('sedan', { local_cd_juarez: 60, local_el_paso: 68, cruce_regular: 143, cruce_express: 177, waiting_hour: 18, disposicion_8h: 418, disposicion_12h: 628 }, 'USD'),
      ...rates('suv', { local_cd_juarez: 77, local_el_paso: 88, cruce_regular: 167, cruce_express: 216, waiting_hour: 18, disposicion_8h: 389, disposicion_12h: 583 }, 'USD'),
      ...rates('van_14', { local_cd_juarez: 118, local_el_paso: 118, cruce_regular: 186, cruce_express: 213, waiting_hour: 23, disposicion_8h: 520, disposicion_12h: 606 }, 'USD'),
      ...rates('van_20', { local_cd_juarez: 132, local_el_paso: 149, cruce_regular: 216, cruce_express: 266, waiting_hour: 23, disposicion_8h: 540, disposicion_12h: 680 }, 'USD'),
    ],
  },
]

const DEMO_CLIENT_RFCS = ['CEN011204EF8', 'DPA870910CD2', 'EMP800101AAA', 'GIN920315AB3', 'TAM930401GH7']

async function removeDemoClients() {
  console.log('--- Removing demo clients ---')
  for (const rfc of DEMO_CLIENT_RFCS) {
    const client = await prisma.client.findUnique({ where: { rfc }, select: { id: true, name: true } })
    if (!client) continue
    try {
      await prisma.client.delete({ where: { id: client.id } })
      console.log(`  ✓ deleted ${client.name}`)
    } catch (e) {
      // Likely FK restrict (invoices reference this client) — deactivate instead of losing financial history.
      await prisma.client.update({ where: { id: client.id }, data: { active: false, name: `[DEMO - INACTIVO] ${client.name}` } })
      console.log(`  ⚠ could not hard-delete ${client.name} (has dependent records) — marked inactive instead. Reason: ${(e as Error).message.split('\n')[0]}`)
    }
  }
}

async function importRateGroupsAndClients() {
  let rfcSeq = 1
  for (const group of GROUPS) {
    const rateGroup = await prisma.rateGroup.upsert({
      where: { name: group.name },
      update: { notes: group.notes },
      create: { name: group.name, notes: group.notes },
    })

    for (const r of group.rates) {
      await prisma.tariffRate.upsert({
        where: {
          rateGroupId_vehicleClass_serviceType_currency: {
            rateGroupId: rateGroup.id, vehicleClass: r.vehicleClass, serviceType: r.serviceType, currency: r.currency,
          },
        },
        update: { amount: new Prisma.Decimal(r.amount) },
        create: {
          rateGroupId: rateGroup.id, vehicleClass: r.vehicleClass, serviceType: r.serviceType,
          currency: r.currency, amount: new Prisma.Decimal(r.amount),
        },
      })
    }
    console.log(`--- ${group.name}: ${group.rates.length} tarifas ---`)

    for (const clientName of group.clients) {
      const commercialName = clientName
      const existing = await prisma.client.findFirst({ where: { commercialName }, select: { id: true } })
      if (existing) {
        await prisma.client.update({ where: { id: existing.id }, data: { rateGroupId: rateGroup.id } })
        console.log(`  = ${clientName} ya existía, vinculado a ${group.name}`)
        continue
      }
      const rfc = `PEN${String(rfcSeq).padStart(6, '0')}MX0`
      rfcSeq += 1
      await prisma.client.create({
        data: {
          rfc,
          name: `${clientName} S.A. de C.V.`,
          commercialName,
          active: true,
          creditDays: 0,
          rateGroupId: rateGroup.id,
        },
      })
      console.log(`  + ${clientName} creado (RFC pendiente: ${rfc})`)
    }
  }
}

async function main() {
  await removeDemoClients()
  await importRateGroupsAndClients()
  console.log('Done.')
}

main()
  .catch(e => { console.error('IMPORT FAILED:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
