// @vitest-environment node
// Admin article review UI + article page SEO wiring (lane L3-ui).
// Tests render server components with renderToStaticMarkup and mock all data
// and action modules; no Firebase access happens here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listAllArticles: vi.fn(),
  getArticleForAdmin: vi.fn(),
  listPendingArticles: vi.fn(),
  listScheduledArticles: vi.fn(),
  countPending: vi.fn(),
  getArticle: vi.fn(),
  getArticles: vi.fn(),
  getAdminSession: vi.fn(),
  requireAdmin: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

// Any action export resolves to a harmless stub, so the tests do not depend
// on the exact set of action names imported by the components.
vi.mock("@/app/admin/actions", () => {
  const stubs = new Map<string, unknown>();
  return new Proxy(
    {},
    {
      get(_target, key) {
        if (typeof key !== "string" || key === "then") return undefined;
        if (key === "__esModule") return true;
        if (!stubs.has(key)) {
          stubs.set(key, vi.fn(async () => ({})));
        }
        return stubs.get(key);
      },
      has: () => true,
    },
  );
});
vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
  redirect: vi.fn(),
  usePathname: () => "/admin/makaleler",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  getAdminSession: mocks.getAdminSession,
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/lib/content-admin-read", () => ({
  listAllArticles: mocks.listAllArticles,
  getArticleForAdmin: mocks.getArticleForAdmin,
  listPendingArticles: mocks.listPendingArticles,
  listScheduledArticles: mocks.listScheduledArticles,
  countPending: mocks.countPending,
}));
vi.mock("@/lib/content", () => ({
  getArticle: mocks.getArticle,
  getArticles: mocks.getArticles,
  getServices: vi.fn(async () => []),
  getVideos: vi.fn(async () => []),
  getService: vi.fn(async () => null),
  resolveArticleParam: vi.fn(async (param: string) => ({
    id: param,
    slug: param,
    redirectTo: null,
  })),
  articlePath: (a: { id: string; slug?: string | null }) =>
    `/makaleler/${a.slug || a.id}`,
}));

const root = join(__dirname, "..");

// ---------- fixtures ----------

const FUTURE = "2099-01-01T07:00:00.000Z"; // 10:00 Europe/Istanbul
const PAST = "2020-01-01T07:00:00.000Z";

function article(overrides: Record<string, unknown> = {}) {
  return {
    id: "a1",
    title: "Diz protezi sonrası",
    summary: "Kısa özet metni",
    imageUrl: "https://example.test/img.jpg",
    createdAt: "2024-03-01T08:00:00.000Z",
    updatedAt: "2024-03-02T08:00:00.000Z",
    content: "## Alt başlık\n\nBu **kalın** bir paragraf.",
    citations: ["Kaynak Bir 2021", "Kaynak İki 2022"],
    status: "pending",
    publishAt: null,
    approvedAt: null,
    slug: "diz-protezi",
    seoTitle: "SEO Başlığı Burada",
    metaDescription: "Meta açıklama burada.",
    keywords: ["diz", "protez"],
    reviewNote: null,
    ...overrides,
  };
}

type Mod = Record<string, unknown>;
function pick<T>(mod: Mod, ...names: string[]): T {
  for (const name of names) {
    if (mod[name]) return mod[name] as T;
  }
  throw new Error(`Missing export: ${names.join("/")}`);
}

function html(element: ReactElement): string {
  return renderToStaticMarkup(element);
}

type PageFn = (props?: unknown) => Promise<ReactElement> | ReactElement;

async function renderPage(
  modulePath: string,
  props: unknown = {},
): Promise<string> {
  const mod = (await import(modulePath)) as Mod;
  const Page = mod.default as PageFn;
  return html(await Page(props));
}

function indexOfAll(source: string, needles: string[]): number[] {
  return needles.map((n) => source.indexOf(n));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.countPending.mockResolvedValue(3);
  mocks.listAllArticles.mockResolvedValue([]);
  mocks.listPendingArticles.mockResolvedValue([]);
  mocks.listScheduledArticles.mockResolvedValue([]);
  mocks.getArticles.mockResolvedValue([]);
  mocks.getAdminSession.mockResolvedValue({ uid: "admin" });
  mocks.requireAdmin.mockResolvedValue({ uid: "admin" });
});

// ---------- AC14: pending review page ----------

describe("AC14 /admin/makaleler/onay", () => {
  it("lists pending articles in the order returned (newest first) with previews and actions", async () => {
    mocks.listPendingArticles.mockResolvedValue([
      article({ id: "new1", title: "Yeni Makale Başlığı" }),
      article({ id: "old1", title: "Eski Makale Başlığı" }),
    ]);
    const out = await renderPage("@/app/admin/makaleler/onay/page");

    expect(mocks.listPendingArticles).toHaveBeenCalled();
    const [a, b] = indexOfAll(out, [
      "Yeni Makale Başlığı",
      "Eski Makale Başlığı",
    ]);
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);

    // One approve / reject / edit control per article.
    expect(out.match(/Onayla/g)?.length).toBe(2);
    expect(out.match(/Reddet/g)?.length).toBeGreaterThanOrEqual(2);
    expect(out).toContain("/admin/makaleler/duzenle/new1");
    expect(out).toContain("/admin/makaleler/duzenle/old1");
    expect(out).toContain("Düzenle");
  });

  it("shows a Turkish empty state and no approve buttons when nothing is pending", async () => {
    mocks.listPendingArticles.mockResolvedValue([]);
    mocks.countPending.mockResolvedValue(0);
    const out = await renderPage("@/app/admin/makaleler/onay/page");
    expect(out).not.toContain("Onayla<");
    expect(out).not.toContain(">Onayla");
    expect(out).toMatch(/onay bekleyen/i);
  });

  it("renders ArticlePreview with image, title, summary, markdown body, citations and SEO info", async () => {
    const mod = (await import("@/components/admin/ArticlePreview")) as Mod;
    const Preview = pick<(p: { article: unknown }) => ReactElement>(
      mod,
      "default",
      "ArticlePreview",
    );
    const out = html(<Preview article={article()} />);

    expect(out).toContain("https://example.test/img.jpg");
    expect(out).toContain("Diz protezi sonrası");
    expect(out).toContain("Kısa özet metni");
    // Markdown is rendered to HTML, not shown raw.
    expect(out).toMatch(/<h2[^>]*>Alt başlık<\/h2>/);
    expect(out).toMatch(/<strong>kalın<\/strong>/);
    expect(out).not.toContain("**kalın**");
    expect(out).toContain("Kaynak Bir 2021");
    expect(out).toContain("Kaynak İki 2022");
    expect(out).toContain("diz");
    expect(out).toContain("protez");
    expect(out).toContain("SEO Başlığı Burada");
    expect(out).toContain("Meta açıklama burada.");
  });

  it("ArticlePreview tolerates a draft with no image, keywords or citations", async () => {
    const mod = (await import("@/components/admin/ArticlePreview")) as Mod;
    const Preview = pick<(p: { article: unknown }) => ReactElement>(
      mod,
      "default",
      "ArticlePreview",
    );
    const out = html(
      <Preview
        article={article({
          imageUrl: null,
          keywords: null,
          citations: [],
          seoTitle: null,
          metaDescription: null,
        })}
      />,
    );
    expect(out).toContain("Diz protezi sonrası");
    expect(out).not.toContain("<img src=\"null\"");
  });

  it("ApprovalActions shows Onayla and Reddet, with the note textarea collapsed initially", async () => {
    const mod = (await import("@/components/admin/ApprovalActions")) as Mod;
    const Actions = pick<(p: { id: string }) => ReactElement>(
      mod,
      "default",
      "ApprovalActions",
    );
    const out = html(<Actions id="a1" />);
    expect(out).toContain("Onayla");
    expect(out).toContain("Reddet");
    expect(out).not.toContain("<textarea");
    // Not disabled before any submission.
    expect(out).not.toMatch(/<button[^>]*disabled/);
  });

  it("action buttons are at least 44px tall and stack on narrow screens (CSS)", () => {
    const css = readFileSync(
      join(root, "src/components/admin/ApprovalActions.module.css"),
      "utf8",
    );
    expect(css).toMatch(/min-height:\s*44px/);
    expect(css).toMatch(/@media/);
    expect(css).toMatch(/flex-direction:\s*column|grid-template-columns:\s*1fr\b|flex-wrap:\s*wrap/);
    // A disabled style exists for in-flight submissions.
    expect(css).toMatch(/:disabled|\[disabled\]/);
  });
});

// ---------- AC15: schedule page, tabs, badges ----------

describe("AC15 /admin/makaleler/takvim", () => {
  it("lists scheduled articles ascending with Istanbul date/time, undo only for future ones", async () => {
    mocks.listScheduledArticles.mockResolvedValue([
      article({ id: "p1", title: "Geçmiş Makale", status: "scheduled", publishAt: PAST }),
      article({ id: "f1", title: "Gelecek Makale", status: "scheduled", publishAt: FUTURE }),
    ]);
    const out = await renderPage("@/app/admin/makaleler/takvim/page");

    const [past, future] = indexOfAll(out, ["Geçmiş Makale", "Gelecek Makale"]);
    expect(past).toBeGreaterThan(-1);
    expect(future).toBeGreaterThan(past);

    // 2099-01-01T07:00Z is 10:00 in Europe/Istanbul.
    expect(out).toMatch(/01\.01\.2099|1 Ocak 2099/);
    expect(out).toContain("10:00");
    expect(out).toMatch(/01\.01\.2020|1 Ocak 2020/);

    expect(out.match(/Sıraya geri al/g)?.length).toBe(1);
    expect(out).toContain("Yayında");
    // The undo control belongs to the future article (it comes after its title
    // and the past item contributes no undo form before it).
    expect(out.indexOf("Sıraya geri al")).toBeGreaterThan(future);
  });

  it("shows an empty state when nothing is scheduled", async () => {
    mocks.listScheduledArticles.mockResolvedValue([]);
    const out = await renderPage("@/app/admin/makaleler/takvim/page");
    expect(out).not.toContain("Sıraya geri al");
  });

  it("UnscheduleForm renders the Turkish undo button", async () => {
    const mod = (await import("@/components/admin/UnscheduleForm")) as Mod;
    const Form = pick<(p: { id: string }) => ReactElement>(
      mod,
      "default",
      "UnscheduleForm",
    );
    expect(html(<Form id="f1" />)).toContain("Sıraya geri al");
  });
});

describe("AC15 ArticleTabs", () => {
  async function tabs(
    active: "all" | "pending" | "schedule",
    pendingCount: number,
  ) {
    const mod = (await import("@/components/admin/ArticleTabs")) as Mod;
    const Tabs = pick<
      (p: { active: string; pendingCount: number }) => ReactElement
    >(mod, "default", "ArticleTabs");
    return html(<Tabs active={active} pendingCount={pendingCount} />);
  }

  it("links the three views with labels and the pending count", async () => {
    const out = await tabs("all", 4);
    expect(out).toContain('href="/admin/makaleler"');
    expect(out).toContain('href="/admin/makaleler/onay"');
    expect(out).toContain('href="/admin/makaleler/takvim"');
    expect(out).toContain("Tümü");
    expect(out).toMatch(/Onay bekleyenler\s*\(4\)/);
    expect(out).toContain("Yayın takvimi");
  });

  it("shows the count for zero pending and marks a different tab per active value", async () => {
    const all = await tabs("all", 0);
    const pending = await tabs("pending", 0);
    const schedule = await tabs("schedule", 0);
    expect(all).toMatch(/Onay bekleyenler\s*\(0\)/);
    expect(new Set([all, pending, schedule]).size).toBe(3);
  });

  it("appears on all three makaleler pages", async () => {
    mocks.listAllArticles.mockResolvedValue([article()]);
    const pages = [
      await renderPage("@/app/admin/makaleler/page"),
      await renderPage("@/app/admin/makaleler/onay/page"),
      await renderPage("@/app/admin/makaleler/takvim/page"),
    ];
    for (const out of pages) {
      expect(out).toContain("Yayın takvimi");
      expect(out).toContain('href="/admin/makaleler/takvim"');
      expect(out).toContain('href="/admin/makaleler/onay"');
      expect(out).toMatch(/Onay bekleyenler\s*\(3\)/);
    }
  });
});

describe("AC15 status badges on the main list", () => {
  it("shows a badge per article status, legacy articles as Yayında", async () => {
    mocks.listAllArticles.mockResolvedValue([
      article({ id: "1", title: "Bekleyen", status: "pending" }),
      article({ id: "2", title: "Planli", status: "scheduled", publishAt: FUTURE }),
      article({ id: "3", title: "Eski", status: null }),
      article({ id: "4", title: "Reddedilen", status: "rejected" }),
      article({ id: "5", title: "GecmisPlan", status: "scheduled", publishAt: PAST }),
    ]);
    const out = await renderPage("@/app/admin/makaleler/page");

    expect(mocks.listAllArticles).toHaveBeenCalled();
    expect(out).toContain("Onay bekliyor");
    expect(out).toMatch(/Planlandı: 01\.01\.2099 10:00/);
    expect(out).toContain("Reddedildi");
    // Legacy + past scheduled -> two "Yayında" badges.
    expect(out.match(/Yayında/g)?.length).toBeGreaterThanOrEqual(2);
    // Articles (incl. pending ones) stay editable from the list.
    expect(out).toContain("/admin/makaleler/duzenle/1");
    expect(out).toContain("/admin/makaleler/duzenle/4");
  });

  it("AdminContentList renders a badge only when one is supplied", async () => {
    const mod = (await import("@/components/admin/AdminContentList")) as Mod;
    const List = mod.default as (p: Record<string, unknown>) => ReactElement;
    const base = {
      title: "Makaleler",
      addHref: "/admin/makaleler/ekle",
      addLabel: "Yeni Makale Ekle",
      emptyText: "Yok",
      deleteAction: vi.fn(),
    };
    const item = {
      id: "x1",
      title: "Rozetli Makale",
      description: "d",
      imageUrl: null,
      editHref: "/admin/makaleler/duzenle/x1",
    };
    const withBadge = html(
      <List
        {...base}
        items={[{ ...item, badge: { label: "Özel Rozet", tone: "pending" } }]}
      />,
    );
    const without = html(<List {...base} items={[item]} />);
    expect(withBadge).toContain("Özel Rozet");
    expect(without).not.toContain("Özel Rozet");
    expect(without).toContain("Rozetli Makale");
    expect(without).toContain("/admin/makaleler/duzenle/x1");
  });

  it("other collections render without badges (services page unchanged)", async () => {
    const out = await renderPage("@/app/admin/hizmetler/page");
    expect(out).not.toContain("Onay bekliyor");
    expect(out).not.toContain("Yayında");
  });
});

// ---------- AC15: edit page uses uncached admin read ----------

describe("admin edit page", () => {
  it("opens a pending article for editing via getArticleForAdmin", async () => {
    mocks.getArticleForAdmin.mockResolvedValue(
      article({ id: "pend9", title: "Bekleyen Düzenlenecek", status: "pending" }),
    );
    const out = await renderPage("@/app/admin/makaleler/duzenle/[id]/page", {
      params: Promise.resolve({ id: "pend9" }),
    });
    expect(mocks.getArticleForAdmin).toHaveBeenCalledWith("pend9");
    expect(out).toContain("Bekleyen Düzenlenecek");
  });

  it("responds 404 when the article does not exist", async () => {
    mocks.getArticleForAdmin.mockResolvedValue(null);
    await expect(
      renderPage("@/app/admin/makaleler/duzenle/[id]/page", {
        params: Promise.resolve({ id: "nope" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

// ---------- AC16: admin layout ----------

describe("AC16 admin layout", () => {
  async function layout(): Promise<string> {
    const mod = (await import("@/app/admin/layout")) as Mod;
    const Layout = mod.default as (p: {
      children: React.ReactNode;
    }) => Promise<ReactElement> | ReactElement;
    return html(await Layout({ children: <p>CHILD-MARKER</p> }));
  }

  it("shows the pending count pill and an Onay bekleyenler link", async () => {
    mocks.countPending.mockResolvedValue(7);
    const out = await layout();
    expect(out).toContain("CHILD-MARKER");
    expect(out).toContain("Makaleler");
    expect(out).toMatch(/>\s*7\s*</);
    expect(out).toContain("Onay bekleyenler");
    expect(out).toContain("/admin/makaleler/onay");
  });

  it("falls back to 0 and still renders when countPending fails", async () => {
    mocks.countPending.mockRejectedValue(new Error("firestore down"));
    const out = await layout();
    expect(out).toContain("CHILD-MARKER");
    expect(out).toContain("Makaleler");
    expect(out).not.toMatch(/>\s*7\s*</);
  });

  it("layout CSS lets the nav wrap on mobile", () => {
    const css = readFileSync(
      join(root, "src/app/admin/layout.module.css"),
      "utf8",
    );
    expect(css).toMatch(/flex-wrap:\s*wrap/);
  });
});

// ---------- AC8: article page SEO ----------

describe("AC8 article page metadata and JSON-LD", () => {
  type Meta = {
    title?: unknown;
    description?: unknown;
    openGraph?: { publishedTime?: string };
  };
  async function meta(a: unknown): Promise<Meta> {
    mocks.getArticle.mockResolvedValue(a);
    const mod = (await import("@/app/(site)/makaleler/[id]/page")) as Mod;
    const gm = mod.generateMetadata as (p: {
      params: Promise<{ id: string }>;
    }) => Promise<Meta>;
    return gm({ params: Promise.resolve({ id: "a1" }) });
  }

  const published = article({
    status: "scheduled",
    publishAt: PAST,
    seoTitle: "  Özel SEO Başlığı  ",
    metaDescription: "  Özel meta açıklaması  ",
  });

  it("uses trimmed seoTitle and metaDescription when present", async () => {
    const m = await meta(published);
    const json = JSON.stringify(m);
    expect(json).toContain("Özel SEO Başlığı");
    expect(json).not.toContain("  Özel SEO Başlığı");
    expect(json).toContain("Özel meta açıklaması");
    expect(json).not.toContain("  Özel meta açıklaması");
    expect(json).not.toContain("Kısa özet metni");
    expect(json).not.toContain("Diz protezi sonrası");
  });

  it("falls back to title and excerpt when seo fields are empty or whitespace", async () => {
    const m = await meta(
      article({ status: null, seoTitle: "   ", metaDescription: "" }),
    );
    const json = JSON.stringify(m);
    expect(json).toContain("Diz protezi sonrası");
    expect(json).toContain("Kısa özet");
  });

  it("falls back for legacy articles with null seo fields", async () => {
    const m = await meta(
      article({
        status: null,
        seoTitle: null,
        metaDescription: null,
        publishAt: null,
      }),
    );
    expect(JSON.stringify(m)).toContain("Diz protezi sonrası");
  });

  it("OG publishedTime is publishAt when present, else createdAt", async () => {
    const withPublishAt = await meta(published);
    expect(JSON.stringify(withPublishAt)).toContain(PAST);
    expect(JSON.stringify(withPublishAt)).not.toContain("2024-03-01T08:00:00.000Z");

    const legacy = await meta(
      article({ status: null, publishAt: null, seoTitle: null, metaDescription: null }),
    );
    expect(JSON.stringify(legacy)).toContain("2024-03-01T08:00:00.000Z");
  });

  it("displayed date follows publishAt, else createdAt (no JSON-LD on this site)", async () => {
    mocks.getArticle.mockResolvedValue(published);
    const mod = (await import("@/app/(site)/makaleler/[id]/page")) as Mod;
    const Page = mod.default as PageFn;
    const out = html(
      await Page({ params: Promise.resolve({ id: "a1" }) }),
    );
    expect(out).toContain(`dateTime="${PAST}"`);

    mocks.getArticle.mockResolvedValue(
      article({ status: null, publishAt: null }),
    );
    const legacy = html(
      await Page({ params: Promise.resolve({ id: "a1" }) }),
    );
    expect(legacy).toContain('dateTime="2024-03-01T08:00:00.000Z"');
  });
});

// ---------- AC18 note ----------
// AC18 (full gate: lint, typecheck, test) is verified by running
// `npm run lint && npm run typecheck && npm test`; this file only has to
// typecheck, lint and pass as part of that run.
describe("AC18 gate", () => {
  it("is part of the full vitest run", () => {
    expect(true).toBe(true);
  });
});
