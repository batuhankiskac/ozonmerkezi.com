import { describe, expect, it } from "vitest";
import {
  DEFAULT_SLOT_HOUR,
  SITE_TIMEZONE,
  ScheduleExhaustedError,
  addDays,
  istanbulDayKey,
  nextFreeSlot,
  slotInstant,
} from "@/lib/publish-schedule";

const d = (iso: string) => new Date(iso);

describe("helpers", () => {
  it("constants", () => {
    expect(SITE_TIMEZONE).toBe("Europe/Istanbul");
    expect(DEFAULT_SLOT_HOUR).toBe(10);
  });

  it("istanbulDayKey uses the Istanbul calendar day", () => {
    expect(istanbulDayKey(d("2026-03-10T20:59:59Z"))).toBe("2026-03-10");
    expect(istanbulDayKey(d("2026-03-10T21:00:00Z"))).toBe("2026-03-11");
    expect(istanbulDayKey(d("2026-07-01T00:00:00Z"))).toBe("2026-07-01");
  });

  it("slotInstant returns 10:00 Istanbul by default", () => {
    expect(slotInstant("2026-03-10").toISOString()).toBe("2026-03-10T07:00:00.000Z");
    expect(slotInstant("2026-03-10", 14).toISOString()).toBe("2026-03-10T11:00:00.000Z");
  });

  it("addDays handles month, year and leap rollover", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-03-10", 0)).toBe("2026-03-10");
  });
});

describe("nextFreeSlot (AC5)", () => {
  it("empty schedule before 10:00 Istanbul gives the same day", () => {
    const r = nextFreeSlot({ scheduled: [], now: d("2026-03-10T06:59:00Z") });
    expect(r.toISOString()).toBe("2026-03-10T07:00:00.000Z");
  });

  it("at exactly 10:00 and just after, gives the next day (strictly after)", () => {
    expect(nextFreeSlot({ scheduled: [], now: d("2026-03-10T07:00:00Z") }).toISOString()).toBe(
      "2026-03-11T07:00:00.000Z",
    );
    expect(nextFreeSlot({ scheduled: [], now: d("2026-03-10T07:01:00Z") }).toISOString()).toBe(
      "2026-03-11T07:00:00.000Z",
    );
  });

  it("after Istanbul midnight the slot is on the Istanbul day, not the UTC day", () => {
    // 21:30Z is 00:30 on the next Istanbul day; 10:00 that day is still ahead.
    const r = nextFreeSlot({ scheduled: [], now: d("2026-03-10T21:30:00Z") });
    expect(r.toISOString()).toBe("2026-03-11T07:00:00.000Z");
    expect(istanbulDayKey(r)).toBe("2026-03-11");
  });

  it("any scheduled entry blocks its Istanbul day, whatever its time", () => {
    const now = d("2026-03-10T05:00:00Z");
    // 18:00 Istanbul same day
    expect(
      nextFreeSlot({ scheduled: [d("2026-03-10T15:00:00Z")], now }).toISOString(),
    ).toBe("2026-03-11T07:00:00.000Z");
    // past entry (04:00 Istanbul) still blocks that day
    expect(
      nextFreeSlot({ scheduled: [d("2026-03-10T01:00:00Z")], now }).toISOString(),
    ).toBe("2026-03-11T07:00:00.000Z");
    // 21:30Z belongs to the next Istanbul day and blocks that one instead
    expect(
      nextFreeSlot({ scheduled: [d("2026-03-10T21:30:00Z")], now }).toISOString(),
    ).toBe("2026-03-10T07:00:00.000Z");
  });

  it("skips runs of blocked days and finds gaps", () => {
    const now = d("2026-03-10T05:00:00Z");
    const scheduled = [
      d("2026-03-10T07:00:00Z"),
      d("2026-03-11T07:00:00Z"),
      d("2026-03-13T07:00:00Z"),
    ];
    expect(nextFreeSlot({ scheduled, now }).toISOString()).toBe("2026-03-12T07:00:00.000Z");
  });

  it("feeding results back yields consecutive days", () => {
    const now = d("2026-03-10T08:00:00Z");
    const scheduled: Date[] = [];
    const keys: string[] = [];
    for (let i = 0; i < 5; i++) {
      const s = nextFreeSlot({ scheduled, now });
      scheduled.push(s);
      keys.push(istanbulDayKey(s));
    }
    expect(keys).toEqual([
      "2026-03-11",
      "2026-03-12",
      "2026-03-13",
      "2026-03-14",
      "2026-03-15",
    ]);
  });

  it("rolls over month and year", () => {
    expect(
      nextFreeSlot({ scheduled: [], now: d("2026-01-31T08:00:00Z") }).toISOString(),
    ).toBe("2026-02-01T07:00:00.000Z");
    expect(
      nextFreeSlot({ scheduled: [], now: d("2026-12-31T08:00:00Z") }).toISOString(),
    ).toBe("2027-01-01T07:00:00.000Z");
  });

  it("respects a custom hour", () => {
    expect(
      nextFreeSlot({ scheduled: [], now: d("2026-03-10T05:00:00Z"), hour: 14 }).toISOString(),
    ).toBe("2026-03-10T11:00:00.000Z");
    expect(
      nextFreeSlot({ scheduled: [], now: d("2026-03-10T11:00:00Z"), hour: 14 }).toISOString(),
    ).toBe("2026-03-11T11:00:00.000Z");
  });

  it("throws ScheduleExhaustedError when no free day within 3660 days", () => {
    const now = d("2026-03-10T05:00:00Z");
    const scheduled: Date[] = [];
    for (let i = 0; i < 3700; i++) {
      scheduled.push(slotInstant(addDays("2026-03-10", i)));
    }
    expect(() => nextFreeSlot({ scheduled, now })).toThrow(ScheduleExhaustedError);
    expect(() => nextFreeSlot({ scheduled, now })).toThrow(Error);
  });

  it("is a pure function of its inputs", () => {
    const scheduled = [d("2026-03-11T07:00:00Z")];
    const copy = [...scheduled];
    const now = d("2026-03-10T05:00:00Z");
    const a = nextFreeSlot({ scheduled, now });
    const b = nextFreeSlot({ scheduled, now });
    expect(a.getTime()).toBe(b.getTime());
    expect(scheduled).toEqual(copy);
  });

  it("property: result is strictly after now, at the slot hour, on a free day", () => {
    const base = d("2026-02-20T00:00:00Z").getTime();
    for (let i = 0; i < 60; i++) {
      const now = new Date(base + i * 7 * 3600_000 + 13 * 60_000);
      const scheduled = [
        slotInstant(addDays(istanbulDayKey(now), 1)),
        slotInstant(addDays(istanbulDayKey(now), 3)),
      ];
      const r = nextFreeSlot({ scheduled, now });
      expect(r.getTime()).toBeGreaterThan(now.getTime());
      expect(r.getTime()).toBe(slotInstant(istanbulDayKey(r)).getTime());
      expect(scheduled.map(istanbulDayKey)).not.toContain(istanbulDayKey(r));
    }
  });
});

describe("nextFreeSlot invalid dates", () => {
  it("ignores invalid scheduled dates instead of throwing a raw RangeError", () => {
    const now = new Date("2026-03-10T06:00:00Z");
    const r = nextFreeSlot({ scheduled: [new Date("x")], now });
    expect(r.toISOString()).toBe("2026-03-10T07:00:00.000Z");
  });

  it("throws a TypeError for an invalid now", () => {
    expect(() => nextFreeSlot({ scheduled: [], now: new Date("x") })).toThrow(TypeError);
  });
});
