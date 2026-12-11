import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vitest";
import { SISTER_SITES } from "@/data/sister-sites";
import { foldTr, sisterLinks } from "@/lib/sister-links";
import { SITE_URL } from "@/lib/site";

const PROFDR = "https://profdrmuharremkiskac.com";
const SIBO = "https://siboklinik.com";
const OZON = "https://ozonmerkezi.com";
const HACAMAT = "https://doktorhacamat.com";

// Bir sitenin gözünden render: kendi adresi hedef olamaz.
function render(markdown: string, self = PROFDR) {
  const sites = SISTER_SITES.filter((s) => s.href !== self);
  return renderToStaticMarkup(
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[sisterLinks(sites)]}
    >
      {markdown}
    </ReactMarkdown>,
  );
}

const hrefs = (html: string) =>
  [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);

describe("foldTr", () => {
  it("keeps length and folds Turkish letters (SIBO is not sıbo)", () => {
    expect(foldTr("SIBO")).toBe("sibo");
    expect(foldTr("İç Hastalıkları ŞĞÜÖÇ")).toBe("ic hastaliklari sguoc");
    expect(foldTr("İİ").length).toBe(2);
  });
});

describe("sisterLinks", () => {
  it("links the first SIBO, ozon and hacamat mention on the main site", () => {
    const html = render(
      "SIBO sık görülür. İkinci SIBO yok.\n\nOzon tedavisi ve hacamat da vardır.",
    );
    expect(html).toContain(`<a href="${SIBO}" data-sister-link="">SIBO</a> sık`);
    expect(hrefs(html)).toEqual([SIBO, OZON]);
    // Toplam üst sınır 2: hacamat bağlanmaz.
    expect(html).toContain("hacamat da");
  });

  it("matches uppercase and lowercase Turkish forms, keeps anchor as written", () => {
    expect(render("Bu bir sibo vakasıdır.")).toContain(">sibo</a>");
    expect(render("Bu bir Sibo vakasıdır.")).toContain(">Sibo</a>");
    expect(render("OZON TEDAVİSİ uygulanır.")).toContain(">OZON TEDAVİSİ</a>");
  });

  it("prefers the longer phrase at the same position", () => {
    expect(render("SIBO nefes testi yapılır.")).toContain(">SIBO nefes testi</a>");
    expect(render("Ozon tedavisi yapılır.")).toContain(">Ozon tedavisi</a>");
  });

  it("includes Turkish suffixes, splits at apostrophes, respects word starts", () => {
    expect(render("Hacamatın etkisi.", SIBO)).toContain(">Hacamatın</a>");
    expect(render("SIBO'nun tedavisi.")).toContain(">SIBO</a>&#x27;nun");
    expect(hrefs(render("Parasibo ve nonozon vardır."))).toEqual([]);
  });

  it("never links a site to itself", () => {
    expect(hrefs(render("SIBO, ozon ve hacamat.", SIBO))).toEqual([OZON, HACAMAT]);
    expect(hrefs(render("İç hastalıkları ve dahiliye.", PROFDR))).toEqual([]);
    expect(hrefs(render("Dahiliye ve ozon.", OZON))).toEqual([PROFDR]);
  });

  it("links the main site from topic sites", () => {
    expect(hrefs(render("İç hastalıkları uzmanı bakar.", HACAMAT))).toEqual([PROFDR]);
    expect(hrefs(render("Fonksiyonel tıp yaklaşımı.", OZON))).toEqual([PROFDR]);
    expect(hrefs(render("Hacamat ile birlikte.", OZON))).toEqual([HACAMAT]);
  });

  it("links each target once and at most two links per article", () => {
    const html = render("SIBO SIBO ozon ozon hacamat hacamat.");
    expect(hrefs(html)).toEqual([SIBO, OZON]);
  });

  it("skips headings, existing links, code and quoted code blocks", () => {
    const html = render(
      [
        "# SIBO başlığı",
        "",
        "[SIBO rehberi](https://example.com) ve `ozon` kodu.",
        "",
        "```",
        "hacamat",
        "```",
        "",
        "Gerçek ozon tedavisi burada.",
      ].join("\n"),
    );
    expect(hrefs(html)).toEqual(["https://example.com", OZON]);
    expect(html).toContain("<h1>SIBO başlığı</h1>");
  });

  it("links inside list items and emphasis", () => {
    const html = render("- Madde bir\n- **hacamat** uygulanır");
    expect(html).toContain(`<strong><a href="${HACAMAT}"`);
  });

  it("stops at the references heading", () => {
    const html = render(
      "Giriş.\n\n## Kaynakça\n\n1. SIBO ve ozon tedavisi üzerine makale.",
    );
    expect(hrefs(html)).toEqual([]);
    const upper = render("Giriş.\n\n### KAYNAKLAR\n\n- ozon tedavisi");
    expect(hrefs(upper)).toEqual([]);
    const ref = render("Giriş.\n\n## References\n\n- hacamat");
    expect(hrefs(ref)).toEqual([]);
  });

  it("uses this site's own SITE_URL to exclude itself by default", async () => {
    const { OTHER_SITES } = await import("@/data/sister-sites");
    const host = new URL(SITE_URL).host;
    expect(OTHER_SITES.some((s) => new URL(s.href).host === host)).toBe(false);
    const html = renderToStaticMarkup(
      <ReactMarkdown rehypePlugins={[sisterLinks()]}>
        {"SIBO ozon hacamat dahiliye"}
      </ReactMarkdown>,
    );
    expect(html).not.toContain(`href="${SITE_URL}`);
  });
});
