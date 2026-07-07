/**
 * One-off idempotent import of the real DIVOC fleet, transcribed from Janeth's
 * fleet spreadsheet (2026-07). Safe to re-run: upserts by unique `plate`,
 * never deletes or touches unrelated rows (demo vehicles are left untouched).
 *
 * Run: npx dotenv -e ../../.env -- tsx import-real-fleet.ts
 */
import { PrismaClient, Prisma } from '@prisma/client'

const prisma = new PrismaClient()

function iso(dateStr: string): string {
  // dateStr in dd/mm/yyyy
  const [d, m, y] = dateStr.split('/')
  return new Date(`${y}-${m}-${d}T12:00:00`).toISOString()
}

interface FleetRow {
  ownerName: string
  vehicleType: string
  brand: string
  model: string
  vin: string
  year: number
  color: string
  plate: string
  oilType?: string
  lastService?: string
  nextService?: string
  aquacarClubAmount?: number
  capacity: number
  insurance?: { mx?: { provider: string; policyNumber: string; expiresAt: string }; us?: { provider: string; policyNumber: string; expiresAt: string } }
}

const fleet: FleetRow[] = [
  {
    ownerName: 'Contreras Alvarez Rosa Maria', vehicleType: 'Sedan', brand: 'Kia', model: 'Forte',
    vin: '3KPF54AD5ME294531', year: 2021, color: 'Blanca', plate: 'DUN195C',
    oilType: 'Sintetico 5W30', lastService: iso('16/05/2026'), nextService: iso('16/08/2026'),
    aquacarClubAmount: 449.00, capacity: 4,
    insurance: { mx: { provider: 'GNP', policyNumber: 'KIARE0000690240', expiresAt: iso('24/11/2026') } },
  },
  {
    ownerName: 'Comercializadora Divoc SA de CV', vehicleType: 'Sedan', brand: 'Nissan', model: 'Sentra',
    vin: '3N1AB8AE0PY304794', year: 2023, color: 'Gris', plate: 'EGY831B',
    oilType: 'Sintetico 5W30', lastService: iso('09/05/2026'), nextService: iso('09/08/2026'),
    capacity: 4,
    insurance: { mx: { provider: 'AXA', policyNumber: '160250309300', expiresAt: iso('02/09/2026') } },
  },
  {
    ownerName: 'Toyota Financial Services Mexico SA de CV', vehicleType: 'Sedan', brand: 'Lexus', model: 'ES250',
    vin: '58AC11D14PU010430', year: 2023, color: 'Blanca', plate: 'EAJ523B',
    oilType: 'Sintetico 5W30', lastService: iso('18/04/2026'), nextService: iso('18/07/2026'),
    aquacarClubAmount: 449.00, capacity: 4,
    insurance: {
      mx: { provider: 'GNP', policyNumber: '527467930', expiresAt: iso('16/10/2026') },
      us: { provider: 'National Unity', policyNumber: 'GNP-527467930', expiresAt: iso('16/10/2026') },
    },
  },
  {
    ownerName: 'Esparza Valencia Janeth Angelica', vehicleType: 'Vagoneta', brand: 'Nissan', model: 'Kicks',
    vin: '3N8CP5HE3JL485944', year: 2018, color: 'Gris', plate: 'DXF938A',
    lastService: iso('08/04/2026'), nextService: iso('08/07/2026'),
    aquacarClubAmount: 449.00, capacity: 5,
    insurance: { mx: { provider: 'AXA', policyNumber: '150205233503', expiresAt: iso('17/02/2027') } },
  },
  {
    ownerName: 'Pineda Contreras Manuel', vehicleType: 'Vagoneta', brand: 'Chevrolet', model: 'Tahoe',
    vin: '1GNSK8KD6MR337234', year: 2021, color: 'Blanca', plate: 'DWM799B',
    oilType: 'Sintetico 5W30', lastService: iso('04/02/2026'), nextService: iso('04/05/2026'),
    capacity: 7,
    insurance: {
      mx: { provider: 'AXA', policyNumber: '160224060900', expiresAt: iso('21/04/2026') },
      us: { provider: 'AXA', policyNumber: '150213601501', expiresAt: iso('21/04/2026') },
    },
  },
  {
    ownerName: 'Comercializadora Divoc SA de CV', vehicleType: 'Vagoneta', brand: 'Chevrolet', model: 'Tahoe Shark',
    vin: '1GNSK8KL3PR535734', year: 2023, color: 'Gris', plate: 'ENU534B',
    lastService: iso('16/05/2026'), nextService: iso('16/08/2026'),
    aquacarClubAmount: 449.00, capacity: 7,
    insurance: {
      mx: { provider: 'BBVA', policyNumber: '834C5800RU', expiresAt: iso('01/03/2027') },
      us: { provider: 'BBVA', policyNumber: '834C580B12', expiresAt: iso('01/03/2027') },
    },
  },
  {
    ownerName: 'Comercializadora Divoc SA de CV', vehicleType: 'Vagoneta', brand: 'Chevrolet', model: 'Suburban Shark',
    vin: '1GNSK9KLXPR536420', year: 2023, color: 'Gris', plate: 'ENR437B',
    lastService: iso('30/07/2026'), nextService: iso('30/07/2026'),
    capacity: 7,
    insurance: {
      mx: { provider: 'BBVA', policyNumber: '824C580B12', expiresAt: iso('01/03/2027') },
      us: { provider: 'BBVA', policyNumber: '824C580B12', expiresAt: iso('01/03/2027') },
    },
  },
  {
    ownerName: 'Comercializadora Divoc SA de CV', vehicleType: 'Vagoneta', brand: 'Nissan', model: 'Kicks',
    vin: '3N8AP6HE8SL347704', year: 2025, color: 'Rojo', plate: 'EMS384B',
    capacity: 5,
    // No insurance on file yet for this unit.
  },
  {
    ownerName: 'Capacitacion Judicial y Genero Decima Epoca', vehicleType: 'Van', brand: 'Toyota', model: 'Hiace',
    vin: 'JTFJM9CP3N6004951', year: 2022, color: 'Blanca', plate: 'DXE018A',
    oilType: 'Sintetico 5W30', lastService: iso('21/03/2026'), nextService: iso('22/06/2026'),
    capacity: 12,
    insurance: {
      mx: { provider: 'GNP', policyNumber: '495959041', expiresAt: iso('01/03/2027') },
      us: { provider: 'National Unity', policyNumber: 'GNP-495959041', expiresAt: iso('01/03/2027') },
    },
  },
  {
    ownerName: 'Comercializadora Divoc SA de CV', vehicleType: 'Van', brand: 'Toyota', model: 'Hiace',
    vin: 'JTFJM9CP9P6005878', year: 2023, color: 'Blanca', plate: 'EAD120B',
    oilType: 'Sintetico 5W30', lastService: iso('28/03/2026'), nextService: iso('29/06/2026'),
    capacity: 12,
    insurance: {
      mx: { provider: 'HDI', policyNumber: '772-1004036678', expiresAt: iso('01/11/2026') },
      us: { provider: 'CHUBB', policyNumber: 'HDI-00474-1004036678-1', expiresAt: iso('01/11/2026') },
    },
  },
  {
    ownerName: 'Mercedes Benz Mobility Mexico S de RL de CV', vehicleType: 'Van', brand: 'Mercedes Benz', model: 'Sprinter',
    vin: 'W1Y3FBFZ8RP619037', year: 2024, color: 'Blanca', plate: 'EPM180B',
    oilType: 'Sintetico 5W30', lastService: iso('05/03/2026'), nextService: iso('01/06/2026'),
    capacity: 15,
    insurance: {
      mx: { provider: 'Qualitas', policyNumber: '2661083759', expiresAt: iso('31/05/2028') },
      us: { provider: 'Qualitas', policyNumber: 'RL45020780', expiresAt: iso('05/12/2026') },
    },
  },
  {
    ownerName: 'Mercedes Benz Mobility Mexico S de RL de CV', vehicleType: 'Van', brand: 'Mercedes Benz', model: 'Sprinter',
    vin: 'W1Y5KD3Z8RP625425', year: 2023, color: 'Gris', plate: '31AZA15',
    oilType: 'Sintetico 5W30', lastService: iso('26/02/2026'), nextService: iso('25/05/2026'),
    capacity: 15,
    insurance: {
      mx: { provider: 'Qualitas', policyNumber: '2661063016', expiresAt: iso('08/07/2026') },
      us: { provider: 'Qualitas', policyNumber: 'RL45020215', expiresAt: iso('08/07/2026') },
    },
  },
  {
    ownerName: 'Volkswagen Leasing SA de CV', vehicleType: 'Vagoneta', brand: 'Volkswagen', model: 'Terramont',
    vin: '1V2FF2CA1NC230100', year: 2022, color: 'Negra', plate: 'DUV756B',
    oilType: 'Sintetico 5W30', lastService: iso('09/02/2026'), nextService: iso('18/05/2026'),
    capacity: 7,
    insurance: {
      mx: { provider: 'HDI', policyNumber: '344-1102052351-1', expiresAt: iso('22/10/2026') },
      us: { provider: 'CHUBB', policyNumber: 'HDI-344-1102052351-1', expiresAt: iso('22/10/2026') },
    },
  },
]

async function main() {
  console.log(`Importing ${fleet.length} real fleet units (upsert by plate)...`)
  for (const v of fleet) {
    const data = {
      ownerName: v.ownerName,
      vehicleType: v.vehicleType,
      brand: v.brand,
      model: v.model,
      vin: v.vin,
      year: v.year,
      color: v.color,
      plate: v.plate,
      oilType: v.oilType ?? null,
      lastService: v.lastService ?? null,
      nextService: v.nextService ?? null,
      aquacarClubAmount: v.aquacarClubAmount ?? null,
      capacity: v.capacity,
      insurance: v.insurance ? (v.insurance as Prisma.InputJsonValue) : Prisma.JsonNull,
    }
    const result = await prisma.vehicle.upsert({
      where: { plate: v.plate },
      update: data,
      create: data,
    })
    console.log(`  ✓ ${result.plate} — ${result.brand} ${result.model} (${result.year})`)
  }
  console.log('Done. Existing demo vehicles were not touched.')
}

main()
  .catch(e => { console.error('IMPORT FAILED:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
