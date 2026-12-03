// Pure scheduling math for the daily publish slot (no server-only import).
export const SITE_TIMEZONE = "Europe/Istanbul";
export const DEFAULT_SLOT_HOUR = 10;
const MAX_DAYS = 3660;

export class ScheduleExhaustedError extends Error {
  constructor() {
    super("No free publish slot found within the search window");
    this.name = "ScheduleExhaustedError";
  }
}

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: SITE_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: SITE_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

// YYYY-MM-DD of the calendar day in Europe/Istanbul.
export function istanbulDayKey(date: Date): string {
  return dayFormatter.format(date);
}

function parseDayKey(dayKey: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) throw new Error(`Invalid day key: ${dayKey}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

// Offset (ms) of Istanbul wall-clock time relative to UTC at the given instant.
function offsetAt(date: Date): number {
  const p = Object.fromEntries(
    partsFormatter.formatToParts(date).map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
    Number(p.second),
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// UTC instant at which Istanbul wall clock reads `hour`:00 on `dayKey`.
export function slotInstant(dayKey: string, hour = DEFAULT_SLOT_HOUR): Date {
  const [y, mo, d] = parseDayKey(dayKey);
  const wallAsUtc = Date.UTC(y, mo - 1, d, hour, 0, 0);
  let guess = wallAsUtc - offsetAt(new Date(wallAsUtc));
  // Second pass corrects the guess if the offset differs at the guessed instant.
  guess = wallAsUtc - offsetAt(new Date(guess));
  return new Date(guess);
}

export function addDays(dayKey: string, n: number): string {
  const [y, mo, d] = parseDayKey(dayKey);
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10);
}

// Earliest slot strictly after `now` on an Istanbul day not already taken.
export function nextFreeSlot(opts: {
  scheduled: Date[];
  now: Date;
  hour?: number;
}): Date {
  const hour = opts.hour ?? DEFAULT_SLOT_HOUR;
  if (Number.isNaN(opts.now.getTime())) {
    throw new TypeError("nextFreeSlot: `now` is not a valid Date");
  }
  // Invalid dates (e.g. from a malformed publishAt) cannot block a day; skip them.
  const taken = new Set(
    opts.scheduled
      .filter((d) => !Number.isNaN(d.getTime()))
      .map(istanbulDayKey),
  );
  let day = istanbulDayKey(opts.now);
  for (let i = 0; i < MAX_DAYS; i++) {
    if (!taken.has(day)) {
      const slot = slotInstant(day, hour);
      if (slot.getTime() > opts.now.getTime()) return slot;
    }
    day = addDays(day, 1);
  }
  throw new ScheduleExhaustedError();
}
