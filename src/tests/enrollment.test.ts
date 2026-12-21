import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { collectionPeriods, householdObligations } from "@/db/schema";
import { autoEnrollActiveHousehold } from "@/features/households/enrollment";

type Tx = Parameters<typeof autoEnrollActiveHousehold>[0];

function createTx(periods: Array<{ id: string; nominalKewajiban: number }>, insertedIds: Array<Array<{ id: string }>>) {
  const forMock = vi.fn().mockResolvedValue(periods);
  const whereMock = vi.fn();
  const selectChain = {
    from: vi.fn(),
    innerJoin: vi.fn(),
    leftJoin: vi.fn(),
    where: whereMock,
    for: forMock,
  };
  selectChain.from.mockReturnValue(selectChain);
  selectChain.innerJoin.mockReturnValue(selectChain);
  selectChain.leftJoin.mockReturnValue(selectChain);
  whereMock.mockReturnValue(selectChain);

  const inserts: Array<{
    table: unknown;
    values?: Record<string, unknown>;
    onConflictDoNothing?: boolean;
  }> = [];

  const tx = {
    select: vi.fn().mockReturnValue(selectChain),
    insert: vi.fn().mockImplementation((table: unknown) => {
      const record: {
        table: unknown;
        values?: Record<string, unknown>;
        onConflictDoNothing?: boolean;
      } = { table };
      inserts.push(record);
      return {
        values: (values: Record<string, unknown>) => {
          record.values = values;
          return {
            onConflictDoNothing: () => {
              record.onConflictDoNothing = true;
              return {
                returning: async () => insertedIds.shift() ?? [],
              };
            },
          };
        },
      };
    }),
  };

  return { tx: tx as unknown as Tx, forMock, inserts, txRaw: tx };
}

describe("auto-enroll rumah aktif", () => {
  it("mengunci hanya collection_periods agar outer join valid di PostgreSQL", async () => {
    const { tx, forMock, inserts } = createTx(
      [
        { id: "period-1", nominalKewajiban: 20_000 },
        { id: "period-2", nominalKewajiban: 20_000 },
      ],
      [[{ id: "obligation-1" }], []],
    );

    const created = await autoEnrollActiveHousehold(
      tx,
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    );

    expect(created).toBe(1);
    expect(forMock).toHaveBeenCalledTimes(1);
    expect(forMock).toHaveBeenCalledWith("update", { of: collectionPeriods });

    expect(inserts).toHaveLength(2);
    for (const insert of inserts) {
      expect(insert.table).toBe(householdObligations);
      expect(insert.onConflictDoNothing).toBe(true);
      expect(insert.values).toMatchObject({
        householdId: "22222222-2222-4222-8222-222222222222",
        nominalKewajiban: 20_000,
        status: "included",
        dibuatOleh: "11111111-1111-4111-8111-111111111111",
      });
    }
    expect(inserts.map((insert) => insert.values?.collectionPeriodId)).toEqual([
      "period-1",
      "period-2",
    ]);
  });

  it("tidak membuat kewajiban ganda ketika konflik unik diabaikan", async () => {
    const { tx, inserts } = createTx(
      [{ id: "period-1", nominalKewajiban: 15_000 }],
      [[]],
    );

    const created = await autoEnrollActiveHousehold(
      tx,
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    );

    expect(created).toBe(0);
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.onConflictDoNothing).toBe(true);
  });

  it("tidak menyisipkan apa pun bila tidak ada periode aktif", async () => {
    const { tx, txRaw } = createTx([], []);

    const created = await autoEnrollActiveHousehold(
      tx,
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    );

    expect(created).toBe(0);
    expect(txRaw.insert).not.toHaveBeenCalled();
  });
});
