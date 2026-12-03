// Pure "related articles" picker (no server-only import). Gives every article
// page a few contextual internal links: articles sharing the most meaningful
// title/keyword words come first, ties and the remainder fall back to newest.

const STOP_WORDS = new Set([
  "nedir", "nedenleri", "belirtileri", "nasil", "nelerdir", "neden", "icin",
  "ile", "olan", "veya", "gibi", "kimlere", "hangi", "kadar", "zaman", "sonra",
  "once", "yapilir", "tedavisi", "tedavi", "hakkinda", "bilinmesi", "gerekenler",
]);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLocaleLowerCase("tr-TR")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ı/g, "i")
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3 && !STOP_WORDS.has(word)),
  );
}

type RelatedCandidate = {
  id: string;
  title: string;
  keywords?: string[];
};

export function relatedArticles<T extends RelatedCandidate>(
  current: RelatedCandidate,
  all: readonly T[],
  limit = 3,
): T[] {
  const own = words([current.title, ...(current.keywords ?? [])].join(" "));
  return all
    .filter((article) => article.id !== current.id)
    .map((article, index) => {
      const theirs = words([article.title, ...(article.keywords ?? [])].join(" "));
      let score = 0;
      for (const word of theirs) if (own.has(word)) score++;
      return { article, score, index };
    })
    // `all` is newest-first, so the original index is the recency tie-break.
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.article);
}
