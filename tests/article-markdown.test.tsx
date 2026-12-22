// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import ArticleCard from "@/components/ArticleCard";
import ArticlePreview from "@/components/admin/ArticlePreview";
import ContentDetail from "@/components/ContentDetail";
import { serviceLinkFor } from "@/data/service-links";
import { citationParts, cleanCitation } from "@/lib/markdown-media";
import { toArticle } from "@/lib/normalize";
import { stripMarkdown } from "@/lib/text";

const page = (markdown: string) =>
  renderToStaticMarkup(
    <ContentDetail backHref="/" backLabel="x" title="Başlık" markdown={markdown} />,
  );
const preview = (content: string) =>
  renderToStaticMarkup(<ArticlePreview article={toArticle("a", { title: "t", content })} />);

describe.each([
  ["article page", page],
  ["approval preview", preview],
])("%s", (_name, render) => {
  // BH-69: "2*1 ... 1*1" was shown as "21 ... 11", "5~10 ... 20~40" as "510 ... 2040".
  it.each([
    "metformin 2*1 ve gliklazid 1*1 kullanılabilir",
    "Boyut 3*2*1 cm",
    "5~10 dakika, konsantrasyon 20~40 µg/ml",
    "10**3 ile 10**6 arası",
    // BH-75: with units and formulas
    "20 ml*10 seans, sonra 40 ml*5 seans",
    "500 mg*2 ve 1000 mg*1",
    "10 cm*5 cm*2 cm",
    "CaO2 = (1,34*Hb*SaO2) + (0,003*PaO2)",
  ])("shows '%s' as written", (text) => {
    expect(render(text)).toContain(text);
  });

  it("still renders emphasis, also next to numbers", () => {
    const html = render("*önemli* ve **20 dakika** ve ~~eski~~ ve 2*1, *sonra* 1*1");
    expect(html).toContain("<em>önemli</em>");
    expect(html).toContain("<strong>20 dakika</strong>");
    expect(html).toContain("<del>eski</del>");
    expect(html).toContain("2*1, <em>sonra</em> 1*1");
  });

  it("still renders emphasis with a Turkish suffix", () => {
    expect(render("**20**lik kutu, *10*dan fazla, **önemli**dir")).toContain(
      "<strong>20</strong>lik kutu, <em>10</em>dan fazla, <strong>önemli</strong>dir",
    );
  });

  it("does not show a line break at the start of a block", () => {
    const html = render("metin\n\n<br>\nMetin **kalın** 2*1 ve 1*1\n\n<br>\n<br>");
    expect(html).not.toContain("&lt;br");
    expect(html).toContain("Metin <strong>kalın</strong> 2*1 ve 1*1");
  });

  it("handles long hostile input quickly", () => {
    const start = performance.now();
    render("<sub>".repeat(8000));
    render("# a\n".repeat(4000));
    expect(performance.now() - start).toBeLessThan(5000);
  });

  // BH-89: side effect of BH-75
  it("still formats a number at the end of a word", () => {
    expect(render("CO**2** düzeyi, B**12** eksikliği, HbA**1c** değeri, SpO*2* düzeyi")).toContain(
      "CO<strong>2</strong> düzeyi, B<strong>12</strong> eksikliği, HbA<strong>1c</strong> değeri, SpO<em>2</em> düzeyi",
    );
  });

  it("BH-93: labels footnotes in Turkish", () => {
    const html = render("Metin[^1]\n\n[^1]: Not");
    expect(html).toContain("Dipnotlar</h2>");
    expect(html).toContain('aria-label="Metindeki 1. dipnota dön"');
  });

  it("leaves code and addresses alone", () => {
    expect(render("`2*1 ve 1*1`")).toContain("<code>2*1 ve 1*1</code>");
    expect(render("https://x.org/a?q=2*1&r=1*1")).toContain("q=2*1&amp;r=1*1");
  });

  // BH-70: the tags were shown as text.
  it("renders line breaks, sub- and superscript, and no other HTML", () => {
    const html = render(
      "H<sub>2</sub>O<sub>2</sub> ve 10<sup>9</sup>/L\n\n| a | b |\n|---|---|\n| bir<br>iki | c<br/>d |",
    );
    expect(html).toContain("H<sub>2</sub>O<sub>2</sub> ve 10<sup>9</sup>/L");
    expect(html).toMatch(/bir<br\/>\s*iki/);
    expect(html).not.toContain("&lt;");
    const other = render('<img src=x onerror=alert(1)> <sub onclick="x()">2</sub> <sup>açık');
    expect(other).not.toMatch(/<img|<sub|<sup/);
  });
});

// BH-71: a contents list at the start of an article led nowhere.
describe("links to a heading of the same article", () => {
  it("reach it, with Turkish letters and duplicates", () => {
    const html = page(
      "- [Özet](#özet)\n- [İşlem](#i̇şlem)\n- [Doz](#doz-tablosu-1)\n\n## Özet\n\n## İşlem\n\n## Doz tablosu\n\n## Doz tablosu\n\n## Sources",
    );
    const ids = [...html.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(expect.arrayContaining(["ozet", "islem", "doz-tablosu", "doz-tablosu-1"]));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ["ozet", "islem", "doz-tablosu-1"]) expect(html).toContain(`href="#${id}"`);
  });
});

it("BH-70: summaries lose their markup on cards and in descriptions", () => {
  expect(stripMarkdown("O<sub>3</sub> uygulaması")).toBe("O3 uygulaması");
  const html = renderToStaticMarkup(
    <ArticleCard article={toArticle("a", { title: "t", summary: "**Ozon** (O<sub>3</sub>), 2*1" })} />,
  );
  expect(html).toContain("Ozon (O3), 2*1");
});

// BH-76: powers and ordinals must stay the same number.
it.each([
  ["Trombosit 150x10<sup>9</sup>/L altında", "Trombosit 150x10⁹/L altında"],
  ["10<sup>-6</sup> mol, m<sup>2</sup>, Ca<sup>2+</sup>", "10⁻⁶ mol, m², Ca²⁺"],
  ["2. derece yanıklarda ozonlu yağ", "2. derece yanıklarda ozonlu yağ"],
  ["3. Evre hastalıkta ozon", "3. Evre hastalıkta ozon"],
  ["Giriş\n\n2. derece yanık\n3. derece yanık", "Giriş 2. derece yanık 3. derece yanık"],
  ["1. Ozon\n2. Serum", "Ozon Serum"],
])("plain text of '%s'", (value, expected) => {
  expect(stripMarkdown(value)).toBe(expected);
});

it.each([
  ["[PubMed](https://p.org/1)|[DOI](https://doi.org/2)", ["https://p.org/1", "https://doi.org/2"]],
  ["[PubMed](https://p.org/1),[DOI](https://doi.org/2)", ["https://p.org/1", "https://doi.org/2"]],
  ["[WHO](https://who.int/x)'nun raporu", ["https://who.int/x"]],
])("BH-77: addresses in citation '%s'", (value, urls) => {
  expect(citationParts(cleanCitation(value)).filter((part) => part.startsWith("http"))).toEqual(urls);
});

it.each([
  ["[1] Bocci V. Ozone.", "Bocci V. Ozone."],
  ["Elvis AM. [PubMed](https://pubmed.ncbi.nlm.nih.gov/1/).", "Elvis AM. PubMed https://pubmed.ncbi.nlm.nih.gov/1/."],
  ["[https://a.org/x](https://a.org/x)", "https://a.org/x"],
  ["Viebahn R. [Article in German] 2012", "Viebahn R. [Article in German] 2012"],
])("BH-72: citation '%s'", (value, expected) => {
  expect(cleanCitation(value)).toBe(expected);
});

it.each([
  ["Diyabetik Ayağa Ozon Uygulanır mı?", "/hizmetler/diyabetik-ayakta-ozon"],
  ["Omuzda Ağrı ve Ozon", "/hizmetler/omuz-agrisinda-ozon"],
  ["Omzunuz Ağrıyorsa Ozon", "/hizmetler/omuz-agrisinda-ozon"],
  ["Kalbin Damarlarında Ozon Uygulaması", "/hizmetler/koroner-arter-hastaliginda-ozon"],
  ["Majör Depresyonda Destek", "/hizmetler"],
  ["Majör Ozon Nedir?", "/hizmetler/major-ozon-tedavisi"],
])("BH-73: '%s' leads to %s", (title, href) => {
  expect(serviceLinkFor({ title }).href).toBe(href);
});
