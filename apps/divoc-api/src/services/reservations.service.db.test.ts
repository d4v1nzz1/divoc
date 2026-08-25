import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@divoc/db";
import {
  createReservation,
  createReservationsBulk,
} from "./reservations.service";

const runDatabaseTests = process.env.RUN_DB_INTEGRATION === "1";
const describeDatabase = runDatabaseTests ? describe : describe.skip;

function sequenceFromFolio(folio: string): number {
  return Number(folio.slice(-6));
}

async function currentSequence(): Promise<number> {
  const sequence = await prisma.folioSequence.findUnique({
    where: { key: "reservation" },
    select: { lastValue: true },
  });
  if (!sequence)
    throw new Error(
      "Reservation folio sequence was not initialized by migrations",
    );
  return sequence.lastValue;
}

describeDatabase("reservations.service - migrated database", () => {
  const marker = `db-integration-${Date.now()}`;

  beforeAll(() => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl)
      throw new Error(
        "DATABASE_URL is required for database integration tests",
      );

    const databaseName = new URL(databaseUrl).pathname.slice(1).toLowerCase();
    if (!databaseName.includes("test")) {
      throw new Error(
        `Refusing to run database integration tests against "${databaseName}"`,
      );
    }
  });

  it("creates one reservation and advances the folio sequence once", async () => {
    const before = await currentSequence();
    const reservation = await createReservation(
      {
        passengerName: `${marker}-single`,
        pickup: "Integration pickup A",
        dropoff: "Integration dropoff A",
        scheduledAt: "2030-01-15T16:00:00.000Z",
        passengers: 1,
        luggage: 0,
        channel: "phone",
        paymentType: "cxc",
        isMultiDay: false,
      },
      null,
      null,
    );

    expect(reservation.folio).toMatch(/^SOL-\d{6}-\d{6}$/);
    expect(sequenceFromFolio(reservation.folio)).toBe(before + 1);
    expect(await currentSequence()).toBe(before + 1);
    expect(reservation.itinerary.segmentCount).toBe(1);
  });

  it("creates a bulk itinerary with consecutive folios in one itinerary", async () => {
    const before = await currentSequence();
    const created = await createReservationsBulk(
      {
        passengers: [{ key: "p1", name: `${marker}-bulk` }],
        reservations: [
          {
            passengerName: `${marker}-bulk`,
            pickup: "Integration pickup B1",
            dropoff: "Integration dropoff B1",
            scheduledAt: "2030-01-16T16:00:00.000Z",
            passengers: 1,
            luggage: 0,
            channel: "phone",
            paymentType: "cxc",
            isMultiDay: false,
            passengerKeys: ["p1"],
          },
          {
            passengerName: `${marker}-bulk`,
            pickup: "Integration pickup B2",
            dropoff: "Integration dropoff B2",
            scheduledAt: "2030-01-17T16:00:00.000Z",
            passengers: 1,
            luggage: 0,
            channel: "phone",
            paymentType: "cxc",
            isMultiDay: false,
            passengerKeys: ["p1"],
          },
        ],
      },
      null,
      null,
    );

    expect(created).toHaveLength(2);
    expect(
      new Set(created.map((reservation) => reservation.itinerary.id)).size,
    ).toBe(1);
    expect(
      created.map((reservation) => sequenceFromFolio(reservation.folio)),
    ).toEqual([before + 1, before + 2]);
    expect(created.map((reservation) => reservation.itinerarySequence)).toEqual(
      [1, 2],
    );
    expect(await currentSequence()).toBe(before + 2);
  });

  it("rolls back the reservations, itinerary, and sequence after a mid-batch failure", async () => {
    const before = await currentSequence();
    const rollbackMarker = `${marker}-rollback`;

    await expect(
      createReservationsBulk(
        {
          passengers: [{ key: "p1", name: rollbackMarker }],
          reservations: [
            {
              passengerName: rollbackMarker,
              pickup: "Integration pickup C1",
              dropoff: "Integration dropoff C1",
              scheduledAt: "2030-01-18T16:00:00.000Z",
              passengers: 1,
              luggage: 0,
              channel: "phone",
              paymentType: "cxc",
              isMultiDay: false,
              passengerKeys: ["p1"],
            },
            {
              passengerName: rollbackMarker,
              pickup: "Integration pickup C2",
              dropoff: "Integration dropoff C2",
              scheduledAt: "not-a-date",
              passengers: 1,
              luggage: 0,
              channel: "phone",
              paymentType: "cxc",
              isMultiDay: false,
              passengerKeys: ["p1"],
            },
          ],
        } as never,
        null,
        null,
      ),
    ).rejects.toThrow();

    expect(await currentSequence()).toBe(before);
    expect(
      await prisma.reservation.count({
        where: { passengerName: rollbackMarker },
      }),
    ).toBe(0);
    expect(
      await prisma.itineraryPassenger.count({
        where: { name: rollbackMarker },
      }),
    ).toBe(0);
  });
});
