// @vitest-environment node
// BH-60 to BH-65. There is no DOM in the unit tests; the complete flows (two
// approvals in a row, focus, repeated messages) were also checked in a browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import AdminContentList from "@/components/admin/AdminContentList";
import ArticlePreview from "@/components/admin/ArticlePreview";
import AdminActionForm from "@/components/admin/AdminActionForm";
import ArticleFields from "@/components/admin/ArticleFields";
import VideoFields from "@/components/admin/VideoFields";
import { articleCollection } from "@/lib/content-collections";
import { toArticle } from "@/lib/normalize";
import { slugify } from "@/lib/slug";

const source = (path: string) => readFileSync(join(__dirname, "../src", path), "utf8");
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

it("BH-60: the result message can stick: no scroll container around it", () => {
  const main = source("app/admin/layout.module.css").match(/^\.main \{[^}]*\}/m)?.[0];
  expect(main).toBeDefined();
  expect(main).not.toMatch(/overflow(-[xy])?:/);
});

it.each(["onay", "takvim"])("BH-60: %s marks its cards for the move after an action", (page) => {
  expect(source(`app/admin/makaleler/${page}/page.tsx`)).toContain("data-card");
});

it("BH-63: invisible break marks in a pasted title do not reach the address", () => {
  const { title } = articleCollection.readFields(
    form({ title: "Ozon te\u00ADda\u00ADvisi\u200B nedir?", summary: "s", content: "c" }),
  );
  expect(title).toBe("Ozon tedavisi nedir?");
  expect(slugify(title)).toBe("ozon-tedavisi-nedir");
});

it("BH-64: a text that is too long is refused, not cut", () => {
  expect(renderToStaticMarkup(<ArticleFields />)).not.toMatch(/maxlength/i);
  expect(() =>
    articleCollection.readFields(form({ title: "t", summary: "x".repeat(601), content: "c" })),
  ).toThrow("en fazla 600");
});

it("BH-65: a video address without https:// reaches the server, which accepts it", () => {
  const html = renderToStaticMarkup(
    <AdminActionForm action={async () => ({})} submitLabel="Ekle">
      <VideoFields />
    </AdminActionForm>,
  );
  expect(html).toContain('id="url"');
  expect(html).not.toContain('type="url"');
});

it("wide measurement tables scroll inside the page, not with it", () => {
  const page = source("app/admin/olcum/OlcumView.tsx");
  expect(page.match(/<table/g)).toHaveLength(page.match(/className=\{styles\.scroll\}/g)?.length ?? 0);
});

// BH-91: the first card's footnote was opened, next to the button that approves it.
it("BH-91: footnotes of two articles on one page have different ids", () => {
  const ids = ["a", "b"].flatMap((id) => {
    const article = toArticle(id, { title: id, content: "Metin[^1]\n\n[^1]: Not" });
    const html = renderToStaticMarkup(<ArticlePreview article={article} />);
    const target = /href="#([^"]+-fn-1)"/.exec(html)![1];
    expect(html).toContain(`<li id="${target}"`);
    return [...html.matchAll(/ id="([^"]+-fn[^"]*)"/g)].map((match) => match[1]);
  });
  expect(ids).toHaveLength(4);
  expect(new Set(ids).size).toBe(4);
});

it("BH-92: list buttons name their item", () => {
  const html = renderToStaticMarkup(
    <AdminContentList
      title="Makaleler" addHref="/" addLabel="Ekle" emptyText=""
      items={[{ id: "a", title: "Rektal Ozon", editHref: "/a" }]}
      deleteAction={async () => ({})}
    />,
  );
  expect(html).toContain('aria-label="Düzenle: Rektal Ozon"');
  expect(html).toContain('aria-label="Sil: Rektal Ozon"');
});
