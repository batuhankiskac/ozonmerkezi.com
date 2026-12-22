// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/image", () => ({ default: () => null }));

import { articleDescription } from "@/lib/article-status";
import { toArticle } from "@/lib/normalize";
import { articleSchema, clinicSchema, serviceSchema } from "@/lib/schema";
import { metadata } from "@/app/(site)/page";

const article = (description: string) =>
  articleSchema({
    path: "/makaleler/a", title: "A", description, imageUrl: null, createdAt: null, updatedAt: null,
  });
const service = serviceSchema({
  path: "/hizmetler/a", title: "A", description: "d", therapyName: "T", faq: [], citations: [], lastReviewed: "2026-01-01",
});

it("BH-78: the home page gives the size of its share image", () => {
  expect(metadata.openGraph?.images).toEqual([{ url: "/og.jpg", width: 1200, height: 630 }]);
});

describe("BH-79: structured data", () => {
  it("names the physician without the title that has its own field", () => {
    const text = JSON.stringify([clinicSchema, article("d"), service]);
    expect(text).toContain('"name":"Muharrem Kıskaç","honorificPrefix":"Prof. Dr."');
    expect(text).not.toContain('"name":"Prof. Dr. Muharrem Kıskaç"');
  });

  it("uses no property that MedicalTherapy does not have", () => {
    expect(JSON.stringify(service)).not.toContain('"provider"');
  });
});

describe("BH-80: article without a summary", () => {
  it("is described by its text", () => {
    const base = { metaDescription: null, summary: "", content: "## Giriş\n\nOzon **tedavisi** nedir." };
    expect(articleDescription(base)).toBe("Giriş Ozon tedavisi nedir.");
    expect(articleDescription({ ...base, summary: "Özet." })).toBe("Özet.");
    expect(articleDescription({ ...base, summary: "Özet.", metaDescription: " Meta " })).toBe("Meta");
  });

  it("has no empty description in structured data", () => {
    expect(JSON.stringify(article(""))).not.toContain('"description"');
  });
});

it("BH-80: the article page uses that description in its metadata and structured data", async () => {
  const doc = toArticle("a", { title: "A", content: "Ozon **tedavisi** nedir.", slug: "a" });
  vi.doMock("@/lib/content", () => ({
    articlePath: () => "/makaleler/a",
    getArticle: async () => doc,
    getArticles: async () => [doc],
    resolveArticleParam: async () => ({ id: "a", slug: "a", redirectTo: null }),
  }));
  const page = await import("@/app/(site)/makaleler/[id]/page");
  const props = { params: Promise.resolve({ id: "a" }) } as Parameters<typeof page.generateMetadata>[0];
  expect((await page.generateMetadata(props)).description).toBe("Ozon tedavisi nedir.");
  const element = await page.default(props);
  expect(JSON.stringify(element.props.schema)).toContain('"description":"Ozon tedavisi nedir."');
});
