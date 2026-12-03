import { beforeEach, describe, expect, it, vi } from "vitest";

const pageMocks = vi.hoisted(() => ({
  getArticle: vi.fn(),
  resolveArticleParam: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/content", () => ({
  getArticle: pageMocks.getArticle,
  getArticles: vi.fn(async () => []),
  resolveArticleParam: pageMocks.resolveArticleParam,
  articlePath: (a: { id: string; slug?: string | null }) =>
    `/makaleler/${a.slug || a.id}`,
}));
vi.mock("next/navigation", () => ({
  permanentRedirect: (url: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/components/ContentDetail", () => ({ default: () => null }));
import {
  imageUrl,
  isoDate,
  newestFirst,
  optionalText,
  text,
  toArticle,
  toArticleSummary,
  toService,
  toVideo,
} from "@/lib/normalize";

import ArticleDetailPage, {
  generateMetadata,
} from "@/app/(site)/makaleler/[id]/page";

const timestamp = (iso: string) => ({ toDate: () => new Date(iso) });

describe("text / optionalText", () => {
  it("yalnız string değerleri kabul eder", () => {
    expect(text("a")).toBe("a");
    expect(text(5)).toBe("");
    expect(text(null)).toBe("");
  });

  it("boş veya yalnız boşluk içeren metni null yapar", () => {
    expect(optionalText("  x  ")).toBe("x");
    expect(optionalText("   ")).toBeNull();
    expect(optionalText(undefined)).toBeNull();
  });
});

describe("isoDate", () => {
  it("Timestamp benzeri toDate nesnelerini çevirir", () => {
    expect(isoDate(timestamp("2024-03-01T10:00:00.000Z"))).toBe(
      "2024-03-01T10:00:00.000Z",
    );
  });

  it("Date ve geçerli string değerlerini çevirir", () => {
    expect(isoDate(new Date("2024-01-02T00:00:00.000Z"))).toBe(
      "2024-01-02T00:00:00.000Z",
    );
    expect(isoDate("2024-01-02T03:04:05Z")).toBe("2024-01-02T03:04:05.000Z");
  });

  it("serileştirilmiş { seconds } nesnesini çevirir", () => {
    expect(isoDate({ seconds: 0, nanoseconds: 0 })).toBe(
      "1970-01-01T00:00:00.000Z",
    );
  });

  it("geçersiz tarihlerde hata fırlatmadan null döner", () => {
    expect(isoDate("tarih değil")).toBeNull();
    expect(isoDate("")).toBeNull();
    expect(isoDate(new Date("x"))).toBeNull();
    expect(isoDate({ toDate: () => new Date("x") })).toBeNull();
    expect(
      isoDate({
        toDate: () => {
          throw new Error("bozuk");
        },
      }),
    ).toBeNull();
    expect(isoDate(123)).toBeNull();
    expect(isoDate(null)).toBeNull();
  });
});

describe("imageUrl", () => {
  it("imageUrl alanını tercih eder, yoksa eski image alanına düşer", () => {
    expect(imageUrl({ imageUrl: "/a.jpg", image: "/b.jpg" })).toBe("/a.jpg");
    expect(imageUrl({ imageUrl: " ", image: "/b.jpg" })).toBe("/b.jpg");
    expect(imageUrl({ image: "/b.jpg" })).toBe("/b.jpg");
    expect(imageUrl({})).toBeNull();
  });
});

describe("normalizer'lar", () => {
  it("makale özetini eksik alanlarla güvenle oluşturur", () => {
    expect(toArticleSummary("a1", { title: 1, image: "/eski.jpg" })).toEqual({
      id: "a1",
      title: "",
      summary: "",
      imageUrl: "/eski.jpg",
      createdAt: null,
      updatedAt: null,
      // New approval-workflow fields default to null/empty for legacy docs.
      status: null,
      publishAt: null,
      approvedAt: null,
      reviewNote: null,
      seoTitle: null,
      metaDescription: null,
      slug: null,
      source: null,
      revisionOf: null,
      revisedAs: null,
      keywords: [],
    });
  });

  it("makale kaynaklarından string olmayan ve boş öğeleri ayıklar", () => {
    const article = toArticle("a2", {
      title: "Başlık",
      content: "İçerik",
      citations: ["Kaynak 1", 42, null, "  ", "Kaynak 2"],
      createdAt: timestamp("2024-05-05T00:00:00.000Z"),
    });
    expect(article.citations).toEqual(["Kaynak 1", "Kaynak 2"]);
    expect(article.content).toBe("İçerik");
    expect(article.createdAt).toBe("2024-05-05T00:00:00.000Z");
  });

  it("kaynak alanı dizi değilse boş dizi döner", () => {
    expect(toArticle("a3", { citations: "tek" }).citations).toEqual([]);
  });

  it("hizmet ve video belgelerini çevirir", () => {
    expect(
      toService("s1", { title: "Diyabet", description: "Metin" }),
    ).toMatchObject({ id: "s1", title: "Diyabet", description: "Metin" });
    expect(
      toVideo("v1", { youtubeId: "dQw4w9WgXcQ", imageUrl: "/t.jpg" }),
    ).toMatchObject({
      id: "v1",
      youtubeId: "dQw4w9WgXcQ",
      imageUrl: "/t.jpg",
    });
  });

  it("geçersiz YouTube kimliği olan videoyu null yapar", () => {
    const invalid = [
      "",
      "abc",
      "dQw4w9WgXc",
      "dQw4w9WgXcQQ",
      "dQw4w9Wg/cQ",
      '"><script>',
      42,
      undefined,
    ];
    for (const youtubeId of invalid) {
      expect(toVideo("v2", { title: "x", youtubeId })).toBeNull();
    }
  });
});

describe("newestFirst", () => {
  it("yeniden eskiye sıralar, tarihsizleri sona koyar ve girdiyi değiştirmez", () => {
    const items = [
      { id: "eski", createdAt: "2023-01-01T00:00:00.000Z" },
      { id: "tarihsiz", createdAt: null },
      { id: "yeni", createdAt: "2024-01-01T00:00:00.000Z" },
    ];
    expect(newestFirst(items).map((item) => item.id)).toEqual([
      "yeni",
      "eski",
      "tarihsiz",
    ]);
    expect(items[0].id).toBe("eski");
  });
});

describe("makale detay sayfası (AC6, AC8)", () => {
  const article = {
    id: "abc",
    title: "Gerçek Başlık",
    summary: "Gerçek özet metni",
    content: "İçerik",
    citations: [],
    imageUrl: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  };
  const params = Promise.resolve({ id: "abc" });

  beforeEach(() => {
    pageMocks.getArticle.mockReset();
    pageMocks.resolveArticleParam.mockReset();
    pageMocks.resolveArticleParam.mockImplementation(async (param: string) => ({
      id: param,
      slug: param,
      redirectTo: null,
    }));
  });

  it("eski Firestore id adresi slug adresine kalıcı yönlenir", async () => {
    pageMocks.resolveArticleParam.mockResolvedValue({
      id: "abc",
      slug: "gercek-baslik",
      redirectTo: "/makaleler/gercek-baslik",
    });
    pageMocks.getArticle.mockResolvedValue(article);

    await expect(ArticleDetailPage({ params })).rejects.toThrow(
      "NEXT_PERMANENT_REDIRECT:/makaleler/gercek-baslik",
    );
    await expect(generateMetadata({ params })).rejects.toThrow(
      "NEXT_PERMANENT_REDIRECT:/makaleler/gercek-baslik",
    );
  });

  it("sayfa MedicalWebPage + Article + BreadcrumbList şeması ve CTA verir", async () => {
    pageMocks.getArticle.mockResolvedValue(article);
    const page = (await ArticleDetailPage({ params })) as {
      props: { schema: { "@graph": { "@type": string; breadcrumb?: { "@type": string } }[] }; contactCta: boolean };
    };
    const graph = page.props.schema["@graph"];
    expect(graph.map((n) => n["@type"])).toEqual(["MedicalWebPage", "Article"]);
    expect(graph[0].breadcrumb?.["@type"]).toBe("BreadcrumbList");
    expect(page.props.contactCta).toBe(true);
  });

  it("bilinmeyen adres 404 verir", async () => {
    pageMocks.resolveArticleParam.mockResolvedValue(null);
    await expect(ArticleDetailPage({ params })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("getArticle null dönerse (bekleyen/reddedilen/gelecek) sayfa 404 verir", async () => {
    pageMocks.getArticle.mockResolvedValue(null);

    await expect(ArticleDetailPage({ params })).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(generateMetadata({ params })).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("seoTitle ve metaDescription doluysa (kırpılarak) metadata'da kullanılır", async () => {
    pageMocks.getArticle.mockResolvedValue({
      ...article,
      seoTitle: "  SEO Başlığı  ",
      metaDescription: "  Meta açıklaması  ",
    });

    const json = JSON.stringify(await generateMetadata({ params }));

    expect(json).toContain("SEO Başlığı");
    expect(json).toContain("Meta açıklaması");
    expect(json).not.toContain("  SEO");
  });

  it.each([
    ["boş", { seoTitle: "   ", metaDescription: "" }],
    ["null", { seoTitle: null, metaDescription: null }],
    ["eksik", {}],
  ])("seoTitle/metaDescription %s ise başlık ve özete düşer", async (_l, extra) => {
    pageMocks.getArticle.mockResolvedValue({ ...article, ...extra });

    const json = JSON.stringify(await generateMetadata({ params }));

    expect(json).toContain("Gerçek Başlık");
    expect(json).toContain("Gerçek özet metni");
  });

  it("OG publishedTime publishAt varsa onu, yoksa createdAt'i kullanır", async () => {
    pageMocks.getArticle.mockResolvedValue({ ...article, publishAt: "2026-06-10T07:00:00.000Z" });
    const withPublish = JSON.stringify(await generateMetadata({ params }));
    expect(withPublish).toContain("2026-06-10T07:00:00.000Z");

    pageMocks.getArticle.mockResolvedValue(article);
    const legacy = JSON.stringify(await generateMetadata({ params }));
    expect(legacy).toContain("2026-01-01T00:00:00.000Z");
    expect(legacy).not.toContain("2026-06-10");
  });

  it("görünen yayın tarihi publishAt varsa onu, yoksa createdAt'i kullanır (bu sitede JSON-LD yok)", async () => {
    pageMocks.getArticle.mockResolvedValue({ ...article, publishAt: "2026-06-10T07:00:00.000Z" });
    const planned = (await ArticleDetailPage({ params })) as { props: { date: unknown } };
    expect(planned.props.date).toBe("2026-06-10T07:00:00.000Z");

    pageMocks.getArticle.mockResolvedValue(article);
    const legacy = (await ArticleDetailPage({ params })) as { props: { date: unknown } };
    expect(legacy.props.date).toBe("2026-01-01T00:00:00.000Z");
  });
});
