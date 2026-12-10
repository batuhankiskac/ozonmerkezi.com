// Consent'ten bağımsız anonim sayaç istemcisi. Çerez veya tanımlayıcı yok;
// gclid/gbraid/wbraid değerleri asla okunmaz ya da gönderilmez.
import {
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

function getSource(): SourceInfo {
  if (memorySource) return memorySource;
  const stored = readStore(SRC_KEY);
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as SourceInfo;
      if (parsed && typeof parsed.source === "string") {
        memorySource = parsed;
        return parsed;
      }
    } catch {
      // Bozuk kayıt yeniden sınıflandırılır.
    }
  }
  const info = classifySource(
    window.location.search,
    document.referrer,
    window.location.hostname,
  );
  memorySource = info;
  writeStore(SRC_KEY, JSON.stringify(info));
  return info;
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

// Oturumda en fazla bir kez landing gönderir.
export function trackLandingOnce() {
  if (memoryLanded || readStore(LANDING_KEY)) return;
  memoryLanded = true;
  writeStore(LANDING_KEY, "1");
  sendContactEvent("landing");
}
