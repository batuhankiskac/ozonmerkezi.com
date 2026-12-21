import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAdminDb: vi.fn(),
  updateTag: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminDb: mocks.getAdminDb,
  getAdminStorage: () => null,
}));

import { articleCollection } from "@/lib/content-collections";
import { deleteContent } from "@/lib/content-admin";
import { isPublic } from "@/lib/article-status";
import { toArticleSummary } from "@/lib/normalize";
import { assignSlugs } from "@/lib/slug";

type Data = Record<string, unknown>;

// Minimal in-memory Firestore: enough for deleteContent's transaction.
function fakeDb(docs: Map<string, Data>) {
  const ref = (id: string) => ({ id });
  const collection = {
    doc: ref,
    select: () => ({ all: true }),
  };
  return {
    collection: () => collection,
    runTransaction: async (work: (tx: unknown) => unknown) =>
      work({
        get: async (target: { id?: string; all?: boolean }) => {
          if (target.all) {
            return { docs: [...docs].map(([id, data]) => ({ id, ref: ref(id), data: () => data })) };
          }
          const data = docs.get(target.id!);
          return { exists: data !== undefined, data: () => data };
        },
        update: (target: { id: string }, data: Data) =>
          docs.set(target.id, { ...docs.get(target.id), ...data }),
        delete: (target: { id: string }) => docs.delete(target.id),
      }),
  };
}

const publicSlugs = (docs: Map<string, Data>) =>
  Object.fromEntries(
    assignSlugs(
      [...docs]
        .map(([id, data]) => toArticleSummary(id, data))
        .filter((article) => isPublic(article, new Date())),
    ),
  );

describe("deleting an article keeps other article URLs (BH-11)", () => {
  let docs: Map<string, Data>;
  beforeEach(() => {
    vi.clearAllMocks();
    docs = new Map<string, Data>([
      ["a", { title: "Ozon Nedir", createdAt: "2026-01-01" }],
      ["b", { title: "Ozon Nedir", slug: "ozon-nedir", createdAt: "2026-02-01" }],
      ["c", { title: "Ozon nedir?", createdAt: "2026-03-01" }],
      ["d", { title: "Başka", createdAt: "2026-04-01" }],
      ["p", { title: "Ozon Nedir", status: "pending", createdAt: "2025-01-01" }],
    ]);
    mocks.getAdminDb.mockReturnValue(fakeDb(docs));
  });

  it("same-title articles keep their -2 and -3 addresses", async () => {
    const before = publicSlugs(docs);
    expect(before).toEqual({ a: "ozon-nedir", b: "ozon-nedir-2", c: "ozon-nedir-3", d: "baska" });

    expect(await deleteContent(articleCollection, "a")).toEqual({});

    expect(publicSlugs(docs)).toEqual({ b: "ozon-nedir-2", c: "ozon-nedir-3", d: "baska" });
  });

  it("articles whose address does not depend on the deleted one are not written", async () => {
    await deleteContent(articleCollection, "a");
    expect(docs.get("d")).toEqual({ title: "Başka", createdAt: "2026-04-01" });
    expect(docs.get("p")).not.toHaveProperty("slug");
  });
});
