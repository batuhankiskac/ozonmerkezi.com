import { describe, expect, it } from "vitest";
import {
  buildIncrementData,
  changePercent,
  classifySource,
  encodePathKey,
  fillDays,
  isBotUserAgent,
  istanbulDate,
  istanbulHour,
  pageGroup,
  parseGroup,
  parsePeriod,
  periodDates,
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
    expect(classifySource("", "https://l.instagram.com/")).toEqual({ source: "social" });
    expect(classifySource("", "https://m.facebook.com/")).toEqual({ source: "social" });
    expect(classifySource("", "https://www.youtube.com/")).toEqual({ source: "social" });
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
  it("geçersizleri reddeder", () => {
    expect(validatePayload(null)).toBeNull();
    expect(validatePayload({ ...ok, event: "x" })).toBeNull();
    expect(validatePayload({ ...ok, source: "x" })).toBeNull();
    expect(validatePayload({ ...ok, campaign: "a1" })).toBeNull();
    expect(validatePayload({ ...ok, path: "a" })).toBeNull();
    expect(validatePayload({ ...ok, path: "/" + "a".repeat(200) })).toBeNull();
  });
  it("görüntüleme olayını ve giriş sayfasını kabul eder", () => {
    expect(validatePayload({ event: "view", source: "direct", path: "/a?x=1" })).toEqual({
      event: "view",
      source: "direct",
      path: "/a",
    });
    expect(validatePayload({ ...ok, entry: "/makaleler/b?x=1#y" })?.entry).toBe("/makaleler/b");
  });
  it("bozuk giriş sayfası olayı düşürmez, yalnız girişi atar", () => {
    for (const entry of ["b", 5, "/" + "a".repeat(200), null]) {
      expect(validatePayload({ ...ok, entry })).toEqual({
        event: "phone",
        source: "ads",
        campaign: "42",
        path: "/a",
      });
    }
  });
  it("giriş sayfası olmayan eski yükler çalışmaya devam eder", () => {
    expect(validatePayload({ event: "landing", source: "social", path: "/" })).toEqual({
      event: "landing",
      source: "social",
      path: "/",
    });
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
  it("İstanbul saati UTC'den üç saat ileridir ve gece yarısı 00 olur", () => {
    expect(istanbulHour(new Date("2026-01-01T21:30:00Z"))).toBe("00");
    expect(istanbulHour(new Date("2026-01-01T06:05:00Z"))).toBe("09");
    expect(istanbulHour(new Date("2026-01-01T20:59:00Z"))).toBe("23");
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
    expect(landing).toEqual({
      date: "d",
      totals: { "direct.landing": inc },
      entries: { "%2F": { direct: inc } },
    });
  });
  it("görüntüleme yalnız sayfa sayacına yazılır, ziyaret toplamına değil", () => {
    expect(
      buildIncrementData({ event: "view", source: "ads", campaign: "7", path: "/x" }, "d", "INC", { hour: "09" }),
    ).toEqual({ date: "d", views: { "%2Fx": "INC" } });
  });
  it("tıklama, ziyaretin başladığı sayfaya ve saate de yazılır", () => {
    expect(
      buildIncrementData(
        { event: "phone", source: "organic", path: "/b", entry: "/makaleler/a" },
        "d",
        "INC",
        { hour: "14" },
      ),
    ).toEqual({
      date: "d",
      totals: { "organic.phone": "INC" },
      pages: { "%2Fb": { phone: "INC" } },
      entries: { "%2Fmakaleler%2Fa": { phone: "INC" } },
      hours: { "14": { phone: "INC" } },
    });
  });
  it("eski sayfanın giriş sayfasız tıklaması giriş sayacına dokunmaz", () => {
    const data = buildIncrementData({ event: "whatsapp", source: "ads", path: "/b" }, "d", 1);
    expect(data).not.toHaveProperty("entries");
    expect(data).not.toHaveProperty("hours");
  });
  it("ziyaret, giriş sayfasını kaynağıyla ve saatini sayar", () => {
    const data = buildIncrementData(
      { event: "landing", source: "ads", campaign: "7", path: "/makaleler/a" },
      "d",
      1,
      { hour: "03" },
    );
    expect(data.entries).toEqual({ "%2Fmakaleler%2Fa": { ads: 1 } });
    expect(data.hours).toEqual({ "03": { landing: 1 } });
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
    expect(s.pages[0]).toMatchObject({ path: "/a", phone: 2, whatsapp: 3, views: 0 });
    expect(s.days[0].date).toBe("2026-01-02");
    expect(s.total).toEqual({ landing: 20, phone: 2, whatsapp: 3 });
  });

  it("eski günlerde yeni alanlar yoksa sıfır sayar ve veri tarihi boş kalır", () => {
    const s = summarize([{ date: "2026-01-01", totals: { "ads.landing": 4 } }]);
    expect(s.views).toBe(0);
    expect(s.detailFrom).toBeNull();
    expect(s.hours.every((h) => h.landing === 0)).toBe(true);
    expect(s.days[0]).toMatchObject({ landing: 4, views: 0 });
  });

  it("bozuk alanlar toplamı bozmaz", () => {
    const bad = {
      date: "2026-01-01",
      views: "x",
      entries: { "%2Fa": { organic: "5", ads: NaN } },
      hours: { "99": { landing: 3 }, abc: { landing: 3 }, "07": null },
    } as never;
    const s = summarize([bad]);
    expect(s.views).toBe(0);
    expect(s.pages[0]).toMatchObject({ organic: 0, ads: 0 });
    expect(s.hours.reduce((n, h) => n + h.landing, 0)).toBe(0);
  });

  it("sayfa, giriş, saat ve haftanın günü sayılarını toplar", () => {
    const s = summarize([
      {
        date: "2026-01-05", // Monday
        totals: { "organic.landing": 3, "ads.landing": 1, "organic.phone": 1 },
        views: { "%2Fmakaleler%2Fa": 5, "%2F": 2 },
        entries: {
          "%2Fmakaleler%2Fa": { organic: 2, ads: 1, direct: 1, social: 1, phone: 1 },
        },
        pages: { "%2Fmakaleler%2Fa": { phone: 1 } },
        hours: { "09": { landing: 3, phone: 1 }, "21": { landing: 1 } },
      },
      {
        date: "2026-01-04", // Sunday, before the detail existed
        totals: { "direct.landing": 6 },
      },
    ]);
    expect(s.views).toBe(7);
    expect(s.detailFrom).toBe("2026-01-05");
    expect(s.pages.map((p) => p.path)).toEqual(["/makaleler/a", "/"]);
    expect(s.pages[0]).toEqual({
      path: "/makaleler/a",
      views: 5,
      organic: 2,
      ads: 1,
      other: 2,
      phone: 1,
      whatsapp: 0,
      entryPhone: 1,
      entryWhatsapp: 0,
    });
    expect(s.hours[9]).toEqual({ landing: 3, phone: 1, whatsapp: 0 });
    expect(s.hours[21].landing).toBe(1);
    expect(s.weekdays[0]).toMatchObject({ landing: 4, views: 7 });
    expect(s.weekdays[6]).toMatchObject({ landing: 6, views: 0 });
    expect(s.days.map((d) => d.views)).toEqual([7, 0]);
  });

  it("sayfa listesi 10'da kesilmez ve görüntülemeye göre sıralanır", () => {
    const views = Object.fromEntries(
      Array.from({ length: 25 }, (_, i) => [`%2Fmakaleler%2Fm${i}`, i + 1]),
    );
    const s = summarize([{ date: "2026-01-01", views }]);
    expect(s.pages).toHaveLength(25);
    expect(s.pages[0].path).toBe("/makaleler/m24");
  });
});

describe("dönem yardımcıları", () => {
  it("dönem yalnız 7, 30 ve 90 olabilir", () => {
    expect(parsePeriod("7")).toBe(7);
    expect(parsePeriod(["90", "7"])).toBe(90);
    for (const bad of [undefined, "", "0", "31", "-7", "abc", "7; drop", "1e2"]) {
      expect(parsePeriod(bad)).toBe(30);
    }
  });
  it("sayfa grubu süzgeci doğrulanır", () => {
    expect(parseGroup("makale")).toBe("makale");
    expect(parseGroup("x")).toBeNull();
    expect(parseGroup(undefined)).toBeNull();
    expect(pageGroup("/makaleler/a")).toBe("makale");
    expect(pageGroup("/hizmetler/a")).toBe("hizmet");
    expect(pageGroup("/makaleler")).toBe("diger");
    expect(pageGroup("/diğer")).toBe("diger");
  });
  it("değişim yüzdesi", () => {
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
    expect(changePercent(5, 0)).toBeNull();
  });
  it("dönem günleri ve boş günlerin sıfırla doldurulması", () => {
    const now = new Date("2026-01-03T12:00:00Z");
    expect(periodDates(3, 0, now)).toEqual(["2026-01-03", "2026-01-02", "2026-01-01"]);
    expect(periodDates(2, 3, now)).toEqual(["2025-12-31", "2025-12-30"]);
    const filled = fillDays(
      [{ date: "2026-01-02", views: 4, landing: 2, phone: 1, whatsapp: 0 }],
      periodDates(3, 0, now),
    );
    expect(filled.map((d) => [d.date, d.landing])).toEqual([
      ["2026-01-01", 0],
      ["2026-01-02", 2],
      ["2026-01-03", 0],
    ]);
  });
});

describe("only real pages become keys", () => {
  const inc = "INC";
  it("an unknown page is counted in the totals, hours and nothing else", () => {
    const data = buildIncrementData(
      { event: "phone", source: "ads", path: "/yok", entry: "/yok2" },
      "d",
      inc,
      { hour: "10", includePage: false, includeEntry: false },
    );
    expect(data).toEqual({
      date: "d",
      totals: { "ads.phone": inc },
      hours: { "10": { phone: inc } },
    });
  });
  it("a view of an unknown page stores nothing per page", () => {
    expect(
      buildIncrementData({ event: "view", source: "ads", path: "/yok" }, "d", inc, {
        includePage: false,
      }),
    ).toEqual({ date: "d" });
  });
});
