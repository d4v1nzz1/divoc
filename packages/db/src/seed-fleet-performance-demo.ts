import {
  DriverModality,
  DriverStatus,
  FuelLogStatus,
  ItineraryDesignStatus,
  OperationalStatus,
  PaymentMethod,
  Prisma,
  PrismaClient,
  ReservationChannel,
  ReservationPricingStatus,
  ReservationStatus,
  TripCategory,
  UserRole,
  VehicleSentriStatus,
  VehicleStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_MARKER = "[DEMO BITACORA RENDIMIENTO]";
const DEMO_USER_EMAIL = "seed.rendimiento@divoc.local";
const DEMO_DRIVER_LICENSE = "DEMO-BITACORA-001";
const DEMO_VEHICLE_PLATE = "DEMO-RND";
const ENTRY_COUNT = 10;
const DISABLED_USER_PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$Ef982imqmcxslhGHN2OH8g$d7QQ6li693ImtQgf+L3AruZ4iatTFygF1MEld/9NLVA";

const distancesKm = [278, 315, 292, 338, 301, 264, 356, 287, 244, 329];
const litersLoaded = [
  39.8, 44.1, 41.6, 45.7, 42.3, 40.2, 47.8, 41.2, 43.9, 44.5,
];
const fuelPrices = [
  23.69, 23.72, 23.68, 23.81, 23.76, 23.84, 23.79, 23.75, 23.91, 23.86,
];
const estimatedKm = [265, 302, 280, 325, 294, 250, 340, 278, 260, 315];
const operationalKm = [272, 309, 286, 331, 297, 256, 348, 281, 232, 322];

function assertLocalDatabase(): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "El seed de rendimiento esta bloqueado cuando NODE_ENV=production.",
    );
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL no esta configurada.");
  }

  const hostname = new URL(databaseUrl).hostname.toLowerCase();
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
    throw new Error(
      `El seed de rendimiento solo puede ejecutarse contra una base local; host recibido: ${hostname}`,
    );
  }
}

function currentBusinessMonthDates(): Date[] {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Ciudad_Juarez",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const year = value("year");
  const month = value("month");
  const currentDay = value("day");

  return Array.from({ length: ENTRY_COUNT }, (_, index) => {
    const day =
      1 + Math.floor((index * Math.max(currentDay - 1, 0)) / (ENTRY_COUNT - 1));
    // 18:00 UTC remains inside the same business day across Juarez DST changes.
    return new Date(Date.UTC(year, month - 1, day, 18, index * 3));
  });
}

function money(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value).toDecimalPlaces(2);
}

async function main(): Promise<void> {
  assertLocalDatabase();
  const filledAtDates = currentBusinessMonthDates();

  console.log("Sembrando mockdata local para la bitacora de rendimiento...");

  const actor = await prisma.user.upsert({
    where: { email: DEMO_USER_EMAIL },
    update: {
      passwordHash: DISABLED_USER_PASSWORD_HASH,
      name: "Sistema Demo Rendimiento",
      role: UserRole.ops,
      active: false,
    },
    create: {
      email: DEMO_USER_EMAIL,
      passwordHash: DISABLED_USER_PASSWORD_HASH,
      name: "Sistema Demo Rendimiento",
      role: UserRole.ops,
      active: false,
    },
  });

  const driver = await prisma.driver.upsert({
    where: { license: DEMO_DRIVER_LICENSE },
    update: {
      name: "Chofer Demo Rendimiento",
      phone: "+52 656 000 0099",
      status: DriverStatus.available,
      modality: DriverModality.salary,
      notes: `${DEMO_MARKER} Registro ficticio para desarrollo local.`,
    },
    create: {
      name: "Chofer Demo Rendimiento",
      phone: "+52 656 000 0099",
      license: DEMO_DRIVER_LICENSE,
      status: DriverStatus.available,
      modality: DriverModality.salary,
      baseSalary: money(18_500),
      rating: new Prisma.Decimal("4.92"),
      notes: `${DEMO_MARKER} Registro ficticio para desarrollo local.`,
    },
  });

  const vehicle = await prisma.vehicle.upsert({
    where: { plate: DEMO_VEHICLE_PLATE },
    update: {
      econNumber: "DEMO-R01",
      ownerName: "DIVOC - Datos de demostracion",
      vehicleType: "Vagoneta",
      brand: "Toyota",
      model: "Sienna",
      year: 2024,
      color: "Gris grafito",
      capacity: 7,
      status: VehicleStatus.available,
      sentriStatus: VehicleSentriStatus.registered,
      notes: `${DEMO_MARKER} Unidad ficticia; no representa un activo real.`,
    },
    create: {
      plate: DEMO_VEHICLE_PLATE,
      econNumber: "DEMO-R01",
      ownerName: "DIVOC - Datos de demostracion",
      vehicleType: "Vagoneta",
      brand: "Toyota",
      model: "Sienna",
      year: 2024,
      color: "Gris grafito",
      capacity: 7,
      status: VehicleStatus.available,
      sentriStatus: VehicleSentriStatus.registered,
      oilType: "Sintetico 0W20",
      pettyCashBalance: money(1_750),
      notes: `${DEMO_MARKER} Unidad ficticia; no representa un activo real.`,
    },
  });

  let previousOdometer = 52_180;
  let reviewCount = 0;

  for (let index = 0; index < ENTRY_COUNT; index += 1) {
    const sequence = index + 1;
    const suffix = String(sequence).padStart(2, "0");
    const filledAt = filledAtDates[index]!;
    const distanceKm = distancesKm[index]!;
    const litersValue = litersLoaded[index]!;
    const fuelPrice = fuelPrices[index]!;
    const plannedKm = estimatedKm[index]!;
    const actualKm = operationalKm[index]!;
    const scheduledAt = new Date(filledAt.getTime() - 4 * 60 * 60 * 1000);
    const completedAt = new Date(filledAt.getTime() - 2 * 60 * 60 * 1000);
    const odometer = previousOdometer + distanceKm;
    const liters = money(litersValue);
    const cost = money(litersValue * fuelPrice);
    const pricePerLiter = cost.div(liters).toDecimalPlaces(2);
    const efficiency = new Prisma.Decimal(distanceKm)
      .div(liters)
      .toDecimalPlaces(2);
    const variance = money(actualKm - plannedKm);
    const needsReview = sequence === 9;
    if (needsReview) reviewCount += 1;

    const itinerary = await prisma.itinerary.upsert({
      where: { folio: `DEMO-ITN-RND-${suffix}` },
      update: {
        designStatus: ItineraryDesignStatus.confirmed,
        customerName: "Pasajero demostracion",
        createdById: actor.id,
      },
      create: {
        folio: `DEMO-ITN-RND-${suffix}`,
        designStatus: ItineraryDesignStatus.confirmed,
        customerName: "Pasajero demostracion",
        customerEmail: "pasajero.demo@divoc.local",
        createdById: actor.id,
      },
    });

    const reservation = await prisma.reservation.upsert({
      where: { folio: `DEMO-RND-${suffix}` },
      update: {
        itineraryId: itinerary.id,
        itinerarySequence: 1,
        passengerName: "Pasajero demostracion",
        pickup:
          sequence % 2 === 0
            ? "Aeropuerto Internacional de El Paso"
            : "Hotel Lucerna, Ciudad Juarez",
        dropoff:
          sequence % 2 === 0
            ? "Hotel Lucerna, Ciudad Juarez"
            : "Aeropuerto Internacional de El Paso",
        scheduledAt,
        scheduledEndAt: completedAt,
        category: TripCategory.cruce,
        driverId: driver.id,
        vehicleId: vehicle.id,
        status: ReservationStatus.completed,
        operationalStatus: OperationalStatus.completed,
        channel: ReservationChannel.phone,
        pricingStatus: ReservationPricingStatus.calculated,
        completedAt,
        createdById: actor.id,
        notes: `${DEMO_MARKER} Servicio ficticio ligado a la carga ${suffix}.`,
      },
      create: {
        folio: `DEMO-RND-${suffix}`,
        itineraryId: itinerary.id,
        itinerarySequence: 1,
        passengerName: "Pasajero demostracion",
        pickup:
          sequence % 2 === 0
            ? "Aeropuerto Internacional de El Paso"
            : "Hotel Lucerna, Ciudad Juarez",
        dropoff:
          sequence % 2 === 0
            ? "Hotel Lucerna, Ciudad Juarez"
            : "Aeropuerto Internacional de El Paso",
        scheduledAt,
        scheduledEndAt: completedAt,
        category: TripCategory.cruce,
        passengers: 2,
        luggage: 2,
        budgetAmount: money(1_850 + index * 35),
        driverId: driver.id,
        vehicleId: vehicle.id,
        status: ReservationStatus.completed,
        operationalStatus: OperationalStatus.completed,
        channel: ReservationChannel.phone,
        pricingStatus: ReservationPricingStatus.calculated,
        confirmedAt: new Date(scheduledAt.getTime() - 24 * 60 * 60 * 1000),
        startedAt: scheduledAt,
        completedAt,
        createdById: actor.id,
        notes: `${DEMO_MARKER} Servicio ficticio ligado a la carga ${suffix}.`,
      },
    });

    await prisma.service.upsert({
      where: { reservationId: reservation.id },
      update: {
        startOdometer: odometer - actualKm,
        endOdometer: odometer,
        fare: money(1_850 + index * 35),
        total: money(1_850 + index * 35),
        paymentMethod: PaymentMethod.transfer,
        paidAt: completedAt,
        notes: `${DEMO_MARKER} Cierre ficticio para alimentar kilometraje operativo.`,
      },
      create: {
        reservationId: reservation.id,
        startOdometer: odometer - actualKm,
        endOdometer: odometer,
        fare: money(1_850 + index * 35),
        total: money(1_850 + index * 35),
        paymentMethod: PaymentMethod.transfer,
        paidAt: completedAt,
        notes: `${DEMO_MARKER} Cierre ficticio para alimentar kilometraje operativo.`,
      },
    });

    const idempotencyKey = `f17e0000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
    const fuelLogData = {
      vehicleId: vehicle.id,
      driverId: driver.id,
      liters,
      cost,
      odometer,
      filledAt,
      notes: `${DEMO_MARKER} Carga ficticia ${suffix} de ${ENTRY_COUNT}.`,
      fuelLevelEighths: 2 + (index % 4),
      requestedAmount: money(Math.ceil(cost.toNumber() / 100) * 100),
      previousOdometerKm: previousOdometer,
      distanceKm,
      pricePerLiter,
      efficiencyKmL: efficiency,
      estimatedKm: money(plannedKm),
      actualOperationalKm: money(actualKm),
      varianceKm: variance,
      status: needsReview ? FuelLogStatus.needs_review : FuelLogStatus.complete,
      justification: needsReview
        ? "Dato demo: rendimiento bajo; revisar carga, ralenti y kilometraje capturado."
        : null,
      isInitialEntry: false,
      createdById: actor.id,
      updatedById: actor.id,
    };
    const fuelLog = await prisma.fuelLog.upsert({
      where: { idempotencyKey },
      update: fuelLogData,
      create: { ...fuelLogData, idempotencyKey },
    });

    await prisma.fuelLogService.upsert({
      where: {
        fuelLogId_reservationId: {
          fuelLogId: fuelLog.id,
          reservationId: reservation.id,
        },
      },
      update: {},
      create: {
        fuelLogId: fuelLog.id,
        reservationId: reservation.id,
      },
    });

    previousOdometer = odometer;
  }

  await prisma.vehicle.update({
    where: { id: vehicle.id },
    data: { currentOdometerKm: previousOdometer },
  });

  const [entryCount, linkedServiceCount, persistedReviewCount] =
    await Promise.all([
      prisma.fuelLog.count({ where: { vehicleId: vehicle.id } }),
      prisma.fuelLogService.count({
        where: { fuelLog: { vehicleId: vehicle.id } },
      }),
      prisma.fuelLog.count({
        where: { vehicleId: vehicle.id, status: FuelLogStatus.needs_review },
      }),
    ]);
  if (
    entryCount !== ENTRY_COUNT ||
    linkedServiceCount !== ENTRY_COUNT ||
    persistedReviewCount !== reviewCount
  ) {
    throw new Error(
      `Verificacion demo fallida: ${entryCount} cargas, ${linkedServiceCount} vinculos, ${persistedReviewCount} alertas.`,
    );
  }

  console.log(
    `Mockdata lista: ${entryCount} cargas, ${linkedServiceCount} servicios y ${persistedReviewCount} alerta.`,
  );
  console.log(`Unidad: DEMO-R01 / ${DEMO_VEHICLE_PLATE}`);
  console.log(`Vista: /flotilla/${vehicle.id}/rendimiento`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
