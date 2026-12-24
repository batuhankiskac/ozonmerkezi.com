import { describe, expect, it } from "vitest";
import { linkedArticles, relatedArticles } from "@/lib/related";

describe("linkedArticles", () => {
  const list = [
    { id: "a", title: "Tiroid nodülü" },
    { id: "b", title: "Tiroid nodülü biyopsisi" },
    { id: "c", title: "Tiroid nodülü ultrasonu" },
    { id: "d", title: "Tiroid nodülü takibi" },
    { id: "e", title: "Tiroid ameliyatı" },
    { id: "f", title: "Magnezyum eksikliği" },
  ];

  it("keeps the closest matches first and gives every article three inbound links", () => {
    const inbound = new Map(list.map((a) => [a.id, 0]));
    for (const article of list) {
      const ids = linkedArticles(article, list).map((a) => a.id);
      expect(ids.slice(0, 3)).toEqual(relatedArticles(article, list).map((a) => a.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain(article.id);
      expect(ids.length).toBeLessThanOrEqual(6);
      for (const id of ids) inbound.set(id, inbound.get(id)! + 1);
    }
    expect(Math.min(...inbound.values())).toBeGreaterThanOrEqual(3);
  });

  it("does not fail on short lists", () => {
    expect(linkedArticles(list[0], [list[0]])).toEqual([]);
    expect(linkedArticles(list[0], [])).toEqual([]);
  });
});
