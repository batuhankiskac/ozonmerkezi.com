import { describe, expect, it, vi } from "vitest";
import {
  REFERENCES,
  SERVICES,
  SERVICES_INDEX,
  getService,
  serviceBodyText,
  servicePath,
  wordCount,
} from "@/data/services";
import { serviceLinkFor } from "@/data/service-links";
import site from "@/data/site.json";
import { pageMetadata } from "@/lib/metadata";
import { serviceSchema } from "@/lib/schema";
import { SITE_URL } from "@/lib/site";

// Site haritası Firestore'a gitmeden test edilir.
vi.mock("@/lib/content", () => ({
  getArticles: async () => [],
  getVideos: async () => [],
}));

const EXPECTED_SLUGS = [
  "major-ozon-tedavisi",
  "ozonlu-serum-fizyolojik",
  "rektal-ozon",
  "lokal-ozon-uygulamalari",
  "agri-tedavisinde-ozon",
  "omuz-agrisinda-ozon",
  "karpal-tunel-sendromunda-ozon",
  "plantar-fasiitte-ozon",
  "miyofasiyal-agri-sendromunda-ozon",
  "fibromiyaljide-ozon",
  "diyabetik-ayakta-ozon",
  "diyabette-ozon",
  "koroner-arter-hastaliginda-ozon",
  "periferik-arter-hastaliginda-ozon",
];

// Reklam dili ve sahibin istemediği ayrıntılar. "tek" yalnız tam kelime olarak
// aranır ("tekrar" geçerlidir); diğerleri ek almış halleriyle de yakalanır.
const FORBIDDEN = [
  /(^|[^\p{L}])en iyi/iu,
  /(^|[^\p{L}])tek(?![\p{L}])/iu,
  /(^|[^\p{L}])garanti/iu,
  /(^|[^\p{L}])kesin/iu,
  /(^|[^\p{L}])kalıcı/iu,
  /(^|[^\p{L}])mucize/iu,
  /(^|[^\p{L}])tedavi eder/iu,
  /(^|[^\p{L}])şifa/iu,
  /(^|[^\p{L}])kanıtlanmış/iu,
  /(^|[^\p{L}])ameliyatsız çözüm/iu,
  /(^|[^\p{L}])komplikasyon/iu,
  /(^|[^\p{L}])morarma/iu,
  /(^|[^\p{L}])yan etki/iu,
];

function fullTitle(title: string, description: string, path: string): string {
  const metadata = pageMetadata({ title, description, path });
  return String(metadata.openGraph?.title);
}

describe("hizmet sayfaları: adresler", () => {
  it("14 sayfa beklenen kalıcı slug'larla tanımlıdır", () => {
    expect(SERVICES.map((service) => service.slug)).toEqual(EXPECTED_SLUGS);
  });

  it("slug'lar benzersiz ve Türkçe-ASCII biçimindedir", () => {
    const slugs = SERVICES.map((service) => service.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("ilgili hizmet bağlantıları 2-3 tanedir ve geçerli sayfalara gider", () => {
    for (const service of SERVICES) {
      expect(service.related.length).toBeGreaterThanOrEqual(2);
      expect(service.related.length).toBeLessThanOrEqual(3);
      for (const slug of service.related) {
        expect(slug).not.toBe(service.slug);
        expect(getService(slug)).toBeDefined();
      }
    }
  });
});

describe("hizmet sayfaları: SEO", () => {
  it("title en çok 60 karakterdir ve kesilmez", () => {
    for (const service of SERVICES) {
      const title = fullTitle(service.seoTitle, service.description, servicePath(service.slug));
      expect(title.length, service.slug).toBeLessThanOrEqual(60);
      expect(title.startsWith(service.seoTitle), service.slug).toBe(true);
    }
    const index = fullTitle(SERVICES_INDEX.seoTitle, SERVICES_INDEX.description, "/hizmetler");
    expect(index.length).toBeLessThanOrEqual(60);
  });

  it("meta açıklama 140-155 karakterdir", () => {
    for (const item of [...SERVICES, SERVICES_INDEX]) {
      expect(item.description.length, item.description).toBeGreaterThanOrEqual(140);
      expect(item.description.length, item.description).toBeLessThanOrEqual(155);
    }
  });

  it("canonical adres sayfanın kendi yoludur", () => {
    for (const service of SERVICES) {
      const path = servicePath(service.slug);
      const metadata = pageMetadata({ title: service.seoTitle, description: service.description, path });
      expect(metadata.alternates?.canonical).toBe(path);
    }
  });

  it("FAQPage şeması görünen SSS ile aynıdır", () => {
    for (const service of SERVICES) {
      const schema = serviceSchema({
        path: servicePath(service.slug),
        title: service.title,
        description: service.description,
        therapyName: service.therapyName,
        faq: service.faq,
        citations: [],
        lastReviewed: "2026-12-13",
      });
      const types = schema["@graph"].map((node) => (node as { "@type"?: string })["@type"]);
      expect(types).toEqual(["MedicalWebPage", "MedicalTherapy", "BreadcrumbList", "FAQPage"]);
      const faq = schema["@graph"][3] as {
        mainEntity: { name: string; acceptedAnswer: { text: string } }[];
      };
      expect(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(
        service.faq.map((item) => [item.question, item.answer]),
      );
    }
  });

  it("site haritası liste sayfasını ve tüm hizmet sayfasını içerir", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const urls = (await sitemap()).map((entry) => entry.url);
    const expected = ["/hizmetler", ...EXPECTED_SLUGS.map((slug) => `/hizmetler/${slug}`)];
    for (const path of expected) expect(urls).toContain(`${SITE_URL}${path}`);
  });

  it("menü ve alt bilgi /hizmetler sayfasına bağlanır", () => {
    expect(site.navigation.map((link) => link.href)).toContain("/hizmetler");
    expect(site.footer.links.map((link) => link.href)).toContain("/hizmetler");
  });
});

describe("hizmet sayfaları: içerik", () => {
  it("her sayfa 800-1200 kelimedir", () => {
    for (const service of SERVICES) {
      const words = wordCount(serviceBodyText(service));
      expect(words, service.slug).toBeGreaterThanOrEqual(800);
      expect(words, service.slug).toBeLessThanOrEqual(1200);
    }
  });

  it("metinde yasaklı ifade yoktur", () => {
    for (const service of SERVICES) {
      const text = [
        service.title,
        service.seoTitle,
        service.description,
        service.cardText,
        serviceBodyText(service),
      ].join("\n");
      for (const pattern of FORBIDDEN) {
        expect(text.match(pattern)?.[0] ?? null, `${service.slug}: ${pattern}`).toBeNull();
      }
    }
  });

  it("zorunlu soru başlıkları ve 3-4 SSS bulunur", () => {
    for (const service of SERVICES) {
      const headings = service.sections.map((section) => section.heading);
      expect(headings.every((heading) => heading.endsWith("?")), service.slug).toBe(true);
      expect(headings.some((h) => h.endsWith("nedir?"))).toBe(true);
      expect(headings.some((h) => /nasıl (uygulanır|yapılır)\?$/.test(h))).toBe(true);
      expect(headings.some((h) => /hangi (durumlarda|amaçlarla)/.test(h))).toBe(true);
      expect(headings).toContain("Bilimsel çalışmalar ne diyor?");
      expect(headings.some((h) => h.endsWith("kimler için uygundur?"))).toBe(true);
      expect(headings).toContain("Seans sayısı ne kadar?");
      expect(service.faq.length).toBeGreaterThanOrEqual(3);
      expect(service.faq.length).toBeLessThanOrEqual(4);
    }
  });

  it("her sayfada 3-6 doğrulanmış PubMed kaynağı vardır ve metindeki [n] atıfları karşılıklıdır", () => {
    for (const service of SERVICES) {
      expect(service.references.length).toBeGreaterThanOrEqual(3);
      expect(service.references.length).toBeLessThanOrEqual(6);
      expect(new Set(service.references).size).toBe(service.references.length);
      for (const pmid of service.references) {
        expect(pmid).toMatch(/^\d{6,9}$/);
        expect(REFERENCES[pmid]?.pmid, pmid).toBe(pmid);
      }
      const cited = new Set(
        [...serviceBodyText(service).matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])),
      );
      expect([...cited].sort((a, b) => a - b)).toEqual(
        service.references.map((_, index) => index + 1),
      );
    }
  });
});

describe("makale → hizmet sayfası eşlemesi", () => {
  const cases: [string, string][] = [
    ["Diyabet, İnsülin Direnci ve Diyabetik Ayak Yaralarında Ozon Tedavisi", "/hizmetler/diyabetik-ayakta-ozon"],
    ["Bel, Boyun Fıtıkları ve Kireçlenmelerde Lokal Ozon Tedavisi", "/hizmetler/agri-tedavisinde-ozon"],
    ["Rektal Ozon Tedavisi Nedir?", "/hizmetler/rektal-ozon"],
    ["Ozon Torbası Tedavisi Nedir?", "/hizmetler/lokal-ozon-uygulamalari"],
    ["Ozonlu Yağ Nedir?", "/hizmetler/lokal-ozon-uygulamalari"],
    ["Kronik Yorgunluk ve Otoimmün Hastalıklarda Majör Ozon Tedavisinin Gücü", "/hizmetler/major-ozon-tedavisi"],
    ["Tenisçi Dirseğinde Ozon Tedavisi (Lateral Epikondilit)", "/hizmetler/agri-tedavisinde-ozon"],
    ["Periferik Arter Hastalığında Ozon Tedavisi", "/hizmetler/periferik-arter-hastaliginda-ozon"],
    ["Fibromiyalji ve Ozon Tedavisi", "/hizmetler/fibromiyaljide-ozon"],
    ["Karpal Tünel Sendromunda Ozon", "/hizmetler/karpal-tunel-sendromunda-ozon"],
    ["Topuk Dikeni ve Plantar Fasiit", "/hizmetler/plantar-fasiitte-ozon"],
    ["Donuk Omuz Tedavisinde Ozon", "/hizmetler/omuz-agrisinda-ozon"],
    ["Miyofasiyal Ağrı Sendromu ve Tetik Noktalar", "/hizmetler/miyofasiyal-agri-sendromunda-ozon"],
  ];

  it.each(cases)("%s", (title, href) => {
    expect(serviceLinkFor({ title }).href).toBe(href);
  });

  it("eşleşme yoksa hizmetler listesine bağlanır", () => {
    expect(serviceLinkFor({ title: "Tıbbi Ozon Nasıl Üretilir?" }).href).toBe("/hizmetler");
  });
});
