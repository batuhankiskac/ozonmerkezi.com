import { NextRequest, NextResponse } from "next/server";
import {
  isBotUserAgent,
  MAX_BODY_BYTES,
  validatePayload,
} from "@/lib/contact-stats";
import { recordContactEvent } from "@/lib/contact-stats-server";
import { SITE_URL } from "@/lib/site";

// Anonim, tutarlı toplam sayaç: IP, User-Agent veya ziyaretçiye ait hiçbir
// değer saklanmaz. Yanıt her durumda 204'tür; ayrıntı sızdırılmaz.
const noContent = () => new NextResponse(null, { status: 204 });

function hostOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

function isSameOrigin(request: NextRequest): boolean {
  const source =
    hostOf(request.headers.get("origin")) ??
    hostOf(request.headers.get("referer"));
  if (!source) return false;
  const hosts = [
    request.headers.get("x-forwarded-host"),
    request.headers.get("host"),
    request.nextUrl.host,
    // Vekil sunucu Host başlığını değiştirse de sitenin kendi alan adı geçerlidir.
    new URL(SITE_URL).host,
  ].filter(Boolean) as string[];
  const norm = (h: string) =>
    h.split(",")[0].trim().toLowerCase().replace(/^www\./, "");
  return hosts.some((h) => norm(h) === norm(source));
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) return noContent();
    if (isBotUserAgent(request.headers.get("user-agent"))) return noContent();
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return noContent();
    const payload = validatePayload(JSON.parse(text));
    if (!payload) return noContent();
    await recordContactEvent(payload);
  } catch {
    // İstemciye hata göstermeyiz.
  }
  return noContent();
}
