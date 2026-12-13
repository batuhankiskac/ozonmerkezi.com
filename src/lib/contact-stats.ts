// Anonim iletişim sayacı için saf yardımcılar (istemci ve sunucu ortak).
// Kişisel veri veya ziyaretçi başına değer içermez; yalnız toplam sayılar tutulur.

export const CONTACT_EVENTS = ["landing", "phone", "whatsapp"] as const;
export const CONTACT_SOURCES = [
  "ads",
  "organic",
  "social",
  "instagram",
  "youtube",
  "sister",
  "direct",
  "other",
] as const;

export type ContactEventName = (typeof CONTACT_EVENTS)[number];
export type ContactSource = (typeof CONTACT_SOURCES)[number];

export interface ContactEventPayload {
  event: ContactEventName;
  source: ContactSource;
  campaign?: string;
  path: string;
}

export const MAX_BODY_BYTES = 1024;
const MAX_PATH_LENGTH = 200;
const BOT_PATTERN = /bot|crawl|spider|headless|lighthouse/i;
const ADS_PARAMS = ["gclid", "gbraid", "wbraid", "gad_source", "gad_campaignid"];
const SEARCH_HOST = /(^|\.)(google|bing|yandex|duckduckgo|yahoo|ecosia)\./i;
const SOCIAL_HOST =
  /(^|\.)(facebook\.com|fb\.com|fb\.me|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|tiktok\.com|pinterest\.com|whatsapp\.com|wa\.me|telegram\.org|t\.me)$/i;
const INSTAGRAM_HOST = /(^|\.)(instagram\.com|ig\.me)$/i;
const YOUTUBE_HOST = /(^|\.)(youtube\.com|youtu\.be)$/i;
const UTM_INSTAGRAM = ["instagram", "ig"];
const UTM_YOUTUBE = ["youtube", "yt"];
const UTM_SOCIAL = [
  "facebook",
  "fb",
  "tiktok",
  "twitter",
  "x",
  "linkedin",
  "whatsapp",
  "telegram",
  "pinterest",
  "threads",
  "snapchat",
];
// Aynı hekime ait dört site; biri diğerinden gelen ziyaretçi "kardeş site" sayılır.
export const SISTER_HOSTS = [
  "profdrmuharremkiskac.com",
  "siboklinik.com",
  "doktorhacamat.com",
  "ozonmerkezi.com",
] as const;

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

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
  // utm_source yalnız sınıfa çevrilir; değerin kendisi saklanmaz. Instagram
  // uygulama içi tarayıcısı referrer göndermediği için asıl yol budur.
  const utm = (params.get("utm_source") ?? "").trim().toLowerCase();
  if (utm) {
    if (UTM_INSTAGRAM.includes(utm)) return { source: "instagram" };
    if (UTM_YOUTUBE.includes(utm)) return { source: "youtube" };
    if (UTM_SOCIAL.includes(utm)) return { source: "social" };
    return { source: "other" };
  }
  if (!referrer) return { source: "direct" };
  try {
    const host = bareHost(new URL(referrer).hostname);
    if (currentHost && host === bareHost(currentHost)) return { source: "direct" };
    if ((SISTER_HOSTS as readonly string[]).includes(host)) return { source: "sister" };
    if (INSTAGRAM_HOST.test(host)) return { source: "instagram" };
    if (YOUTUBE_HOST.test(host)) return { source: "youtube" };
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
  const path = value.split(/[?#]/)[0];
  if (!path.startsWith("/") || path.length > MAX_PATH_LENGTH) return null;
  return path;
}

export function validatePayload(body: unknown): ContactEventPayload | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { event, source, campaign, path } = body as Record<string, unknown>;
  if (!CONTACT_EVENTS.includes(event as ContactEventName)) return null;
  if (!CONTACT_SOURCES.includes(source as ContactSource)) return null;
  const cleaned = cleanPath(path);
  if (!cleaned) return null;
  const result: ContactEventPayload = {
    event: event as ContactEventName,
    source: source as ContactSource,
    path: cleaned,
  };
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

// set(..., { merge: true }) ile yazılacak artırım nesnesi.
export function buildIncrementData<T>(
  payload: ContactEventPayload,
  date: string,
  inc: T,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    date,
    totals: { [`${payload.source}.${payload.event}`]: inc },
  };
  if (payload.campaign) {
    data.campaigns = { [payload.campaign]: { [payload.event]: inc } };
  }
  if (payload.event !== "landing") {
    data.pages = { [encodePathKey(payload.path)]: { [payload.event]: inc } };
  }
  return data;
}

// ---- Yönetim paneli toplulaştırması ----

export interface DayDoc {
  date?: string;
  totals?: Record<string, number>;
  campaigns?: Record<string, Partial<Record<ContactEventName, number>>>;
  pages?: Record<string, Partial<Record<ContactEventName, number>>>;
}

export interface CountRow {
  landing: number;
  phone: number;
  whatsapp: number;
}

export interface ContactSummary {
  sources: Record<ContactSource, CountRow>;
  campaigns: Array<{ id: string } & CountRow>;
  pages: Array<{ path: string; phone: number; whatsapp: number }>;
  days: Array<{ date: string } & CountRow>;
}

const emptyRow = (): CountRow => ({ landing: 0, phone: 0, whatsapp: 0 });
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function contactRate(row: CountRow): number {
  return row.landing > 0
    ? ((row.phone + row.whatsapp) / row.landing) * 100
    : 0;
}

export function summarize(docs: DayDoc[]): ContactSummary {
  const sources = Object.fromEntries(
    CONTACT_SOURCES.map((s) => [s, emptyRow()]),
  ) as Record<ContactSource, CountRow>;
  const campaigns = new Map<string, CountRow>();
  const pages = new Map<string, { phone: number; whatsapp: number }>();
  const days: ContactSummary["days"] = [];

  for (const doc of docs) {
    const day = { date: doc.date ?? "", ...emptyRow() };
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
      const path = decodePathKey(key);
      const acc = pages.get(path) ?? { phone: 0, whatsapp: 0 };
      acc.phone += num(row?.phone);
      acc.whatsapp += num(row?.whatsapp);
      pages.set(path, acc);
    }
    days.push(day);
  }

  const clicks = (r: { phone: number; whatsapp: number }) => r.phone + r.whatsapp;
  return {
    sources,
    campaigns: [...campaigns].map(([id, r]) => ({ id, ...r })).sort(
      (a, b) => clicks(b) - clicks(a) || b.landing - a.landing,
    ),
    pages: [...pages]
      .map(([path, r]) => ({ path, ...r }))
      .sort((a, b) => clicks(b) - clicks(a))
      .slice(0, 10),
    days: days.sort((a, b) => b.date.localeCompare(a.date)),
  };
}
