import type { Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import { foldTr } from "./sister-links";

// Markdown rules shared by the article page and the approval preview. The stored
// text is never changed; only what the reader would see wrongly is corrected.

type Plugins = NonNullable<Options["remarkPlugins"]>;

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
  data?: { hName?: string; hProperties?: Record<string, unknown> };
  position?: { start: { offset?: number }; end: { offset?: number } };
}

const DIGIT = /\d/;
const WORD = /[\p{L}\p{N}]/u;
const MARKER: Record<string, string> = { emphasis: "*", strong: "**" };

// "2*1 ... 1*1" and "20 ml*10 ... 40 ml*5" are doses, not emphasis: the signs
// would disappear and leave "21 ... 11". True if a marker stands between digits,
// or if both stand inside words and a digit touches one of them. "**20**lik" and
// "CO**2** düzeyi" are emphasis: one marker is at the edge of a word.
function isMultiplication(node: MdNode, source: string): boolean {
  const marker = MARKER[node.type];
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (!marker || start === undefined || end === undefined) return false;
  if (!source.startsWith(marker, start)) return false;
  const sides = (at: number) => [source[at - 1] ?? "", source[at + marker.length] ?? ""];
  const opening = sides(start);
  const closing = sides(end - marker.length);
  const isDigit = (char: string) => DIGIT.test(char);
  if (opening.every(isDigit) || closing.every(isDigit)) return true;
  const around = [...opening, ...closing];
  return around.every((char) => WORD.test(char)) && around.some(isDigit);
}

// Only these tags, without attributes. Others stay visible as text.
const INLINE_TAGS: Record<string, string> = {
  sub: "sub",
  sup: "sup",
  b: "strong",
  strong: "strong",
  i: "em",
  em: "em",
};
const LINE_BREAK = /^<br\s*\/?>$/i;
// "<br>" alone on a line makes the following lines one raw HTML block.
const LEADING_BREAKS = /^(?:\s*<br\s*\/?>[ \t]*(?:\n|$))+/i;

type Parse = (markdown: string) => MdNode;

function convertChildren(children: MdNode[], source: string, parse: Parse): MdNode[] {
  const out: MdNode[] = [];
  const unclosed = new Set<string>();
  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    if (node.type === "html") {
      if (LINE_BREAK.test(node.value ?? "")) {
        out.push({ type: "break" });
        continue;
      }
      const rest = node.value?.replace(LEADING_BREAKS, "");
      if (rest !== undefined && rest !== node.value) {
        out.push(...convertChildren(parse(rest).children ?? [], rest, parse));
        continue;
      }
      const tag = /^<([a-z]+)>$/i.exec(node.value ?? "")?.[1].toLowerCase() ?? "";
      const hName = Object.hasOwn(INLINE_TAGS, tag) ? INLINE_TAGS[tag] : null;
      const close = hName && !unclosed.has(tag)
        ? children.findIndex(
            (other, at) => at > i && other.type === "html" && other.value?.toLowerCase() === `</${tag}>`,
          )
        : -1;
      if (hName && close > 0) {
        out.push({
          type: "inlineTag",
          data: { hName },
          children: convertChildren(children.slice(i + 1, close), source, parse),
        });
        i = close;
        continue;
      }
      if (hName) unclosed.add(tag);
    }
    if (node.children) node.children = convertChildren(node.children, source, parse);
    if (isMultiplication(node, source)) {
      const sign = { type: "text", value: MARKER[node.type] };
      out.push(sign, ...(node.children ?? []), { ...sign });
    } else {
      out.push(node);
    }
  }
  return out;
}

function remarkReadable(this: { parse: (markdown: string) => unknown }) {
  const parse: Parse = (markdown) => this.parse(markdown) as MdNode;
  return (tree: MdNode, file: { toString(): string }) => {
    tree.children = convertChildren(tree.children ?? [], file.toString(), parse);
  };
}

// Ids that the article page itself uses.
const PAGE_IDS = ["main-content", "sources", "related-service", "related-articles", "contact-block"];

const plainText = (node: MdNode): string =>
  node.value ?? (node.children ?? []).map(plainText).join("");

// GitHub style, but folded to ASCII: the letters of a link written by hand or by
// a generator (İ, combining dots) often differ from those in the heading.
const anchorOf = (text: string) =>
  foldTr(text.normalize("NFC"))
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// A contents list ("[Doz](#doz)") needs headings with ids.
function remarkHeadingAnchors() {
  return (tree: MdNode) => {
    const ids = new Set(PAGE_IDS);
    const links: MdNode[] = [];
    const next = new Map<string, number>();
    const visit = (node: MdNode) => {
      if (node.type === "link" && node.url?.startsWith("#")) links.push(node);
      if (node.type === "heading") {
        const base = anchorOf(plainText(node));
        let id = base;
        let n = next.get(base) ?? 1;
        while (ids.has(id)) id = `${base}-${n++}`;
        next.set(base, n);
        if (base) {
          ids.add(id);
          node.data = { ...node.data, hProperties: { ...node.data?.hProperties, id } };
        }
      }
      node.children?.forEach(visit);
    };
    visit(tree);
    for (const link of links) {
      const id = anchorOf(decode(link.url!.slice(1)));
      if (ids.has(id)) link.url = `#${id}`;
    }
  };
}

// A single "~" is a range ("5~10 dakika"), only "~~" strikes through.
const base: Plugins = [[remarkGfm, { singleTilde: false }], remarkReadable];

export const PREVIEW_PLUGINS: Plugins = base;
export const ARTICLE_PLUGINS: Plugins = [...base, remarkHeadingAnchors];

// Texts of the footnotes for screen readers; the defaults are English.
export const FOOTNOTE_OPTIONS: NonNullable<Options["remarkRehypeOptions"]> = {
  footnoteLabel: "Dipnotlar",
  footnoteBackLabel: (reference) => `Metindeki ${reference + 1}. dipnota dön`,
};
