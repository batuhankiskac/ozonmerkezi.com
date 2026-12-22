// Pure slug helpers (no server-only import) shared by public reads, the admin
// save path and tests.
//
// Invariants:
// - Public article URLs are /makaleler/<slug>. The Firestore id still resolves
//   and permanently redirects to the slug, so old links and indexed URLs keep
//   working.
// - A stored `slug` field wins (the generator writes one); otherwise the slug
//   is derived from the title. The admin save path persists the derived slug on
//   the first edit (from the *previous* title) so later title edits never move
//   an already-public URL.
// - Collisions are resolved deterministically by public-since order
//   (publishAt, else createdAt): the article that went public first keeps the
//   bare slug, later ones get -2, -3, ... An older-created draft that is
//   approved later therefore never takes over an already-indexed URL.

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 80;

const TURKISH_MAP: Record<string, string> = {
  ç: "c",
  ğ: "g",
  ı: "i",
  İ: "i",
  ö: "o",
  ş: "s",
  ü: "u",
  â: "a",
  î: "i",
  û: "u",
};

export function isValidSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_SLUG_LENGTH + 20 &&
    // A stored address may carry collision suffixes on top of a full-length slug.
    value.replace(/(?:-\d+)+$/, "").length <= MAX_SLUG_LENGTH &&
    SLUG_PATTERN.test(value)
  );
}

export function slugify(title: string): string {
  const ascii = title
    .replace(/[çğıİöşüâîû]/gi, (ch) => TURKISH_MAP[ch] ?? TURKISH_MAP[ch.toLowerCase()] ?? ch)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (ascii.length <= MAX_SLUG_LENGTH) return ascii;
  // Cut at a word boundary so the slug does not end mid-word.
  const cut = ascii.slice(0, MAX_SLUG_LENGTH + 1);
  const lastDash = cut.lastIndexOf("-");
  return (lastDash > MAX_SLUG_LENGTH / 2 ? cut.slice(0, lastDash) : cut.slice(0, MAX_SLUG_LENGTH))
    .replace(/-+$/g, "");
}

// The slug an article would get before collision handling.
export function baseSlug(article: {
  id: string;
  title: string;
  slug?: string | null;
}): string {
  if (isValidSlug(article.slug)) return article.slug;
  return slugify(article.title) || article.id.toLowerCase();
}

type SluggedArticle = {
  id: string;
  title: string;
  slug?: string | null;
  createdAt: string | null;
  publishAt?: string | null;
};

// id -> slug that must be stored so the remaining articles keep their current
// address once `removedId` is gone (an article at x-2 must not move to x).
export function slugsToFreeze(
  articles: readonly SluggedArticle[],
  removedId: string,
): Map<string, string> {
  const before = assignSlugs(articles);
  const after = assignSlugs(articles.filter((article) => article.id !== removedId));
  if ([...after].every(([id, slug]) => slug === before.get(id))) return new Map();
  // Storing some addresses can free others, so every address that differs from
  // the article's own slug is stored: all slugs are then unique by themselves.
  return new Map(
    articles
      .filter((article) => article.id !== removedId)
      .map((article): [string, string] => [article.id, before.get(article.id)!])
      .filter(([id, slug]) => slug !== baseSlug(articles.find((a) => a.id === id)!)),
  );
}

// id -> unique slug for the given articles.
export function assignSlugs(
  articles: readonly SluggedArticle[],
): Map<string, string> {
  const since = (a: { createdAt: string | null; publishAt?: string | null }) =>
    a.publishAt ?? a.createdAt ?? "\uffff";
  const ordered = [...articles].sort(
    (a, b) => since(a).localeCompare(since(b)) || a.id.localeCompare(b.id),
  );
  const used = new Set<string>();
  const result = new Map<string, string>();
  for (const article of ordered) {
    const base = baseSlug(article);
    let candidate = base;
    for (let n = 2; used.has(candidate); n++) candidate = `${base}-${n}`;
    used.add(candidate);
    result.set(article.id, candidate);
  }
  return result;
}
