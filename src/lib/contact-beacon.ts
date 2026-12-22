// Consent'ten bağımsız anonim sayaç istemcisi. Çerez veya tanımlayıcı yok;
// gclid/gbraid/wbraid değerleri asla okunmaz ya da gönderilmez.
import {
  bareHost,
  classifySource,
  type ContactEventName,
  type ContactSource,
} from "./contact-stats";

const ENDPOINT = "/api/olcum";
const SRC_KEY = "olcum_src";
const LANDING_KEY = "olcum_landing";

interface SourceInfo {
  source: ContactSource;
  campaign?: string;
}

let memorySource: SourceInfo | null = null;
let memoryLanded = false;

function readStore(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStore(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // sessionStorage kullanılamıyorsa bellekte tutulur.
  }
}

function currentSource(): SourceInfo {
  return classifySource(
    window.location.search,
    document.referrer,
    window.location.hostname,
  );
}

// An ad clicked in a tab that already visited the site starts a new visit.
// Reload and Back/Forward show an old address and do not.
function startsAdVisit(stored: SourceInfo): boolean {
  const now = currentSource();
  if (now.source !== "ads") return false;
  if (stored.source === "ads" && stored.campaign === now.campaign) return false;
  const [navigation] = performance.getEntriesByType("navigation");
  return (navigation as PerformanceNavigationTiming | undefined)?.type === "navigate";
}

function storedSource(): SourceInfo | null {
  try {
    const parsed = JSON.parse(readStore(SRC_KEY) ?? "null") as SourceInfo | null;
    return parsed && typeof parsed.source === "string" ? parsed : null;
  } catch {
    // Bozuk kayıt yeniden sınıflandırılır.
    return null;
  }
}

function getSource(): SourceInfo {
  if (memorySource) return memorySource;
  const stored = storedSource();
  if (stored && !startsAdVisit(stored)) {
    memorySource = stored;
    return stored;
  }
  if (stored) writeStore(LANDING_KEY, "");
  const info = currentSource();
  memorySource = info;
  writeStore(SRC_KEY, JSON.stringify(info));
  return info;
}

// A site link opened in a new tab: the visit was already counted in the first.
function continuesVisit(): boolean {
  if (getSource().source !== "direct" || !document.referrer) return false;
  return bareHost(new URL(document.referrer).hostname) === bareHost(window.location.hostname);
}

export function sendContactEvent(event: ContactEventName) {
  try {
    const { source, campaign } = getSource();
    const body = JSON.stringify({
      event,
      source,
      ...(campaign ? { campaign } : {}),
      path: window.location.pathname,
    });
    if (
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain" }))
    ) {
      return;
    }
    void fetch(ENDPOINT, {
      method: "POST",
      body,
      keepalive: true,
      headers: { "Content-Type": "text/plain" },
    }).catch(() => {});
  } catch {
    // Sayaç hiçbir zaman sayfayı bozmamalı.
  }
}

// Bir ziyarette (sekme oturumu) en fazla bir kez landing gönderir.
export function trackLandingOnce() {
  try {
    if (memoryLanded) return;
    memoryLanded = true;
    getSource(); // clears the mark below when a new ad visit starts
    if (readStore(LANDING_KEY)) return;
    writeStore(LANDING_KEY, "1");
    if (!continuesVisit()) sendContactEvent("landing");
  } catch {
    // Sayaç hiçbir zaman sayfayı bozmamalı.
  }
}
