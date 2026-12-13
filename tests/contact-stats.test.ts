import { describe, expect, it } from "vitest";
import {
  buildIncrementData,
  classifySource,
  encodePathKey,
  isBotUserAgent,
  istanbulDate,
  summarize,
  validatePayload,
} from "@/lib/contact-stats";

describe("classifySource", () => {
  it("reklam parametrelerini tanır ve yalnız sayısal kampanya kimliğini tutar", () => {
    expect(classifySource("?gclid=abc&gad_campaignid=123", "")).toEqual({
      source: "ads",
      campaign: "123",
    });
    expect(classifySource("?gbraid=x", "")).toEqual({ source: "ads" });
    expect(classifySource("?gad_campaignid=abc", "")).toEqual({ source: "ads" });
  });
  it("organik, doğrudan ve diğer", () => {
    expect(classifySource("", "https://www.google.com.tr/")).toEqual({
      source: "organic",
    });
    expect(classifySource("", "https://duckduckgo.com/")).toEqual({
      source: "organic",
    });
    expect(classifySource("", "")).toEqual({ source: "direct" });
    expect(classifySource("", "https://example.org/x")).toEqual({ source: "other" });
  });
  it("sosyal medya, kardeş site ve sitenin kendisi", () => {
    expect(classifySource("", "https://l.instagram.com/")).toEqual({ source: "instagram" });
    expect(classifySource("", "https://m.facebook.com/")).toEqual({ source: "social" });
    expect(classifySource("", "https://www.youtube.com/")).toEqual({ source: "youtube" });
    expect(classifySource("", "https://m.youtube.com/")).toEqual({ source: "youtube" });
    expect(classifySource("", "https://youtu.be/x")).toEqual({ source: "youtube" });
    expect(classifySource("", "https://t.co/abc")).toEqual({ source: "social" });
    expect(classifySource("", "https://www.siboklinik.com/x", "ozonmerkezi.com")).toEqual({
      source: "sister",
    });
    expect(classifySource("", "https://ozonmerkezi.com/", "www.ozonmerkezi.com")).toEqual({
      source: "direct",
    });
    // Reklam parametresi referrer'dan önce gelir.
    expect(
      classifySource("?gad_campaignid=5", "https://siboklinik.com/", "ozonmerkezi.com"),
    ).toEqual({ source: "ads", campaign: "5" });
    // Benzer ama farklı alan adları sosyal sayılmaz.
    expect(classifySource("", "https://notinstagram.com.evil.io/")).toEqual({ source: "other" });
  });
});

describe("classifySource utm_source", () => {
  it("instagram ve youtube ayrı kaynak, diğer sosyal ağlar social", () => {
    expect(classifySource("?utm_source=instagram", "")).toEqual({ source: "instagram" });
    expect(classifySource("?utm_source=IG", "")).toEqual({ source: "instagram" });
    expect(classifySource("?utm_source=youtube", "")).toEqual({ source: "youtube" });
    expect(classifySource("?utm_source=yt", "")).toEqual({ source: "youtube" });
    expect(classifySource("?utm_source=facebook", "")).toEqual({ source: "social" });
    expect(classifySource("?utm_source=tiktok", "")).toEqual({ source: "social" });
    expect(classifySource("?utm_source=newsletter", "")).toEqual({ source: "other" });
  });
  it("utm referrer'dan, reklam parametresi utm'den önce gelir", () => {
    expect(classifySource("?utm_source=instagram", "https://www.google.com/")).toEqual({
      source: "instagram",
    });
    expect(classifySource("?gclid=a&utm_source=instagram", "")).toEqual({ source: "ads" });
  });
});

describe("validatePayload", () => {
  const ok = { event: "phone", source: "ads", campaign: "42", path: "/a?x=1" };
  it("geçerli yükü temizler", () => {
    expect(validatePayload(ok)).toEqual({
      event: "phone",
      source: "ads",
      campaign: "42",
      path: "/a",
    });
  });
  it("instagram ve youtube kaynaklarını kabul eder", () => {
    expect(validatePayload({ ...ok, source: "instagram" })?.source).toBe("instagram");
    expect(validatePayload({ ...ok, source: "youtube" })?.source).toBe("youtube");
  });
  it("geçersizleri reddeder", () => {
    expect(validatePayload(null)).toBeNull();
    expect(validatePayload({ ...ok, event: "x" })).toBeNull();
    expect(validatePayload({ ...ok, source: "x" })).toBeNull();
    expect(validatePayload({ ...ok, campaign: "a1" })).toBeNull();
    expect(validatePayload({ ...ok, path: "a" })).toBeNull();
    expect(validatePayload({ ...ok, path: "/" + "a".repeat(200) })).toBeNull();
  });
});

describe("yardımcılar", () => {
  it("bot UA", () => {
    expect(isBotUserAgent("Googlebot/2.1")).toBe(true);
    expect(isBotUserAgent("Chrome-Lighthouse")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 iPhone")).toBe(false);
  });
  it("yol anahtarı nokta ve eğik çizgi içermez", () => {
    expect(encodePathKey("/a.b/c")).not.toMatch(/[./]/);
  });
  it("İstanbul günü UTC gece yarısını aşar", () => {
    expect(istanbulDate(new Date("2026-01-01T21:30:00Z"))).toBe("2026-01-02");
  });
  it("artırım nesnesi", () => {
    const inc = "INC";
    expect(
      buildIncrementData(
        { event: "whatsapp", source: "ads", campaign: "7", path: "/x" },
        "2026-01-02",
        inc,
      ),
    ).toEqual({
      date: "2026-01-02",
      totals: { "ads.whatsapp": inc },
      campaigns: { "7": { whatsapp: inc } },
      pages: { "%2Fx": { whatsapp: inc } },
    });
    const landing = buildIncrementData(
      { event: "landing", source: "direct", path: "/" },
      "d",
      inc,
    );
    expect(landing).toEqual({ date: "d", totals: { "direct.landing": inc } });
  });
});

describe("summarize", () => {
  it("günleri toplar", () => {
    const s = summarize([
      {
        date: "2026-01-01",
        totals: { "ads.landing": 10, "ads.phone": 2 },
        campaigns: { "7": { landing: 10, phone: 2 } },
        pages: { "%2Fa": { phone: 2 } },
      },
      {
        date: "2026-01-02",
        totals: { "ads.landing": 10, "ads.whatsapp": 3 },
        pages: { "%2Fa": { whatsapp: 3 }, "%2Fb": { phone: 1 } },
      },
    ]);
    expect(s.sources.ads).toEqual({ landing: 20, phone: 2, whatsapp: 3 });
    expect(s.campaigns).toEqual([{ id: "7", landing: 10, phone: 2, whatsapp: 0 }]);
    expect(s.pages[0]).toEqual({ path: "/a", phone: 2, whatsapp: 3 });
    expect(s.days[0].date).toBe("2026-01-02");
  });
});
