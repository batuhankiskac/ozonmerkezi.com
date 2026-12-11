import { OTHER_SITES, type SisterSite } from "@/data/sister-sites";

// Makale gövdesinde, kardeş sitelerin konusu ilk doğal geçtiği yerde o siteye
// bağlantı verilir. Dönüşüm render anında yapılır; Firestore içeriği değişmez.
// Kural: yalnız paragraf/liste metni; başlık, mevcut bağlantı, kod ve
// kaynakça bölümü dışarıda kalır; her hedef en çok bir kez, toplam en çok 2.

export const MAX_SISTER_LINKS = 2;

// Hedef site -> aranan ifadeler (uzun ifade önce denenir). Ana sayfa adresi
// anahtardır; böylece dosya dört sitede aynı kalır, kendi sitesi OTHER_SITES
// tarafından zaten dışarıda bırakılır.
const TERMS: Record<string, string[]> = {
  "https://profdrmuharremkiskac.com": [
    "iç hastalıkları",
    "dahiliye",
    "fonksiyonel tıp",
  ],
  "https://siboklinik.com": ["SIBO nefes testi", "SIBO tedavisi", "SIBO"],
  "https://ozonmerkezi.com": [
    "ozon tedavisi",
    "ozon terapi",
    "ozonterapi",
    "ozon",
  ],
  "https://doktorhacamat.com": ["hacamat tedavisi", "hacamat"],
};

const FOLD: Record<string, string> = {
  ı: "i", İ: "i", I: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g",
  ü: "u", Ü: "u", ö: "o", Ö: "o", ç: "c", Ç: "c",
};

// Türkçe harfleri ASCII'ye katlar; uzunluk korunur (indeksler geri eşlenir).
// toLocaleLowerCase("tr") kullanılmaz: "SIBO" -> "sıbo" olur ve arama kaçar.
export function foldTr(text: string): string {
  let out = "";
  for (const ch of text) {
    const mapped = FOLD[ch];
    if (mapped) out += mapped;
    else {
      const lower = ch.toLowerCase();
      out += lower.length === ch.length ? lower : ch;
    }
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Matcher {
  site: SisterSite;
  re: RegExp;
}

// Sol sınır kesin; sağda en çok 8 harflik Türkçe ek ("hacamatın",
// "ozonun") bağlantı metnine dahil edilir. "SIBO'nun" kesmeden sonra ayrılır.
function buildMatchers(sites: SisterSite[]): Matcher[] {
  return sites.flatMap((site) => {
    const terms = TERMS[site.href];
    if (!terms) return [];
    const alt = [...terms]
      .sort((a, b) => b.length - a.length)
      .map((t) => escape(foldTr(t)).replace(/ /g, "\\s+"))
      .join("|");
    return [
      {
        site,
        re: new RegExp(`(?<![a-z0-9])(?:${alt})[a-z]{0,8}(?![a-z0-9])`, "g"),
      },
    ];
  });
}

const DEFAULT_MATCHERS = buildMatchers(OTHER_SITES);

export interface SisterMatch {
  site: SisterSite;
  start: number;
  end: number;
}

// `remaining`: henüz bağlanmamış hedefler. Her hedefin en soldaki eşleşmesini
// verir, başlangıca göre sıralı.
export function findSisterMatches(
  text: string,
  remaining: Matcher[] = DEFAULT_MATCHERS,
): SisterMatch[] {
  const folded = foldTr(text);
  const found: SisterMatch[] = [];
  for (const { site, re } of remaining) {
    re.lastIndex = 0;
    const m = re.exec(folded);
    if (m) found.push({ site, start: m.index, end: m.index + m[0].length });
  }
  return found.sort((a, b) => a.start - b.start);
}

// --- Minimal hast (react-markdown rehype) dönüştürücüsü ---------------------

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const SKIP = new Set(["a", "code", "pre", "h1", "h2", "h3", "h4", "h5", "h6"]);
const TEXT_BLOCK = new Set(["p", "li"]);
const HEADING = /^h[1-6]$/;
const REFERENCES = /^(?:\d+[.)]\s*)?(?:kaynaklar|kaynakca|referanslar|references|kaynak listesi)\s*:?$/;

function plainText(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(plainText).join("");
}

const isReferencesTitle = (node: HastNode) =>
  REFERENCES.test(foldTr(plainText(node)).trim());

export function sisterLinks(sites: SisterSite[] = OTHER_SITES) {
  const matchers = buildMatchers(sites);
  return () => (tree: HastNode) => {
    let remaining = matchers;
    let linked = 0;
    let stopped = false;

    const splitText = (node: HastNode): HastNode[] | null => {
      const text = node.value ?? "";
      const out: HastNode[] = [];
      let offset = 0;
      while (linked < MAX_SISTER_LINKS && remaining.length > 0) {
        const hit = findSisterMatches(text.slice(offset), remaining)[0];
        if (!hit) break;
        const start = offset + hit.start;
        const end = offset + hit.end;
        if (start > offset) out.push({ type: "text", value: text.slice(offset, start) });
        out.push({
          type: "element",
          tagName: "a",
          properties: { href: hit.site.href, dataSisterLink: "" },
          children: [{ type: "text", value: text.slice(start, end) }],
        });
        remaining = remaining.filter((m) => m.site.href !== hit.site.href);
        linked += 1;
        offset = end;
      }
      if (out.length === 0) return null;
      if (offset < text.length) out.push({ type: "text", value: text.slice(offset) });
      return out;
    };

    const walk = (node: HastNode, inBlock: boolean) => {
      if (!node.children) return;
      const next: HastNode[] = [];
      for (const child of node.children) {
        if (stopped || linked >= MAX_SISTER_LINKS) {
          next.push(child);
          continue;
        }
        if (child.type === "text") {
          const parts = inBlock ? splitText(child) : null;
          if (parts) next.push(...parts);
          else next.push(child);
          continue;
        }
        if (child.type !== "element") {
          next.push(child);
          continue;
        }
        const tag = child.tagName ?? "";
        if (HEADING.test(tag) && isReferencesTitle(child)) stopped = true;
        else if (tag === "p" && !inBlock && isReferencesTitle(child)) stopped = true;
        else if (!SKIP.has(tag)) walk(child, inBlock || TEXT_BLOCK.has(tag));
        next.push(child);
      }
      node.children = next;
    };
    walk(tree, false);
  };
}
