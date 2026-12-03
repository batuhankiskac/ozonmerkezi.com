import { describe, expect, it } from "vitest";
import { parseStatus, toArticle, toArticleSummary } from "@/lib/normalize";

const ts = (iso: string) => ({ toDate: () => new Date(iso) });

describe("parseStatus", () => {
  it.each([undefined, null])("%s -> null", (v) => {
    expect(parseStatus(v)).toBeNull();
  });
  it.each(["pending", "scheduled", "rejected"])("%s maps to itself", (v) => {
    expect(parseStatus(v)).toBe(v);
  });
  it.each(["published", "", "PENDING", 3, true, {}, []])(
    "other value %j -> invalid",
    (v) => {
      expect(parseStatus(v)).toBe("invalid");
    },
  );
});

describe("legacy article docs (AC1)", () => {
  it("summary keeps existing fields and has null status", () => {
    const s = toArticleSummary("a1", { title: 1, image: "/eski.jpg" });
    expect(s).toMatchObject({
      id: "a1",
      title: "",
      summary: "",
      imageUrl: "/eski.jpg",
      createdAt: null,
      updatedAt: null,
    });
    expect(s.status ?? null).toBeNull();
    expect(s.publishAt ?? null).toBeNull();
    expect(s.approvedAt ?? null).toBeNull();
    expect(s.reviewNote ?? null).toBeNull();
    expect(s.seoTitle ?? null).toBeNull();
    expect(s.metaDescription ?? null).toBeNull();
    expect(s.slug ?? null).toBeNull();
    expect(s.source ?? null).toBeNull();
    expect(s.revisionOf ?? null).toBeNull();
    expect(s.revisedAs ?? null).toBeNull();
  });

  it("full article keeps content and citations", () => {
    const a = toArticle("a2", {
      title: "T",
      content: "C",
      citations: ["k1", 5, " ", "k2"],
      createdAt: ts("2024-05-05T00:00:00.000Z"),
    });
    expect(a.content).toBe("C");
    expect(a.citations).toEqual(["k1", "k2"]);
    expect(a.createdAt).toBe("2024-05-05T00:00:00.000Z");
    expect(a.status ?? null).toBeNull();
    expect(a.publishAt ?? null).toBeNull();
  });
});

describe("new article fields (AC2)", () => {
  const iso = "2026-03-15T07:00:00.000Z";

  it("status is parsed in summary and article", () => {
    expect(toArticleSummary("a", { status: "pending" }).status).toBe("pending");
    expect(toArticle("a", { status: "rejected" }).status).toBe("rejected");
    expect(toArticleSummary("a", { status: "weird" }).status).toBe("invalid");
  });

  it("publishAt/approvedAt accept Timestamp-like, Date and ISO strings", () => {
    const a = toArticleSummary("a", { publishAt: ts(iso), approvedAt: new Date(iso) });
    expect(a.publishAt).toBe(iso);
    expect(a.approvedAt).toBe(iso);
    expect(toArticleSummary("a", { publishAt: iso }).publishAt).toBe(iso);
    expect(toArticle("a", { publishAt: ts(iso) }).publishAt).toBe(iso);
  });

  it.each(["not a date", 12, {}, null, undefined])(
    "unparseable publishAt %j -> null",
    (v) => {
      expect(toArticleSummary("a", { publishAt: v }).publishAt ?? null).toBeNull();
      expect(toArticleSummary("a", { approvedAt: v }).approvedAt ?? null).toBeNull();
    },
  );

  it("string fields are carried and non-strings ignored", () => {
    const a = toArticleSummary("a", {
      slug: "s",
      seoTitle: "st",
      metaDescription: "md",
      source: "studio",
      reviewNote: "note",
      revisionOf: "x",
      revisedAs: "y",
    });
    expect(a).toMatchObject({
      slug: "s",
      seoTitle: "st",
      metaDescription: "md",
      source: "studio",
      reviewNote: "note",
      revisionOf: "x",
      revisedAs: "y",
    });
    const b = toArticleSummary("a", { slug: 1, seoTitle: {}, reviewNote: [], source: true });
    expect(b.slug ?? null).toBeNull();
    expect(b.seoTitle ?? null).toBeNull();
    expect(b.reviewNote ?? null).toBeNull();
    expect(b.source ?? null).toBeNull();
  });

  it("keywords keeps only strings", () => {
    expect(toArticle("a", { keywords: ["a", 1, null, "b"] }).keywords).toEqual(["a", "b"]);
    expect(toArticleSummary("a", { keywords: ["x", 2] }).keywords).toEqual(["x"]);
  });

  it("summary does not leak content/citations", () => {
    const s = toArticleSummary("a", { content: "c", citations: ["k"] });
    expect(s).not.toHaveProperty("content");
    expect(s).not.toHaveProperty("citations");
  });
});
