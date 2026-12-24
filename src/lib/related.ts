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

// linkedArticles() compares every article with every other one, so the words of
// an article are read once.
const wordCache = new WeakMap<RelatedCandidate, Set<string>>();

function topicWords(article: RelatedCandidate): Set<string> {
  let found = wordCache.get(article);
  if (!found) {
    found = words([article.title, ...(article.keywords ?? [])].join(" "));
    wordCache.set(article, found);
  }
  return found;
}

export function relatedArticles<T extends RelatedCandidate>(
  current: RelatedCandidate,
  all: readonly T[],
  limit = 3,
): T[] {
  const own = topicWords(current);
  return all
    .filter((article) => article.id !== current.id)
    .map((article, index) => {
      const theirs = topicWords(article);
      let score = 0;
      for (const word of theirs) if (own.has(word)) score++;
      return { article, score, index };
    })
    // `all` is newest-first, so the original index is the recency tie-break.
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.article);
}

// Every article should be reachable from at least this many article pages.
const MIN_INBOUND = 3;
// Extra links one page may carry on top of its own closest matches.
const MAX_EXTRA = 3;

// relatedArticles() only looks outward, so an article that is nobody's closest
// match got no link at all and Google left such pages out of its index. This
// keeps those picks and adds links to under-linked articles on the pages whose
// topic is closest to them. The result depends only on the list, so all pages
// agree on who links to whom.
export function linkedArticles<T extends RelatedCandidate>(
  current: RelatedCandidate,
  all: readonly T[],
): T[] {
  const own = relatedArticles(current, all);
  const picks = new Map(
    all.map((article) => [article.id, new Set(relatedArticles(article, all).map((a) => a.id))]),
  );
  const inbound = new Map(all.map((article) => [article.id, 0]));
  for (const ids of picks.values()) {
    for (const id of ids) inbound.set(id, (inbound.get(id) ?? 0) + 1);
  }
  const extras = new Map<string, number>();
  const added: T[] = [];
  for (const target of all) {
    let missing = MIN_INBOUND - (inbound.get(target.id) ?? 0);
    if (missing <= 0) continue;
    for (const source of relatedArticles(target, all, all.length)) {
      if (missing === 0) break;
      const used = extras.get(source.id) ?? 0;
      if (used >= MAX_EXTRA || picks.get(source.id)?.has(target.id)) continue;
      extras.set(source.id, used + 1);
      missing--;
      if (source.id === current.id) added.push(target);
    }
  }
  return [...own, ...added];
}
