import { describe, expect, it } from "vitest";
import { assignSlugs, baseSlug, isValidSlug, slugify } from "@/lib/slug";
import { relatedArticles } from "@/lib/related";
import { citationParts, cleanCitation, sitePath } from "@/lib/markdown-media";
import { excerpt, stripMarkdown } from "@/lib/text";
import { extractYoutubeId } from "@/lib/youtube";
import { pageMetadata, SITE_NAME } from "@/lib/metadata";
import { articleSchema, clinicSchema, jsonLd, CLINIC_ID } from "@/lib/schema";

describe("slugify", () => {
  it("Türkçe karakterleri ASCII'ye çevirir", () => {
    expect(slugify("Nöralterapi Kimlere Yapılmaz? Olası Yan Etkiler")).toBe(
      "noralterapi-kimlere-yapilmaz-olasi-yan-etkiler",
    );
    expect(slugify("İNSÜLİN DİRENCİ ve Çölyak Şüphesi")).toBe(
      "insulin-direnci-ve-colyak-suphesi",
    );
  });

  it("uzun başlığı kelime sınırında 80 karakterde keser", () => {
    const slug = slugify("kelime ".repeat(40));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
    expect(isValidSlug(slug)).toBe(true);
  });

  it("geçersiz kayıtlı slug yerine başlıktan türetir", () => {
    expect(baseSlug({ id: "X1", title: "Ozon Nedir", slug: "Bad Slug" })).toBe("ozon-nedir");
    expect(baseSlug({ id: "X1", title: "Ozon Nedir", slug: "ozon" })).toBe("ozon");
    expect(baseSlug({ id: "AbC", title: "???" })).toBe("abc");
  });
});

describe("assignSlugs", () => {
  it("çakışmada en eski makale yalın slug'ı alır, sonrakiler -2, -3", () => {
    const slugs = assignSlugs([
      { id: "c", title: "SIBO Nedir", createdAt: "2026-03-01" },
      { id: "a", title: "SIBO Nedir", createdAt: "2026-01-01" },
      { id: "b", title: "sibo nedir", createdAt: "2026-02-01" },
    ]);
    expect(slugs.get("a")).toBe("sibo-nedir");
    expect(slugs.get("b")).toBe("sibo-nedir-2");
    expect(slugs.get("c")).toBe("sibo-nedir-3");
  });

  it("türetilmiş slug kayıtlı slug'la çakışınca da benzersiz kalır", () => {
    const slugs = assignSlugs([
      { id: "a", title: "Başka Başlık", slug: "ozon-nedir", createdAt: "2026-01-01" },
      { id: "b", title: "Ozon Nedir", createdAt: "2026-02-01" },
    ]);
    expect(new Set(slugs.values()).size).toBe(2);
    expect(slugs.get("a")).toBe("ozon-nedir");
  });
});

describe("relatedArticles", () => {
  const all = [
    { id: "1", title: "Tiroid Nodülü Belirtileri" },
    { id: "2", title: "Diyabet Diyeti" },
    { id: "3", title: "Hashimoto Tiroiditi ve Tiroid Hormonları" },
    { id: "4", title: "Kolesterol Yüksekliği" },
  ];

  it("ortak anlamlı kelimesi olanları öne alır, kendisini hariç tutar", () => {
    const result = relatedArticles({ id: "1", title: "Tiroid Nodülü Belirtileri" }, all, 2);
    expect(result.map((a) => a.id)).toEqual(["3", "2"]);
  });

  it("eşleşme yoksa en yenilere düşer", () => {
    const result = relatedArticles({ id: "x", title: "Hacamat" }, all, 3);
    expect(result.map((a) => a.id)).toEqual(["1", "2", "3"]);
  });
});

describe("kaynakça (BH-1)", () => {
  it("sonu ) ile biten dengeli parantezli URL'yi kesmez", () => {
    expect(citationParts("Bkz. https://tr.wikipedia.org/wiki/Foo_(bar) ve")).toEqual([
      "Bkz. ",
      "https://tr.wikipedia.org/wiki/Foo_(bar)",
      " ve",
    ]);
  });

  it("cümleyi kapatan parantezi URL'ye katmaz", () => {
    expect(citationParts("(bkz. https://x.com/a)")).toEqual([
      "(bkz. ",
      "https://x.com/a",
      ")",
    ]);
  });

  it("ham numara ve markdown vurgularını temizler, URL'ye dokunmaz", () => {
    expect(
      cleanCitation("1.  **Bocci V, et al.** *Ozone therapy*. https://doi.org/10.1/a_b_c"),
    ).toBe("Bocci V, et al. Ozone therapy. https://doi.org/10.1/a_b_c");
  });
});

describe("stripMarkdown (BH-2)", () => {
  it("parantezli bağlantı adresinden artık ) bırakmaz", () => {
    expect(stripMarkdown("[a](https://x.com/Foo_(bar)) sonra")).toBe("a sonra");
    expect(excerpt("![g](https://x.com/i_(1).png) metin")).toBe("g metin");
  });
});

describe("extractYoutubeId (BH-3)", () => {
  const id = "dQw4w9WgXcQ";
  it.each([
    `youtube.com/watch?v=${id}`,
    `www.youtube.com/watch?v=${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://m.youtu.be/${id}`,
    `https://youtube.com/v/${id}`,
    `  https://youtu.be/${id}  `,
  ])("kabul eder: %s", (input) => {
    expect(extractYoutubeId(input)).toBe(id);
  });

  it.each([
    `https://notyoutube.com/watch?v=${id}`,
    `javascript://youtube.com/watch?v=${id}`,
    `ftp://youtube.com/watch?v=${id}`,
  ])("reddeder: %s", (input) => {
    expect(extractYoutubeId(input)).toBeNull();
  });
});

describe("pageMetadata başlık uzunluğu", () => {
  it("kısa başlığa site adını ekler", () => {
    const meta = pageMetadata({ title: "Makaleler", description: "d", path: "/makaleler" });
    expect(meta.title).toBe("Makaleler");
    expect(meta.openGraph?.title).toBe(`Makaleler | ${SITE_NAME}`);
  });

  it("60 karakteri aşan başlığı sözcük sınırında keser", () => {
    const meta = pageMetadata({
      title: "Kronik Yorgunluk ve Otoimmün Hastalıklarda Majör Ozon Tedavisinin Gücü",
      description: "d",
      path: "/x",
    });
    const title = (meta.title as { absolute: string }).absolute;
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title.endsWith("…")).toBe(true);
  });

  it("site adıyla 60 karakteri aşan başlığı site adı olmadan kullanır", () => {
    const title = "Hashimoto Tiroiditi Belirtileri, Tahlilleri ve Takip Süreci";
    const meta = pageMetadata({ title, description: "d", path: "/x" });
    expect(meta.title).toEqual({ absolute: title });
    expect(meta.openGraph?.title).toBe(title);
  });
});

describe("sitePath (kendi alan adı bağlantıları)", () => {
  it("ozonmerkezi.com ve www bağlantılarını göreli yola çevirir", () => {
    expect(sitePath("https://ozonmerkezi.com/makaleler/x?a=1#b")).toBe("/makaleler/x?a=1#b");
    expect(sitePath("https://www.ozonmerkezi.com/iletisim")).toBe("/iletisim");
    expect(sitePath("https://example.com/x")).toBeNull();
    expect(sitePath("https://ozonmerkezi.com.evil.com/x")).toBeNull();
  });
});

describe("yapılandırılmış veri", () => {
  const schema = articleSchema({
    path: "/makaleler/ornek",
    title: "Örnek </script> Başlık",
    description: "Açıklama",
    imageUrl: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
  });

  it("makale şeması MedicalWebPage, Article ve BreadcrumbList üretir", () => {
    const graph = schema["@graph"] as { "@type": string; publisher?: unknown; breadcrumb?: { "@type": string } }[];
    expect(graph.map((node) => node["@type"])).toEqual(["MedicalWebPage", "Article"]);
    expect(graph[0].breadcrumb?.["@type"]).toBe("BreadcrumbList");
    expect(graph[1].publisher).toEqual({ "@id": CLINIC_ID });
  });

  it("jsonLd '<' karakterini kaçırır", () => {
    const out = jsonLd(schema);
    expect(out).not.toContain("</script>");
    expect(out).toContain("\\u003c/script>");
  });

  it("klinik düğümü @id, çalışma saatleri ve harita içerir", () => {
    expect(clinicSchema["@id"]).toBe("https://ozonmerkezi.com/#clinic");
    const [weekdays, saturday] = clinicSchema.openingHoursSpecification;
    expect(weekdays).toMatchObject({ opens: "09:30", closes: "19:00" });
    expect(weekdays.dayOfWeek).toHaveLength(5);
    expect(saturday).toMatchObject({ dayOfWeek: ["Saturday"], opens: "10:00", closes: "16:00" });
    expect(clinicSchema.hasMap).toMatch(/^https:\/\/www\.google\.com\/maps/);
  });
});

describe("inceleme düzeltmeleri (BH-4, BH-5)", () => {
  it("önce yayına giren makale yalın slug'ı korur; sonradan onaylanan eski taslak -2 alır", () => {
    const before = assignSlugs([
      { id: "B", title: "Şeker Hastalığı", createdAt: "2026-02-01" },
    ]);
    const after = assignSlugs([
      { id: "B", title: "Şeker Hastalığı", createdAt: "2026-02-01" },
      {
        id: "A",
        title: "Şeker Hastalığı",
        createdAt: "2026-01-01",
        publishAt: "2026-06-10T07:00:00.000Z",
      },
    ]);
    expect(before.get("B")).toBe("seker-hastaligi");
    expect(after.get("B")).toBe("seker-hastaligi");
    expect(after.get("A")).toBe("seker-hastaligi-2");
  });

  it("yılla başlayan kaynakçada yılı silmez", () => {
    expect(cleanCitation("2023. WHO Guidelines")).toBe("2023. WHO Guidelines");
    expect(cleanCitation("12) **Yazar** Başlık")).toBe("Yazar Başlık");
  });

  it("URL içindeki _x_ ve *x* kısımlarına dokunmaz", () => {
    expect(cleanCitation("*Kaynak* https://x.com/?q=_a_&b=*2* erişim")).toBe(
      "Kaynak https://x.com/?q=_a_&b=*2* erişim",
    );
  });
});
