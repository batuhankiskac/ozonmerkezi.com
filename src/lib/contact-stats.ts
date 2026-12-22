// Anonim iletişim sayacı için saf yardımcılar (istemci ve sunucu ortak).
// Kişisel veri veya ziyaretçi başına değer içermez; yalnız toplam sayılar tutulur.

export const CONTACT_EVENTS = ["landing", "phone", "whatsapp"] as const;
// "view" counts a shown page; it is never part of the visit totals.
export const PAYLOAD_EVENTS = [...CONTACT_EVENTS, "view"] as const;
export const CONTACT_SOURCES = [
  "ads",
  "organic",
  "social",
  "sister",
  "direct",
  "other",
] as const;

export type ContactEventName = (typeof CONTACT_EVENTS)[number];
export type PayloadEventName = (typeof PAYLOAD_EVENTS)[number];
export type ContactSource = (typeof CONTACT_SOURCES)[number];

export interface ContactEventPayload {
  event: PayloadEventName;
  source: ContactSource;
  campaign?: string;
  path: string;
  // Page where the visit started; sent with clicks, optional for old pages.
  entry?: string;
}

export const MAX_BODY_BYTES = 1024;
const MAX_PATH_LENGTH = 200;
const BOT_PATTERN = /bot|crawl|spider|headless|lighthouse/i;
const ADS_PARAMS = ["gclid", "gbraid", "wbraid", "gad_source", "gad_campaignid"];
const SEARCH_HOST = /(^|\.)(google|bing|yandex|duckduckgo|yahoo|ecosia)\./i;
const SOCIAL_HOST =
  /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|youtube\.com|youtu\.be|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|tiktok\.com|pinterest\.com|whatsapp\.com|wa\.me|telegram\.org|t\.me)$/i;
// Aynı hekime ait dört site; biri diğerinden gelen ziyaretçi "kardeş site" sayılır.
export const SISTER_HOSTS = [
  "profdrmuharremkiskac.com",
  "siboklinik.com",
  "doktorhacamat.com",
  "ozonmerkezi.com",
] as const;

export const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  return BOT_PATTERN.test(userAgent ?? "");
}

// Landing URL'sinden trafik kaynağını sınıflandırır. gclid/gbraid/wbraid
// değerleri asla okunmaz; yalnız kampanya kimliği (rakam) döner.
// currentHost verilirse sitenin kendi sayfasından gelen referrer doğrudan sayılır.
export function classifySource(
  search: string,
  referrer: string,
  currentHost = "",
): { source: ContactSource; campaign?: string } {
  const params = new URLSearchParams(search);
  if (ADS_PARAMS.some((key) => params.has(key))) {
    const campaign = params.get("gad_campaignid") ?? "";
    return /^\d{1,20}$/.test(campaign)
      ? { source: "ads", campaign }
      : { source: "ads" };
  }
  if (!referrer) return { source: "direct" };
  try {
    const host = bareHost(new URL(referrer).hostname);
    if (currentHost && host === bareHost(currentHost)) return { source: "direct" };
    if ((SISTER_HOSTS as readonly string[]).includes(host)) return { source: "sister" };
    if (SEARCH_HOST.test(host)) return { source: "organic" };
    if (SOCIAL_HOST.test(host)) return { source: "social" };
  } catch {
    // Geçersiz referrer other sayılır.
  }
  return { source: "other" };
}

// Sorgu dizesini atıp yolu normalleştirir; geçersizse null.
export function cleanPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.split(/[?#]/)[0].replace(/(?<=[^/])\/+$/, "");
  if (!path.startsWith("/") || path.length > MAX_PATH_LENGTH) return null;
  return path;
}

export function validatePayload(body: unknown): ContactEventPayload | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { event, source, campaign, path, entry } = body as Record<string, unknown>;
  if (!PAYLOAD_EVENTS.includes(event as PayloadEventName)) return null;
  if (!CONTACT_SOURCES.includes(source as ContactSource)) return null;
  const cleaned = cleanPath(path);
  if (!cleaned) return null;
  const result: ContactEventPayload = {
    event: event as PayloadEventName,
    source: source as ContactSource,
    path: cleaned,
  };
  // A bad entry page only loses the entry; the event itself is still counted.
  const cleanedEntry = cleanPath(entry);
  if (cleanedEntry) result.entry = cleanedEntry;
  if (campaign !== undefined && campaign !== null) {
    if (typeof campaign !== "string" || !/^\d{1,20}$/.test(campaign)) {
      return null;
    }
    result.campaign = campaign;
  }
  return result;
}

// Firestore alan adı olarak güvenli yol: "/" ve "." kaçırılır, boş kalmaz.
export function encodePathKey(path: string): string {
  return encodeURIComponent(path).replace(/\./g, "%2E");
}

export function decodePathKey(key: string): string {
  try {
    return decodeURIComponent(key);
  } catch {
    return key;
  }
}

// Europe/Istanbul takvim günü (YYYY-MM-DD).
export function istanbulDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// Europe/Istanbul hour of the day as "00".."23".
export function istanbulHour(date: Date): string {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return hour.padStart(2, "0");
}

// set(..., { merge: true }) ile yazılacak artırım nesnesi.
// views: page views per page (not part of the visit totals).
// entries: per page where a visit began: visits by source plus the phone and
// WhatsApp clicks of those visits. hours: visits and clicks per hour of the day.
// The caller leaves out what is not a real page (includePage, includeEntry).
export function buildIncrementData<T>(
  payload: ContactEventPayload,
  date: string,
  inc: T,
  {
    hour,
    includePage = true,
    includeEntry = true,
  }: { hour?: string; includePage?: boolean; includeEntry?: boolean } = {},
): Record<string, unknown> {
  if (payload.event === "view") {
    return includePage
      ? { date, views: { [encodePathKey(payload.path)]: inc } }
      : { date };
  }
  const data: Record<string, unknown> = {
    date,
    totals: { [`${payload.source}.${payload.event}`]: inc },
  };
  if (payload.campaign) {
    data.campaigns = { [payload.campaign]: { [payload.event]: inc } };
  }
  if (includePage && payload.event !== "landing") {
    data.pages = { [encodePathKey(payload.path)]: { [payload.event]: inc } };
  }
  const landing = payload.event === "landing";
  const entry = landing ? payload.path : payload.entry;
  if (entry && includeEntry) {
    data.entries = {
      [encodePathKey(entry)]: { [landing ? payload.source : payload.event]: inc },
    };
  }
  if (hour) data.hours = { [hour]: { [payload.event]: inc } };
  return data;
}

// ---- Yönetim paneli toplulaştırması ----

type Counts<K extends string> = Partial<Record<K, number>>;

export interface DayDoc {
  date?: string;
  totals?: Record<string, number>;
  campaigns?: Record<string, Counts<ContactEventName>>;
  pages?: Record<string, Counts<ContactEventName>>;
  // Fields below exist only in days counted after the page detail was added.
  views?: Record<string, number>;
  entries?: Record<string, Counts<ContactSource | "phone" | "whatsapp">>;
  hours?: Record<string, Counts<ContactEventName>>;
}

export interface CountRow {
  landing: number;
  phone: number;
  whatsapp: number;
}

export interface PageRow {
  path: string;
  views: number;
  // Visits that began on this page, by where they came from.
  organic: number;
  ads: number;
  other: number;
  // Clicks made on this page.
  phone: number;
  whatsapp: number;
  // Clicks made by visits that began on this page.
  entryPhone: number;
  entryWhatsapp: number;
}

export type DayRow = { date: string; views: number } & CountRow;

export interface ContactSummary {
  sources: Record<ContactSource, CountRow>;
  total: CountRow;
  views: number;
  campaigns: Array<{ id: string } & CountRow>;
  pages: PageRow[];
  days: DayRow[];
  // 24 entries, hour "00" first.
  hours: CountRow[];
  // 7 entries, Monday first.
  weekdays: Array<{ views: number } & CountRow>;
  // First day with page, entry or hour counts; earlier days have none.
  detailFrom: string | null;
}

const emptyRow = (): CountRow => ({ landing: 0, phone: 0, whatsapp: 0 });
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const isMap = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

export function contactRate(row: CountRow): number {
  return row.landing > 0
    ? ((row.phone + row.whatsapp) / row.landing) * 100
    : 0;
}

const emptyPage = (path: string): PageRow => ({
  path,
  views: 0,
  organic: 0,
  ads: 0,
  other: 0,
  phone: 0,
  whatsapp: 0,
  entryPhone: 0,
  entryWhatsapp: 0,
});

// Monday = 0 ... Sunday = 6 for a YYYY-MM-DD date.
function weekdayIndex(date: string): number | null {
  const time = Date.parse(`${date}T12:00:00Z`);
  return Number.isNaN(time) ? null : (new Date(time).getUTCDay() + 6) % 7;
}

export function summarize(docs: DayDoc[]): ContactSummary {
  const sources = Object.fromEntries(
    CONTACT_SOURCES.map((s) => [s, emptyRow()]),
  ) as Record<ContactSource, CountRow>;
  const total = emptyRow();
  let views = 0;
  const campaigns = new Map<string, CountRow>();
  const pages = new Map<string, PageRow>();
  const page = (key: string) => {
    const path = decodePathKey(key);
    const row = pages.get(path) ?? emptyPage(path);
    pages.set(path, row);
    return row;
  };
  const days: DayRow[] = [];
  const hours = Array.from({ length: 24 }, emptyRow);
  const weekdays = Array.from({ length: 7 }, () => ({ views: 0, ...emptyRow() }));
  let detailFrom: string | null = null;

  for (const doc of docs) {
    const day: DayRow = { date: doc.date ?? "", views: 0, ...emptyRow() };
    for (const source of CONTACT_SOURCES) {
      for (const event of CONTACT_EVENTS) {
        const n = num(doc.totals?.[`${source}.${event}`]);
        sources[source][event] += n;
        day[event] += n;
      }
    }
    for (const [id, row] of Object.entries(doc.campaigns ?? {})) {
      const acc = campaigns.get(id) ?? emptyRow();
      for (const event of CONTACT_EVENTS) acc[event] += num(row?.[event]);
      campaigns.set(id, acc);
    }
    for (const [key, row] of Object.entries(doc.pages ?? {})) {
      const acc = page(key);
      acc.phone += num(row?.phone);
      acc.whatsapp += num(row?.whatsapp);
    }
    const viewMap = isMap(doc.views) ? doc.views : {};
    for (const [key, n] of Object.entries(viewMap)) {
      page(key).views += num(n);
      day.views += num(n);
    }
    const entryMap = isMap(doc.entries) ? doc.entries : {};
    for (const [key, row] of Object.entries(entryMap)) {
      const acc = page(key);
      acc.organic += num(row?.organic);
      acc.ads += num(row?.ads);
      acc.other +=
        num(row?.social) + num(row?.sister) + num(row?.direct) + num(row?.other);
      acc.entryPhone += num(row?.phone);
      acc.entryWhatsapp += num(row?.whatsapp);
    }
    const hourMap = isMap(doc.hours) ? doc.hours : {};
    for (const [hour, row] of Object.entries(hourMap)) {
      const index = Number(hour);
      if (!Number.isInteger(index) || index < 0 || index > 23) continue;
      for (const event of CONTACT_EVENTS) hours[index][event] += num(row?.[event]);
    }
    if (
      day.date &&
      (Object.keys(viewMap).length || Object.keys(entryMap).length || Object.keys(hourMap).length) &&
      (!detailFrom || day.date < detailFrom)
    ) {
      detailFrom = day.date;
    }
    const weekday = weekdayIndex(day.date);
    if (weekday !== null) {
      for (const event of CONTACT_EVENTS) weekdays[weekday][event] += day[event];
      weekdays[weekday].views += day.views;
    }
    for (const event of CONTACT_EVENTS) total[event] += day[event];
    views += day.views;
    days.push(day);
  }

  const clicks = (r: { phone: number; whatsapp: number }) => r.phone + r.whatsapp;
  const entries = (r: PageRow) => r.organic + r.ads + r.other;
  return {
    sources,
    total,
    views,
    campaigns: [...campaigns].map(([id, r]) => ({ id, ...r })).sort(
      (a, b) => clicks(b) - clicks(a) || b.landing - a.landing,
    ),
    pages: [...pages.values()].sort(
      (a, b) =>
        b.views - a.views ||
        entries(b) - entries(a) ||
        clicks(b) - clicks(a) ||
        a.path.localeCompare(b.path),
    ),
    days: days.sort((a, b) => b.date.localeCompare(a.date)),
    hours,
    weekdays,
    detailFrom,
  };
}

// ---- Period, filters and comparison for the admin page ----

export const PERIODS = [7, 30, 90] as const;
export const DEFAULT_PERIOD = 30;

export function parsePeriod(value: unknown): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return (PERIODS as readonly number[]).includes(n) ? n : DEFAULT_PERIOD;
}

export const PAGE_GROUPS = ["makale", "hizmet", "diger"] as const;
export type PageGroup = (typeof PAGE_GROUPS)[number];

export function pageGroup(path: string): PageGroup {
  if (path.startsWith("/makaleler/")) return "makale";
  if (path.startsWith("/hizmetler/")) return "hizmet";
  return "diger";
}

// null means no filter (all pages).
export function parseGroup(value: unknown): PageGroup | null {
  const v = Array.isArray(value) ? value[0] : value;
  return (PAGE_GROUPS as readonly string[]).includes(v as string) ? (v as PageGroup) : null;
}

// Percentage change against the previous period; null when there is nothing to compare.
export function changePercent(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}

// Calendar days (YYYY-MM-DD) of a period, newest first. skip moves it back by
// whole periods' worth of days, e.g. skip = days gives the previous period.
export function periodDates(days: number, skip = 0, now = new Date()): string[] {
  return Array.from({ length: days }, (_, i) =>
    istanbulDate(new Date(now.getTime() - (i + skip) * 86_400_000)),
  );
}

// Oldest first, with days that have no document shown as zeros.
export function fillDays(days: DayRow[], dates: string[]): DayRow[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  return [...dates]
    .sort()
    .map((date) => byDate.get(date) ?? { date, views: 0, ...emptyRow() });
}
