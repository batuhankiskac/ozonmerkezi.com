import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getAdminDb: vi.fn(), unstableCache: vi.fn((fn: unknown) => fn) }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: h.unstableCache, updateTag: vi.fn() }));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: h.getAdminDb }));
vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "SERVER_TS", delete: () => ({ __delete: true }) },
}));

import {
  countPending,
  getArticleForAdmin,
  listAllArticles,
  listPendingArticles,
  listScheduledArticles,
} from "@/lib/content-admin-read";

type Doc = Record<string, unknown>;
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const ts = (iso: string) => ({ toDate: () => new Date(iso) });
const ms = (v: unknown): unknown =>
  v && typeof v === "object" && "toDate" in v ? (v as Any).toDate().getTime() : v;

// Minimal chainable Firestore fake supporting where/orderBy/select/limit/count.
function createFirestore(initial: Record<string, Doc>) {
  const store = new Map<string, Doc>(Object.entries(initial));
  const log: string[] = [];
  const snap = (path: string) => {
    const d = store.get(path);
    return { id: path.split("/").pop(), exists: !!d, data: () => (d ? { ...d } : undefined) };
  };
  const cmp = (a: unknown, b: unknown) => {
    const x = ms(a) as number | string;
    const y = ms(b) as number | string;
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const query = (col: string, filters: Any[] = [], order: Any = null, lim: number | null = null): Any => {
    const run = () => {
      let rows = [...store.entries()]
        .filter(([p]) => p.startsWith(`${col}/`))
        .filter(([, d]) =>
          filters.every(({ f, op, v }) => {
            if (d[f] === undefined) return false;
            const c = cmp(d[f], v);
            return op === "==" ? c === 0 : op === ">" ? c > 0 : op === ">=" ? c >= 0 : op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === "!=" ? c !== 0 : false;
          }),
        );
      if (order) {
        rows = rows
          .filter(([, d]) => d[order.f] !== undefined)
          .sort(([, a], [, b]) => cmp(a[order.f], b[order.f]) * (order.dir === "desc" ? -1 : 1));
      }
      if (lim !== null) rows = rows.slice(0, lim);
      return rows.map(([p]) => snap(p));
    };
    return {
      where: (f: string, op: string, v: unknown) => query(col, [...filters, { f, op, v }], order, lim),
      orderBy: (f: string, dir = "asc") => query(col, filters, { f, dir }, lim),
      limit: (n: number) => query(col, filters, order, n),
      select: () => query(col, filters, order, lim),
      count: () => ({
        get: async () => {
          log.push("count");
          return { data: () => ({ count: run().length }) };
        },
      }),
      get: async () => {
        log.push("query");
        const docs = run();
        return { docs, empty: !docs.length, size: docs.length, forEach: (cb: Any) => docs.forEach(cb) };
      },
    };
  };
  const db = {
    collection: (name: string) => ({
      ...query(name),
      doc: (id: string) => ({
        id,
        get: async () => {
          log.push(`doc:${id}`);
          return snap(`${name}/${id}`);
        },
      }),
    }),
  };
  return { db, store, log };
}

let fs: ReturnType<typeof createFirestore>;
function seed() {
  fs = createFirestore({
    "articles/legacy": { title: "Eski", summary: "s", content: "c", createdAt: ts("2026-01-01T00:00:00.000Z") },
    "articles/pend-old": { title: "P1", summary: "s", content: "icerik-1", citations: ["k1"], status: "pending", createdAt: ts("2026-02-01T00:00:00.000Z") },
    "articles/pend-new": { title: "P2", summary: "s", content: "icerik-2", status: "pending", createdAt: ts("2026-03-01T00:00:00.000Z") },
    "articles/rej": { title: "R", summary: "s", content: "c", status: "rejected", reviewNote: "Eksik", createdAt: ts("2026-02-15T00:00:00.000Z") },
    "articles/sch-late": { title: "S2", summary: "s", content: "c", status: "scheduled", publishAt: ts("2026-05-02T07:00:00.000Z"), createdAt: ts("2026-02-20T00:00:00.000Z") },
    "articles/sch-early": { title: "S1", summary: "s", content: "c", status: "scheduled", publishAt: ts("2026-04-01T07:00:00.000Z"), createdAt: ts("2026-02-25T00:00:00.000Z") },
    "articles/sch-past": { title: "S0", summary: "s", content: "c", status: "scheduled", publishAt: ts("2025-12-01T07:00:00.000Z"), createdAt: ts("2025-11-01T00:00:00.000Z") },
    "videos/v1": { title: "Video", status: "pending", createdAt: ts("2026-03-01T00:00:00.000Z") },
  });
  h.getAdminDb.mockReturnValue(fs.db);
}

beforeEach(() => {
  vi.clearAllMocks();
  seed();
});

describe("listAllArticles (AC9)", () => {
  it("tüm durumları filtrelemeden yeniden eskiye döner", async () => {
    const list = await listAllArticles();

    expect(list.map((a) => a.id)).toEqual([
      "pend-new", // 2026-03-01
      "sch-early", // 02-25
      "sch-late", // 02-20
      "rej", // 02-15
      "pend-old", // 02-01
      "legacy", // 01-01
      "sch-past", // 2025-11-01
    ]);
  });

  it("status, publishAt ve reviewNote alanlarını içerir", async () => {
    const list = await listAllArticles();
    const byId = Object.fromEntries(list.map((a) => [a.id, a]));

    expect(byId["rej"]).toMatchObject({ status: "rejected", reviewNote: "Eksik" });
    expect(byId["sch-early"]).toMatchObject({
      status: "scheduled",
      publishAt: "2026-04-01T07:00:00.000Z",
    });
    expect(byId["legacy"].status ?? null).toBeNull();
  });

  it("önbelleğe almaz: veri değişince sonraki okuma güncel olur", async () => {
    expect((await listAllArticles()).length).toBe(7);
    fs.store.set("articles/extra", { title: "Yeni", status: "pending", createdAt: ts("2026-03-05T00:00:00.000Z") });

    const list = await listAllArticles();

    expect(list.length).toBe(8);
    expect(list[0].id).toBe("extra");
    expect(h.unstableCache).not.toHaveBeenCalled();
  });
});

describe("getArticleForAdmin (AC9)", () => {
  it("bekleyen ve reddedilen belgeleri de döner", async () => {
    expect(await getArticleForAdmin("pend-old")).toMatchObject({
      id: "pend-old",
      status: "pending",
      content: "icerik-1",
      citations: ["k1"],
    });
    expect(await getArticleForAdmin("rej")).toMatchObject({ id: "rej", status: "rejected", reviewNote: "Eksik" });
  });

  it("gelecekte planlı belgeyi de döner", async () => {
    expect(await getArticleForAdmin("sch-late")).toMatchObject({ id: "sch-late", status: "scheduled" });
  });

  it("olmayan belge için null döner", async () => {
    expect(await getArticleForAdmin("yok")).toBeNull();
  });

  // Edit page renders notFound() for a malformed id instead of throwing.
  it("geçersiz kimlikte Firestore'a gitmeden null döner", async () => {
    await expect(getArticleForAdmin("../etc")).resolves.toBeNull();
    expect(fs.log).toEqual([]);
  });
});

describe("listPendingArticles (AC9)", () => {
  it("yalnız bekleyenleri, yeniden eskiye ve tam içerikle döner", async () => {
    const list = await listPendingArticles();

    expect(list.map((a) => a.id)).toEqual(["pend-new", "pend-old"]);
    expect(list[1].content).toBe("icerik-1");
    expect(list[1].citations).toEqual(["k1"]);
    expect(list.every((a) => a.status === "pending")).toBe(true);
  });

  it("bekleyen yoksa boş dizi döner", async () => {
    for (const id of ["pend-old", "pend-new"]) fs.store.delete(`articles/${id}`);
    expect(await listPendingArticles()).toEqual([]);
  });
});

describe("listScheduledArticles (AC9)", () => {
  it("planlıları publishAt'e göre artan sırada döner (geçmiş olanlar dahil)", async () => {
    const list = await listScheduledArticles();

    expect(list.map((a) => a.id)).toEqual(["sch-past", "sch-early", "sch-late"]);
    expect(list.map((a) => a.publishAt)).toEqual([
      "2025-12-01T07:00:00.000Z",
      "2026-04-01T07:00:00.000Z",
      "2026-05-02T07:00:00.000Z",
    ]);
  });
});

describe("countPending (AC9)", () => {
  it("count() toplamasıyla yalnız bekleyen makaleleri sayar", async () => {
    expect(await countPending()).toBe(2);
    expect(fs.log).toContain("count");
    expect(fs.log).not.toContain("query");
  });

  it("bekleyen yoksa 0 döner", async () => {
    for (const id of ["pend-old", "pend-new"]) fs.store.delete(`articles/${id}`);
    expect(await countPending()).toBe(0);
  });
});
