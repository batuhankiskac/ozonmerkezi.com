// Page views, entry page and the detailed measurement page.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { summarize, type DayDoc } from "@/lib/contact-stats";

vi.mock("server-only", () => ({}));

function browser(referrer: string, path = "/makaleler/a", historyLength = 1) {
  const sent: Record<string, string>[] = [];
  const target = new EventTarget();
  const document = Object.assign(target, { referrer, prerendering: false });
  const stored = new Map<string, string>();
  vi.stubGlobal("window", {
    history: { length: historyLength },
    sessionStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    },
    location: new URL(`https://ozonmerkezi.com${path}`),
  });
  vi.stubGlobal("document", document);
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body));
  });
  return { sent, document, stored };
}

describe("page view and entry page events", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("sends one view per shown page, also after client-side navigation", async () => {
    const { sent } = browser("https://www.google.com/");
    const beacon = await import("@/lib/contact-beacon");
    beacon.trackPageView("/makaleler/a");
    beacon.trackPageView("/makaleler/a");
    beacon.trackPageView("/iletisim");
    beacon.trackPageView("/makaleler/a");
    expect(sent.map((e) => [e.event, e.path])).toEqual([
      ["view", "/makaleler/a"],
      ["view", "/iletisim"],
      ["view", "/makaleler/a"],
    ]);
  });

  it("does not count a prerendered page until it is shown", async () => {
    const { sent, document } = browser("");
    document.prerendering = true;
    const beacon = await import("@/lib/contact-beacon");
    beacon.trackPageView("/hakkinda");
    expect(sent).toEqual([]);
    document.prerendering = false;
    document.dispatchEvent(new Event("prerenderingchange"));
    expect(sent).toMatchObject([{ event: "view", path: "/hakkinda" }]);
  });

  it("keeps the entry page in sessionStorage and sends it with clicks only", async () => {
    const { sent, stored } = browser("https://www.google.com/", "/makaleler/a");
    const beacon = await import("@/lib/contact-beacon");
    beacon.trackLandingOnce();
    expect(JSON.parse(stored.get("olcum_src")!)).toEqual({ source: "organic", entry: "/makaleler/a" });
    Object.assign(window.location, { pathname: "/iletisim" });
    beacon.sendContactEvent("whatsapp");
    expect(sent[0]).toEqual({ event: "landing", source: "organic", path: "/makaleler/a" });
    expect(sent[1]).toEqual({
      event: "whatsapp",
      source: "organic",
      entry: "/makaleler/a",
      path: "/iletisim",
    });
  });

  it("a stored source of an older page without entry still works", async () => {
    const { sent, stored } = browser("");
    stored.set("olcum_src", JSON.stringify({ source: "ads", campaign: "5" }));
    (await import("@/lib/contact-beacon")).sendContactEvent("phone");
    expect(sent).toEqual([{ event: "phone", source: "ads", campaign: "5", path: "/makaleler/a" }]);
  });

  it("a tab opened from this site has no entry page", async () => {
    const { sent } = browser("https://ozonmerkezi.com/");
    (await import("@/lib/contact-beacon")).sendContactEvent("phone");
    expect(sent[0]).not.toHaveProperty("entry");
  });

  it("sends no identifier or query string", async () => {
    const { sent } = browser("https://www.google.com/?q=x", "/makaleler/a");
    const beacon = await import("@/lib/contact-beacon");
    beacon.trackPageView();
    beacon.sendContactEvent("phone");
    for (const body of sent) {
      expect(Object.keys(body).every((k) => ["event", "source", "campaign", "entry", "path"].includes(k))).toBe(true);
      expect(JSON.stringify(body)).not.toMatch(/gclid|\?/);
    }
  });
});

describe("OlcumView", () => {
  const docs: DayDoc[] = [
    {
      date: "2026-12-21",
      totals: { "organic.landing": 3, "ads.landing": 2, "organic.phone": 1 },
      views: { "%2Fmakaleler%2Fa": 6, "%2F": 3, "%2Fhizmetler%2Fb": 1 },
      entries: { "%2Fmakaleler%2Fa": { organic: 3, ads: 1, direct: 1, phone: 1 } },
      pages: { "%2Filetisim": { phone: 1 } },
      hours: { "10": { landing: 4, phone: 1 } },
    },
    { date: "2026-12-20", totals: { "direct.landing": 5 } },
  ];

  async function render(group: "makale" | null = null, prev = summarize([])) {
    const { default: OlcumView } = await import("@/app/admin/olcum/OlcumView");
    return renderToStaticMarkup(
      <OlcumView
        current={summarize(docs)}
        previous={prev}
        period={7}
        group={group}
        titles={{ "/makaleler/a": "Makale Başlığı", "/hizmetler/b": "Hizmet Başlığı" }}
        dates={["2026-12-21", "2026-12-20", "2026-12-19"]}
      />,
    );
  }

  it("lists every page with a link, title and the date the detail starts", async () => {
    const html = await render();
    expect(html).toContain('href="/makaleler/a"');
    expect(html).toContain("Makale Başlığı");
    expect(html).toContain("Hizmet Başlığı");
    expect(html).toContain("21 Aralık 2026 tarihinden");
    expect(html).toContain("Son 7 gün");
    expect(html).toContain("karşılaştırılamıyor");
  });

  it("filters by group and keeps the period in the links", async () => {
    const html = await render("makale");
    expect(html).toContain("Makale Başlığı");
    expect(html).not.toContain("Hizmet Başlığı");
    expect(html).toContain("/admin/olcum?gun=30&amp;grup=makale");
  });

  it("shows the change against the previous period", async () => {
    const prev = summarize([{ date: "2026-12-10", totals: { "organic.landing": 5 } }]);
    const html = await render(null, prev);
    expect(html).toContain("arttı");
    expect(html).toContain("önceki 7 gün: 5");
  });
});
