import { describe, expect, it } from "vitest";
import { OTHER_SITES, sisterSiteFor } from "@/data/sister-sites";
import { SITE_URL } from "@/lib/site";

describe("sister sites", () => {
  it("sitenin kendisini listelemez", () => {
    expect(OTHER_SITES).toHaveLength(3);
    expect(OTHER_SITES.some((s) => s.href === SITE_URL)).toBe(false);
  });
  it("başlığa göre ilgili siteyi bulur", () => {
    const pick = (t: string) => sisterSiteFor(t)?.href ?? null;
    const others = OTHER_SITES.map((s) => s.href);
    for (const [title, host] of [
      ["SİBO (İNCE BAĞIRSAKTA AŞIRI BAKTERİ ÇOĞALMASI) TANI VE YÖNETİMİ", "https://siboklinik.com"],
      ["OZON TEDAVİSİ (OZONTERAPİ)", "https://ozonmerkezi.com"],
      ["KUPA TEDAVİSİ (HACAMAT)", "https://doktorhacamat.com"],
    ] as const) {
      expect(pick(title)).toBe(others.includes(host) ? host : null);
    }
    expect(pick("TİROİD HASTALIKLARI TANI, TAKİP VE TEDAVİSİ")).toBeNull();
  });
});
