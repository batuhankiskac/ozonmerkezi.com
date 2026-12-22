import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getAdminDb: vi.fn() }));

vi.mock("server-only", () => ({}));
// Mimics unstable_cache: the wrapped function runs once per argument list and the result is
// JSON round-tripped (like the real data cache). Never revalidated within a test.
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => Promise<unknown>) => {
    const memo = new Map<string, unknown>();
    return async (...args: unknown[]) => {
      const key = JSON.stringify(args);
      if (!memo.has(key)) {
        const value = await fn(...args);
        memo.set(key, value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
      }
      return memo.get(key);
    };
  },
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: <T,>(fn: T) => fn,
}));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: h.getAdminDb }));


type Doc = Record<string, unknown>;
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const ts = (iso: string) => ({ toDate: () => new Date(iso) });
const ms = (v: unknown): unknown =>
  v && typeof v === "object" && "toDate" in v ? (v as Any).toDate().getTime() : v;

// Chainable Firestore fake. select() really projects fields, so a missing 'status' or
// 'publishAt' in the select list makes the document look like a legacy (public) one.
function createFirestore(initial: Record<string, Doc>) {
  const store = new Map<string, Doc>(Object.entries(initial));
  const selects: string[][] = [];
  const project = (d: Doc, fields: string[] | null) =>
    fields ? Object.fromEntries(Object.entries(d).filter(([k]) => fields.includes(k))) : { ...d };
  const cmp = (a: unknown, b: unknown) => {
    const x = ms(a) as number | string;
    const y = ms(b) as number | string;
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const query = (col: string, filters: Any[] = [], order: Any = null, fields: string[] | null = null, lim: number | null = null): Any => ({
    where: (f: string, op: string, v: unknown) => query(col, [...filters, { f, op, v }], order, fields, lim),
    orderBy: (f: string, dir = "asc") => query(col, filters, { f, dir }, fields, lim),
    limit: (n: number) => query(col, filters, order, fields, n),
    select: (...fs: unknown[]) => {
      const flat = fs.flat() as string[];
      selects.push(flat);
      return query(col, filters, order, flat, lim);
    },
    get: async () => {
      let rows = [...store.entries()]
        .filter(([p]) => p.startsWith(`${col}/`))
        .filter(([, d]) => filters.every(({ f, op, v }) => d[f] !== undefined && (op === "==" ? cmp(d[f], v) === 0 : true)));
      if (order) {
        rows = rows
          .filter(([, d]) => d[order.f] !== undefined)
          .sort(([, a], [, b]) => cmp(a[order.f], b[order.f]) * (order.dir === "desc" ? -1 : 1));
      }
      if (lim !== null) rows = rows.slice(0, lim);
      const docs = rows.map(([p, d]) => ({ id: p.split("/").pop(), exists: true, data: () => project(d, fields) }));
      return { docs, empty: !docs.length, size: docs.length, forEach: (cb: Any) => docs.forEach(cb) };
    },
  });
  const db = {
    collection: (name: string) => ({
      ...query(name),
      doc: (id: string) => ({
        id,
        get: async () => {
          const d = store.get(`${name}/${id}`);
          return { id, exists: !!d, data: () => (d ? { ...d } : undefined) };
        },
      }),
    }),
  };
  return { db, store, selects };
}

const base = { summary: "özet", content: "içerik", createdAt: ts("2026-01-01T00:00:00.000Z") };
const PUBLISH_AT = "2026-06-10T07:00:00.000Z";

function articles(): Record<string, Doc> {
  return {
    "articles/legacy": { ...base, title: "Eski" },
    "articles/pending": { ...base, title: "Bekleyen", status: "pending" },
    "articles/rejected": { ...base, title: "Red", status: "rejected", reviewNote: "x" },
    "articles/weird": { ...base, title: "Garip", status: "banana" },
    "articles/past": { ...base, title: "Geçmiş", status: "scheduled", publishAt: ts("2026-05-01T07:00:00.000Z") },
    "articles/future": { ...base, title: "Gelecek", status: "scheduled", publishAt: ts(PUBLISH_AT) },
    "articles/nodate": { ...base, title: "Tarihsiz", status: "scheduled" },
    "articles/baddate": { ...base, title: "Bozuk", status: "scheduled", publishAt: "not-a-date" },
  };
}

type ContentModule = typeof import("@/lib/content");
let content: ContentModule;
let fs: ReturnType<typeof createFirestore>;

async function load(initial: Record<string, Doc> = articles()) {
  vi.resetModules();
  fs = createFirestore(initial);
  h.getAdminDb.mockReturnValue(fs.db);
  content = await import("@/lib/content");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-01T12:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("getArticles ordering by effective publish date", () => {
  it("sorts by publishAt ?? createdAt, not createdAt alone", async () => {
    const t = (iso: string) => ts(iso);
    await load({
      "articles/older-created-published-late": { title: "A", summary: "s", createdAt: t("2026-01-01T00:00:00.000Z"), status: "scheduled", publishAt: t("2026-05-30T07:00:00.000Z") },
      "articles/newer-created": { title: "B", summary: "s", createdAt: t("2026-03-01T00:00:00.000Z"), status: "scheduled", publishAt: t("2026-05-20T07:00:00.000Z") },
      "articles/legacy-mid": { title: "C", summary: "s", createdAt: t("2026-05-25T00:00:00.000Z") },
    });

    const ids = (await content.getArticles()).map((a) => a.id);

    expect(ids).toEqual(["older-created-published-late", "legacy-mid", "newer-created"]);
  });
});

describe("getArticles (AC6)", () => {
  it("yalnız herkese açık makaleleri döner", async () => {
    await load();

    const ids = (await content.getArticles()).map((a) => a.id).sort();

    expect(ids).toEqual(["legacy", "past"]);
  });

  it("önbellekteki select() alan listesi status ve publishAt içerir", async () => {
    await load();
    await content.getArticles();

    const articleSelect = fs.selects.find((s) => s.includes("title"));
    expect(articleSelect).toBeDefined();
    expect(articleSelect).toContain("status");
    expect(articleSelect).toContain("publishAt");
  });

  it("planlı makale, önbellek yenilenmeden publishAt geçince görünür", async () => {
    await load();
    expect((await content.getArticles()).map((a) => a.id)).not.toContain("future");

    vi.setSystemTime(new Date("2026-06-10T06:59:59.999Z"));
    expect((await content.getArticles()).map((a) => a.id)).not.toContain("future");

    vi.setSystemTime(new Date("2026-06-10T07:00:30.000Z"));
    expect((await content.getArticles()).map((a) => a.id)).toContain("future");
  });

  it("publishAt tam şimdiye eşitse makale yayındadır", async () => {
    await load();
    vi.setSystemTime(new Date(PUBLISH_AT));

    expect((await content.getArticles()).map((a) => a.id)).toContain("future");
  });

  it("bekleyen, reddedilen, geçersiz ve tarihsiz/bozuk planlı makaleler hiçbir zaman görünmez", async () => {
    await load();
    vi.setSystemTime(new Date("2030-01-01T00:00:00.000Z"));

    const ids = (await content.getArticles()).map((a) => a.id);

    for (const hidden of ["pending", "rejected", "weird", "nodate", "baddate"]) {
      expect(ids).not.toContain(hidden);
    }
    expect(ids).toContain("future");
  });

  it("özellik: her saatte döner liste isPublic ile birebir uyumludur", async () => {
    await load();
    const { isPublic } = await import("@/lib/article-status");
    const { toArticleSummary } = await import("@/lib/normalize");
    const all = [...fs.store.entries()].map(([path, data]) => toArticleSummary(path.split("/")[1], data));
    for (const t of ["2026-01-01T00:00:00Z", "2026-05-01T07:00:00Z", "2026-06-10T06:00:00Z", "2026-06-10T07:00:00Z", "2027-01-01T00:00:00Z"]) {
      const now = new Date(t);
      vi.setSystemTime(now);
      const got = (await content.getArticles()).map((a) => a.id).sort();
      const expected = all.filter((a) => isPublic(a, now)).map((a) => a.id).sort();
      expect(got).toEqual(expected);
    }
  });
});

describe("okuma hatası", () => {
  const failing = { collection: () => ({ select: () => ({ get: async () => { throw new Error("down"); } }) }) };

  it("çalışırken hata olarak kalır: boş liste önbelleğe alınan sayfaya yazılmaz", async () => {
    await load();
    h.getAdminDb.mockReturnValue(failing);
    await expect(content.getArticles()).rejects.toThrow("down");
  });

  it("build sırasında boş listeye düşer", async () => {
    await load();
    h.getAdminDb.mockReturnValue(failing);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await content.getArticles()).toEqual([]);
    log.mockRestore();
    vi.unstubAllEnvs();
  });
});

describe("getArticle (AC6)", () => {
  it.each(["pending", "rejected", "weird", "future", "nodate", "baddate"])(
    "%s belgesi için null döner (404)",
    async (id) => {
      await load();
      expect(await content.getArticle(id)).toBeNull();
    },
  );

  it.each(["legacy", "past"])("%s belgesini döner", async (id) => {
    await load();
    expect(await content.getArticle(id)).toMatchObject({ id, content: "içerik" });
  });

  it("olmayan belge için null döner", async () => {
    await load();
    expect(await content.getArticle("yok")).toBeNull();
  });

  it("önbellekteki herkese açık olmayan tam belge, zaman geçince görünür; öncesinde null", async () => {
    await load();
    expect(await content.getArticle("future")).toBeNull();

    vi.setSystemTime(new Date("2026-06-10T07:00:01.000Z"));

    expect(await content.getArticle("future")).toMatchObject({ id: "future", title: "Gelecek" });
  });

  it("önbellekteki herkese açık belge de süre/durum değerlendirmesini okuma anında yapar", async () => {
    await load();
    vi.setSystemTime(new Date("2026-06-10T08:00:00.000Z"));
    expect(await content.getArticle("future")).not.toBeNull();
    // Clock going backwards (e.g. tests, clock skew) must hide it again.
    vi.setSystemTime(new Date("2026-06-01T00:00:00.000Z"));
    expect(await content.getArticle("future")).toBeNull();
  });

  // The list and the full document are cached apart, so they can disagree.
  it("liste makaleyi yayında gösterse de geri alınmış belgeyi göstermez", async () => {
    await load();
    await content.getArticles();
    fs.store.set("articles/past", { ...base, title: "Geçmiş", status: "pending" });
    expect(await content.getArticle("past")).toBeNull();
  });
});

describe("herkese açık yüzeyler (AC7, AC17)", () => {
  const root = join(__dirname, "..", "src");
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
    });
  const files = walk(root);
  const publicFiles = files.filter((f) => !f.includes(`${join("src", "app", "admin")}`) && !f.includes(join("src", "app", "login")));

  it("hiçbir sayfa 300 sn'den uzun revalidate veya force-static kullanmaz", () => {
    for (const file of files.filter((f) => f.includes(join("src", "app")))) {
      const source = readFileSync(file, "utf8");
      for (const m of source.matchAll(/export\s+const\s+revalidate\s*=\s*(\d+)/g)) {
        expect(Number(m[1]), file).toBeLessThanOrEqual(300);
      }
      expect(source, file).not.toMatch(/force-static/);
    }
  });

  it("site sayfaları ve sitemap yönetici okuma/onay modüllerini kullanmaz", () => {
    for (const file of publicFiles.filter((f) => f.includes(join("src", "app")))) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/content-admin-read|article-approval/);
    }
  });

  it("sitemap ve makale detay sayfası makaleleri getArticles/getArticle üzerinden okur", () => {
    const sitemap = readFileSync(join(root, "app", "sitemap.ts"), "utf8");
    expect(sitemap).toMatch(/getArticles/);
    const detail = readFileSync(join(root, "app", "(site)", "makaleler", "[id]", "page.tsx"), "utf8");
    expect(detail).toMatch(/getArticle\b/);
  });

  it("istemci tarafında firebase/firestore ile makale okuyan kod yoktur", () => {
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/from\s+["']firebase\/firestore["']/);
    }
  });
});

describe("makale slug çözümü (SEO)", () => {
  const slugDocs = (): Record<string, Doc> => ({
    "articles/legacyId": { ...base, title: "Şeker Hastalığı Belirtileri" },
    "articles/genId": {
      ...base,
      title: "B12 Vitamini Eksikliği Belirtileri, Nedenleri",
      slug: "b12-vitamini-eksikligi",
      status: "scheduled",
      publishAt: ts("2026-05-01T07:00:00.000Z"),
    },
    "articles/hiddenId": { ...base, title: "Gizli", slug: "gizli", status: "pending" },
  });

  it("kayıtlı slug'ı kullanır, yoksa başlıktan türetir", async () => {
    await load(slugDocs());
    const list = await content.getArticles();
    const byId = Object.fromEntries(list.map((a) => [a.id, a.slug]));
    expect(byId).toEqual({
      legacyId: "seker-hastaligi-belirtileri",
      genId: "b12-vitamini-eksikligi",
    });
  });

  it("slug ile çözer; eski id adresi slug'a yönlendirilir", async () => {
    await load(slugDocs());
    expect(await content.resolveArticleParam("b12-vitamini-eksikligi")).toEqual({
      id: "genId",
      slug: "b12-vitamini-eksikligi",
      redirectTo: null,
    });
    expect(await content.resolveArticleParam("legacyId")).toEqual({
      id: "legacyId",
      slug: "seker-hastaligi-belirtileri",
      redirectTo: "/makaleler/seker-hastaligi-belirtileri",
    });
  });

  it("yayında olmayan makalenin slug'ı ve id'si çözülmez", async () => {
    await load(slugDocs());
    expect(await content.resolveArticleParam("gizli")).toBeNull();
    expect(await content.resolveArticleParam("hiddenId")).toBeNull();
    expect(await content.resolveArticleParam("%E0%A4%A")).toBeNull();
  });
});

// BH-59: a build without a database read published /videolar as noindex.
describe("videosKnownToBeEmpty", () => {
  it("is true only after a successful read without videos", async () => {
    await load();
    expect(await content.videosKnownToBeEmpty()).toBe(true);
    await load({ "videos/a": { title: "V", youtubeId: "dQw4w9WgXcQ" } });
    expect(await content.videosKnownToBeEmpty()).toBe(false);
  });

  it("is false when the build cannot read, although the list falls back to empty", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    await load();
    h.getAdminDb.mockReturnValue(null);
    expect(await content.getVideos()).toEqual([]);
    expect(await content.videosKnownToBeEmpty()).toBe(false);
    log.mockRestore();
    vi.unstubAllEnvs();
  });

  it("decides the robots tag of /videolar", async () => {
    await load();
    h.getAdminDb.mockReturnValue(null);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { generateMetadata } = await import("@/app/(site)/videolar/page");
    expect((await generateMetadata()).robots).toBeUndefined();
    log.mockRestore();
    vi.unstubAllEnvs();
  });
});
