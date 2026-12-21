// @vitest-environment node
// Side effects of the first bug hunt, found by reviewing its complete diff.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ArticlePreview } from "@/components/admin/ArticlePreview";
import { serviceLinkFor } from "@/data/service-links";
import { toArticle } from "@/lib/normalize";
import { assignSlugs, slugsToFreeze } from "@/lib/slug";

type Doc = { id: string; title: string; slug?: string; createdAt: string };
const doc = (n: number, title: string, slug?: string): Doc => ({
  id: `d${n}`,
  title,
  ...(slug ? { slug } : {}),
  createdAt: new Date(Date.UTC(2026, 0, n + 1)).toISOString(),
});

function addressesAfterDelete(docs: Doc[], removed: string) {
  const frozen = slugsToFreeze(docs, removed);
  const rest = docs
    .filter((d) => d.id !== removed)
    .map((d) => (frozen.has(d.id) ? { ...d, slug: frozen.get(d.id)! } : d));
  return assignSlugs(rest);
}

function expectUnmoved(docs: Doc[], removed: string) {
  const before = assignSlugs(docs);
  const after = addressesAfterDelete(docs, removed);
  for (const [id, slug] of after) expect([id, slug]).toEqual([id, before.get(id)]);
}

describe("addresses after deleting an article", () => {
  it("BH-36: hold for titles that fill the whole slug length", () => {
    const title =
      "Diyabetik ayak yaralarında ozon tedavisi nasıl uygulanır ve kimler için uygundur?";
    const docs = [doc(1, title), doc(2, title), doc(3, title)];
    expect(assignSlugs(docs).get("d2")!.length).toBeGreaterThan(80);
    expectUnmoved(docs, "d1");
  });

  it("BH-37: hold when another article is stored as x-2", () => {
    expectUnmoved([doc(1, "x"), doc(2, "x"), doc(3, "y", "x-2"), doc(4, "x")], "d1");
  });

  it("hold for random mixes of equal, long and suffixed addresses", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const long = "a".repeat(80);
    const titles = ["x", "x 2", "x 2 2", long, `${long} b`];
    const slugs = [undefined, undefined, "x", "x-2", "x-3", long, `${long}-2`];
    for (let run = 0; run < 3000; run++) {
      let docs = Array.from({ length: 2 + next(6) }, (_, i) =>
        doc(i, titles[next(titles.length)], slugs[next(slugs.length)]),
      );
      while (docs.length > 1) {
        const removed = docs[next(docs.length)].id;
        expectUnmoved(docs, removed);
        const after = addressesAfterDelete(docs, removed);
        docs = docs.filter((d) => d.id !== removed).map((d) => ({ ...d, slug: after.get(d.id)! }));
      }
    }
  });
});

it("BH-38: 'ekleme' (to the joint) is a joint topic, 'eklemek' (to add) is not", () => {
  const href = (title: string) => serviceLinkFor({ title }).href;
  expect(href("Ekleme ozon enjeksiyonu nasıl yapılır?")).toBe("/hizmetler/agri-tedavisinde-ozon");
  expect(href("Diyete lif eklemek ve eklemenin yolları")).toBe("/hizmetler");
});

it("BH-39: links in the approval preview never replace the page being reviewed", () => {
  const html = renderToStaticMarkup(
    <ArticlePreview
      article={toArticle("a", {
        title: "t",
        content:
          "[a](https://ozonmerkezi.com/hizmetler) [b](/iletisim) [c](https://example.com/) [d](tel:+90555)",
      })}
    />,
  );
  const target = (href: string) =>
    html.match(new RegExp(`<a[^>]*href="${href}"[^>]*>`))![0].includes('target="_blank"');
  expect(["/hizmetler", "/iletisim", "https://example.com/"].map(target)).toEqual([true, true, true]);
  expect(html).toContain('href="tel:+90555"');
  expect(target("tel:\\+90555")).toBe(false);
});

// The root 404 page loads consent and contact tracking.
it("BH-40: a missing record in the admin panel has its own 404 page", () => {
  expect(existsSync(join(__dirname, "../src/app/admin/not-found.tsx"))).toBe(true);
});
