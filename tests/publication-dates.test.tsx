import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Article } from "@/types/content";

const mocks = vi.hoisted(() => ({ getArticle: vi.fn(), getArticles: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/content", () => ({
  getArticle: mocks.getArticle,
  getArticles: mocks.getArticles,
  getVideos: async () => [],
  resolveArticleParam: async (id: string) => ({ id, slug: id, redirectTo: null }),
  articlePath: (a: { id: string }) => `/makaleler/${a.id}`,
}));

import ArticleDetailPage, { generateMetadata } from "@/app/(site)/makaleler/[id]/page";
import sitemap from "@/app/sitemap";

// Approved on 1 June (updatedAt), published by the schedule on 10 June.
const article: Article = {
  id: "planli",
  title: "Planlı",
  summary: "Özet",
  content: "İçerik",
  citations: ["1. **Bocci V.** *Ozone therapy*. https://doi.org/10.1/a_b"],
  imageUrl: null,
  createdAt: "2026-05-30T08:00:00.000Z",
  updatedAt: "2026-06-01T08:00:00.000Z",
  status: "scheduled",
  publishAt: "2026-06-10T07:00:00.000Z",
};
const params = Promise.resolve({ id: "planli" });
type Graph = { schema: { "@graph": Record<string, unknown>[] } };
const graph = async () =>
  ((await ArticleDetailPage({ params })) as unknown as { props: Graph }).props.schema["@graph"];

describe("scheduled articles are never modified before they are published (BH-15)", () => {
  beforeEach(() => {
    mocks.getArticle.mockResolvedValue(article);
    mocks.getArticles.mockResolvedValue([article]);
  });

  it("JSON-LD dateModified is not earlier than datePublished", async () => {
    const node = (await graph())[1];
    expect(node.datePublished).toBe(article.publishAt);
    expect(node.dateModified).toBe(article.publishAt);
  });

  it("Open Graph modifiedTime is not earlier than publishedTime", async () => {
    const { openGraph } = await generateMetadata({ params });
    expect(openGraph).toMatchObject({
      publishedTime: article.publishAt,
      modifiedTime: article.publishAt,
    });
  });

  it("sitemap lastModified is the publication time", async () => {
    const entry = (await sitemap()).find((item) => item.url.endsWith("/planli"));
    expect(entry?.lastModified).toBe(article.publishAt);
  });

  it("a later edit wins", async () => {
    mocks.getArticle.mockResolvedValue({ ...article, updatedAt: "2026-07-01T00:00:00.000Z" });
    expect((await graph())[1].dateModified).toBe("2026-07-01T00:00:00.000Z");
  });
});

describe("article JSON-LD values", () => {
  it("lastReviewed is the Istanbul calendar day (BH-16)", async () => {
    // 1 July 01:30 in Istanbul is still 30 June in UTC.
    mocks.getArticle.mockResolvedValue({ ...article, updatedAt: "2026-06-30T22:30:00.000Z" });
    expect((await graph())[0].lastReviewed).toBe("2026-07-01");
  });

  it("citations carry no list numbers or Markdown marks (BH-17)", async () => {
    mocks.getArticle.mockResolvedValue(article);
    expect((await graph())[1].citation).toEqual([
      "Bocci V. Ozone therapy. https://doi.org/10.1/a_b",
    ]);
  });
});
