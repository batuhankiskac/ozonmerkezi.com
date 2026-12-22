import { beforeEach, describe, expect, it, vi } from "vitest";

// Stateful in-memory Firestore fake: documents live in `store`, transactions apply
// writes immediately and record every operation in `log` so read/write order can be checked.
const h = vi.hoisted(() => ({ getAdminDb: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: h.getAdminDb }));
vi.mock("firebase-admin/firestore", () => {
  const DELETE = { __delete: true };
  class Timestamp {
    constructor(private readonly d: Date) {}
    toDate() {
      return this.d;
    }
    toMillis() {
      return this.d.getTime();
    }
    static fromDate(d: Date) {
      return new Timestamp(d);
    }
    static fromMillis(ms: number) {
      return new Timestamp(new Date(ms));
    }
  }
  return {
    FieldValue: { serverTimestamp: () => "SERVER_TS", delete: () => DELETE },
    Timestamp,
  };
});

import {
  approveArticle,
  rejectArticle,
  unscheduleArticle,
  REVIEW_NOTE_MAX,
} from "@/lib/article-approval";
import { FormError } from "@/lib/validation";

type Doc = Record<string, unknown>;
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const LOCK = "_locks/articleSchedule";
const ms = (v: unknown): unknown => {
  if (v instanceof Date) return v.getTime();
  if (v && typeof v === "object" && "toDate" in v) return (v as Any).toDate().getTime();
  return v;
};
const iso = (v: unknown) => new Date(ms(v) as number).toISOString();
const istanbulDay = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });
const istanbulHour = (d: Date) =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Istanbul",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(d),
  );

function createFirestore(initial: Record<string, Doc>) {
  const store = new Map<string, Doc>(Object.entries(initial).map(([k, v]) => [k, { ...v }]));
  const log: string[] = [];

  const snap = (path: string) => {
    const d = store.get(path);
    return {
      id: path.split("/").pop(),
      ref: docRef(path),
      exists: !!d,
      data: () => (d ? { ...d } : undefined),
    };
  };
  const docRef = (path: string): Any => ({
    kind: "doc",
    path,
    id: path.split("/").pop(),
    get: async () => snap(path),
  });
  const compare = (a: unknown, b: unknown) => {
    const x = ms(a) as number | string;
    const y = ms(b) as number | string;
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const query = (col: string, filters: Any[] = [], order: Any = null, lim: number | null = null): Any => {
    const run = () => {
      let rows = [...store.entries()]
        .filter(([p]) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes("/"))
        .filter(([, d]) =>
          filters.every(({ f, op, v }) => {
            const c = d[f] === undefined ? undefined : compare(d[f], v);
            if (op === "==") return d[f] !== undefined && c === 0;
            if (op === "!=") return c !== 0;
            if (c === undefined) return false;
            if (op === ">") return c > 0;
            if (op === ">=") return c >= 0;
            if (op === "<") return c < 0;
            if (op === "<=") return c <= 0;
            if (op === "in") return (v as unknown[]).includes(d[f]);
            return false;
          }),
        );
      if (order) {
        rows = rows
          .filter(([, d]) => d[order.f] !== undefined)
          .sort(([, a], [, b]) => compare(a[order.f], b[order.f]) * (order.dir === "desc" ? -1 : 1));
      }
      if (lim !== null) rows = rows.slice(0, lim);
      return rows.map(([p]) => snap(p));
    };
    return {
      kind: "query",
      col,
      where: (f: string, op: string, v: unknown) => query(col, [...filters, { f, op, v }], order, lim),
      orderBy: (f: string, dir = "asc") => query(col, filters, { f, dir }, lim),
      limit: (n: number) => query(col, filters, order, n),
      select: () => query(col, filters, order, lim),
      count: () => ({
        get: async () => {
          log.push(`count:${col}`);
          return { data: () => ({ count: run().length }) };
        },
      }),
      get: async () => {
        log.push(`query:${col}`);
        const docs = run();
        return { docs, empty: docs.length === 0, size: docs.length, forEach: (cb: Any) => docs.forEach(cb) };
      },
    };
  };
  const apply = (path: string, data: Doc, replace: boolean) => {
    const next: Doc = replace ? {} : { ...(store.get(path) ?? {}) };
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === "object" && "__delete" in v) delete next[k];
      else next[k] = v;
    }
    store.set(path, next);
  };
  const tx = {
    get: async (target: Any) => {
      log.push(target.kind === "doc" ? `read:${target.path}` : `read:query:${target.col}`);
      return target.get();
    },
    set: (ref: Any, data: Doc, opts?: { merge?: boolean }) => {
      log.push(`write:${ref.path}`);
      apply(ref.path, data, !opts?.merge);
    },
    create: (ref: Any, data: Doc) => {
      log.push(`write:${ref.path}`);
      apply(ref.path, data, true);
    },
    update: (ref: Any, data: Doc) => {
      log.push(`write:${ref.path}`);
      apply(ref.path, data, false);
    },
    delete: (ref: Any) => {
      log.push(`delete:${ref.path}`);
      store.delete(ref.path);
    },
  };
  const db = {
    collection: (name: string) => ({ ...query(name), doc: (id: string) => docRef(`${name}/${id}`) }),
    doc: (path: string) => docRef(path),
    runTransaction: vi.fn(async (work: (t: typeof tx) => Promise<unknown>) => work(tx)),
  };
  return { db, store, log };
}

const NOW = new Date("2026-03-10T05:00:00.000Z"); // 08:00 Istanbul

const pending = (extra: Doc = {}): Doc => ({
  title: "Başlık",
  summary: "Özet",
  content: "İçerik",
  status: "pending",
  createdAt: new Date("2026-03-01T00:00:00.000Z"),
  ...extra,
});

let fs: ReturnType<typeof createFirestore>;
function setup(initial: Record<string, Doc>) {
  fs = createFirestore(initial);
  h.getAdminDb.mockReturnValue(fs.db);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("approveArticle (AC10)", () => {
  it("bekleyen makaleyi planlar: status, publishAt, approvedAt, updatedAt yazılır", async () => {
    setup({ "articles/a1": pending() });

    const result = await approveArticle("a1", NOW);

    expect(result.publishAt).toBe("2026-03-10T07:00:00.000Z");
    const doc = fs.store.get("articles/a1")!;
    expect(doc.status).toBe("scheduled");
    expect(iso(doc.publishAt)).toBe("2026-03-10T07:00:00.000Z");
    expect(doc.approvedAt).toBeTruthy();
    expect(doc.updatedAt).toBe("SERVER_TS");
    expect(doc.title).toBe("Başlık");
  });

  it("işlemi tek transaction içinde yapar ve kilit belgesini yazar", async () => {
    setup({ "articles/a1": pending() });

    await approveArticle("a1", NOW);

    expect(fs.db.runTransaction).toHaveBeenCalledTimes(1);
    expect(fs.store.has(LOCK)).toBe(true);
  });

  it("tüm okumalar (kilit, makale, planlı sorgu) ilk yazmadan önce yapılır", async () => {
    setup({ "articles/a1": pending() });

    await approveArticle("a1", NOW);

    expect(fs.log).toContain(`read:${LOCK}`);
    expect(fs.log).toContain("read:articles/a1");
    expect(fs.log).toContain("read:query:articles");
    const firstWrite = fs.log.findIndex((e) => e.startsWith("write:"));
    const lastRead = fs.log.map((e) => e.startsWith("read:")).lastIndexOf(true);
    expect(firstWrite).toBeGreaterThan(-1);
    expect(lastRead).toBeLessThan(firstWrite);
    expect(fs.log.some((e) => e.startsWith("delete:"))).toBe(false);
  });

  it("art arda iki onay ardışık İstanbul günlerine düşer", async () => {
    setup({ "articles/a1": pending(), "articles/a2": pending() });

    const first = await approveArticle("a1", NOW);
    const second = await approveArticle("a2", NOW);

    expect(first.publishAt).toBe("2026-03-10T07:00:00.000Z");
    expect(second.publishAt).toBe("2026-03-11T07:00:00.000Z");
  });

  it("dolu günü atlar: mevcut planlı makale o günü bloklar", async () => {
    setup({
      "articles/s1": {
        status: "scheduled",
        publishAt: new Date("2026-03-10T07:00:00.000Z"),
      },
      "articles/a1": pending(),
    });

    const result = await approveArticle("a1", NOW);

    expect(result.publishAt).toBe("2026-03-11T07:00:00.000Z");
  });

  it("10:00 İstanbul geçtiyse ertesi güne planlar", async () => {
    setup({ "articles/a1": pending() });

    const result = await approveArticle("a1", new Date("2026-03-10T07:30:00.000Z"));

    expect(result.publishAt).toBe("2026-03-11T07:00:00.000Z");
  });

  it("özellik: N onay hep farklı, ardışık İstanbul günlerinde ve 10:00'da yayınlanır", async () => {
    const initial: Record<string, Doc> = {};
    for (let i = 0; i < 15; i++) initial[`articles/p${i}`] = pending();
    setup(initial);

    const slots: Date[] = [];
    for (let i = 0; i < 15; i++) {
      const r = await approveArticle(`p${i}`, NOW);
      slots.push(new Date(r.publishAt));
    }

    const days = slots.map(istanbulDay);
    expect(new Set(days).size).toBe(15);
    for (const s of slots) {
      expect(istanbulHour(s)).toBe(10);
      expect(s.getTime()).toBeGreaterThan(NOW.getTime());
    }
    for (let i = 1; i < slots.length; i++) {
      const diffDays = Math.round((slots[i].getTime() - slots[i - 1].getTime()) / 86_400_000);
      expect(diffDays).toBe(1);
    }
  });

  it("var olmayan makale için 'Makale bulunamadı' hatası verir ve yazmaz", async () => {
    setup({});

    const err = await approveArticle("yok", NOW).catch((e) => e);

    expect(err).toBeInstanceOf(FormError);
    expect(err.message).toBe("Makale bulunamadı");
    expect(fs.log.some((e) => e.startsWith("write:"))).toBe(false);
  });

  it.each([
    ["scheduled", { status: "scheduled", publishAt: new Date("2026-04-01T07:00:00.000Z") }],
    ["rejected", { status: "rejected" }],
    ["eski (status yok)", { title: "Eski", summary: "x", content: "y" }],
  ])("%s durumundaki makaleyi onaylamaz", async (_label, doc) => {
    setup({ "articles/a1": doc });
    const before = JSON.stringify([...fs.store.entries()]);

    const err = await approveArticle("a1", NOW).catch((e) => e);

    expect(err).toBeInstanceOf(FormError);
    expect(err.message).toBe("Bu makale artık onay bekleyen durumda değil");
    expect(JSON.stringify([...fs.store.entries()])).toBe(before);
  });
});

describe("rejectArticle (AC11)", () => {
  it("bekleyen makaleyi reddeder ve kırpılmış notu yazar; belge silinmez", async () => {
    setup({ "articles/a1": pending() });

    await rejectArticle("a1", "  Kaynaklar eksik  ");

    const doc = fs.store.get("articles/a1")!;
    expect(doc.status).toBe("rejected");
    expect(doc.reviewNote).toBe("Kaynaklar eksik");
    expect(doc.updatedAt).toBe("SERVER_TS");
    expect(doc.title).toBe("Başlık");
    expect(fs.log.some((e) => e.startsWith("delete:"))).toBe(false);
  });

  // BH-67: the end of a longer note used to be cut off without a word.
  it("1000 karakteri aşan not kesilmez, mesajla geri çevrilir", async () => {
    setup({ "articles/a1": pending() });
    expect(REVIEW_NOTE_MAX).toBe(1000);

    await expect(rejectArticle("a1", "x".repeat(1001))).rejects.toThrow("en fazla 1000");
    expect(fs.store.get("articles/a1")!.status).toBe("pending");

    await rejectArticle("a1", "x".repeat(1000));
    expect(fs.store.get("articles/a1")!.reviewNote).toHaveLength(1000);
  });

  it("sınırdaki çok satırlı not kesilmez (BH-14)", async () => {
    setup({ "articles/a1": pending() });
    const note = `${"a".repeat(499)}\n${"b".repeat(500)}`;
    await rejectArticle("a1", note.replace("\n", "\r\n"));
    expect(fs.store.get("articles/a1")!.reviewNote).toBe(note);
  });

  it.each(["", "   \n "])("boş not (%j) reviewNote alanını siler", async (note) => {
    setup({ "articles/a1": pending({ reviewNote: "eski not" }) });

    await rejectArticle("a1", note);

    const doc = fs.store.get("articles/a1")!;
    expect(doc.status).toBe("rejected");
    expect("reviewNote" in doc).toBe(false);
  });

  it("işlemi transaction içinde yapar", async () => {
    setup({ "articles/a1": pending() });
    await rejectArticle("a1", "not");
    expect(fs.db.runTransaction).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["scheduled", { status: "scheduled", publishAt: new Date("2026-04-01T07:00:00.000Z") }],
    ["rejected", { status: "rejected" }],
    ["eski", { title: "Eski" }],
  ])("%s durumundaki makaleyi reddetmez", async (_l, doc) => {
    setup({ "articles/a1": doc });
    const before = JSON.stringify([...fs.store.entries()]);

    const err = await rejectArticle("a1", "x").catch((e) => e);

    expect(err).toBeInstanceOf(FormError);
    expect(JSON.stringify([...fs.store.entries()])).toBe(before);
  });

  it("var olmayan makale için 'Makale bulunamadı' hatası verir", async () => {
    setup({});
    const err = await rejectArticle("yok", "x").catch((e) => e);
    expect(err).toBeInstanceOf(FormError);
    expect(err.message).toBe("Makale bulunamadı");
  });
});

describe("unscheduleArticle (AC11)", () => {
  it("gelecekteki planlı makaleyi beklemeye alır; publishAt ve approvedAt silinir", async () => {
    setup({
      "articles/a1": {
        ...pending(),
        status: "scheduled",
        publishAt: new Date("2026-03-11T07:00:00.000Z"),
        approvedAt: new Date("2026-03-09T00:00:00.000Z"),
      },
    });

    await unscheduleArticle("a1", NOW);

    const doc = fs.store.get("articles/a1")!;
    expect(doc.status).toBe("pending");
    expect("publishAt" in doc).toBe(false);
    expect("approvedAt" in doc).toBe(false);
    expect(doc.updatedAt).toBe("SERVER_TS");
  });

  it("yayınlanmış (geçmiş) makale geri alınamaz", async () => {
    setup({
      "articles/a1": { ...pending(), status: "scheduled", publishAt: new Date("2026-03-09T07:00:00.000Z") },
    });

    const err = await unscheduleArticle("a1", NOW).catch((e) => e);

    expect(err).toBeInstanceOf(FormError);
    expect(err.message).toBe("Yayınlanmış makale sıraya geri alınamaz");
    expect(fs.store.get("articles/a1")!.status).toBe("scheduled");
  });

  it("publishAt tam şimdiye eşitse geri alınamaz", async () => {
    setup({ "articles/a1": { ...pending(), status: "scheduled", publishAt: new Date(NOW) } });

    const err = await unscheduleArticle("a1", NOW).catch((e) => e);

    expect(err).toBeInstanceOf(FormError);
    expect(err.message).toBe("Yayınlanmış makale sıraya geri alınamaz");
  });

  it("planlı olmayan makale için FormError verir", async () => {
    setup({ "articles/a1": pending() });
    const err = await unscheduleArticle("a1", NOW).catch((e) => e);
    expect(err).toBeInstanceOf(FormError);
    expect(fs.store.get("articles/a1")!.status).toBe("pending");
  });

  it("var olmayan makale için 'Makale bulunamadı' hatası verir", async () => {
    setup({});
    const err = await unscheduleArticle("yok", NOW).catch((e) => e);
    expect(err).toBeInstanceOf(FormError);
    expect(err.message).toBe("Makale bulunamadı");
  });

  it("geri alınan makale yeniden onaylanabilir", async () => {
    setup({ "articles/a1": pending() });
    await approveArticle("a1", NOW);
    await unscheduleArticle("a1", NOW);
    const again = await approveArticle("a1", NOW);
    expect(again.publishAt).toBe("2026-03-10T07:00:00.000Z");
  });
});

describe("unscheduleArticle: scheduled without valid publishAt", () => {
  it("publishAt yoksa makale beklemeye alınabilir", async () => {
    setup({ "articles/a1": { ...pending(), status: "scheduled" } });
    await unscheduleArticle("a1", NOW);
    expect(fs.store.get("articles/a1")!.status).toBe("pending");
  });
});
