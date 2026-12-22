// Pure visibility/badge helpers; no server-only import so tests can use them.
// Firestore rules stay admin-only because all public reads go through
// firebase-admin on the server; visibility is enforced here at read time.
import { formatDateTime } from "@/lib/format";
import { excerpt } from "@/lib/text";
import type { Article } from "@/types/content";

export type BadgeTone = "pending" | "scheduled" | "rejected" | "published";

interface StatusLike {
  status?: string | null;
  publishAt?: string | Date | null;
}

function toTime(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const t = (value instanceof Date ? value : new Date(value)).getTime();
  return Number.isNaN(t) ? null : t;
}

export function isPublic(a: StatusLike, now: Date): boolean {
  if (a.status === null || a.status === undefined) return true;
  if (a.status !== "scheduled") return false;
  const t = toTime(a.publishAt);
  return t !== null && t <= now.getTime();
}

export function articleBadge(
  a: { status?: string | null; publishAt?: string | null },
  now: Date,
): { tone: BadgeTone; label: string } {
  switch (a.status) {
    case "pending":
      return { tone: "pending", label: "Onay bekliyor" };
    case "rejected":
      return { tone: "rejected", label: "Reddedildi" };
    case "scheduled": {
      if (isPublic(a, now)) return { tone: "published", label: "Yayında" };
      const when = formatDateTime(a.publishAt);
      return {
        tone: "scheduled",
        label: when ? `Planlandı: ${when}` : "Planlandı",
      };
    }
    case null:
    case undefined:
      return { tone: "published", label: "Yayında" };
    default:
      return { tone: "rejected", label: "Geçersiz durum" };
  }
}

export function effectivePublishedAt(a: {
  publishAt?: string | null;
  createdAt: string | null;
}): string | null {
  return a.publishAt ?? a.createdAt;
}

// Last change visible to the public. Approving an article updates `updatedAt`
// days before the scheduled publication, so the later of the two wins.
export function effectiveModifiedAt(a: {
  updatedAt: string | null;
  publishAt?: string | null;
  createdAt: string | null;
}): string | null {
  const published = effectivePublishedAt(a);
  if (!a.updatedAt || !published) return a.updatedAt ?? published;
  return a.updatedAt > published ? a.updatedAt : published;
}

// Text for search results, link previews and structured data.
export function articleDescription(
  article: Pick<Article, "metaDescription" | "summary" | "content">,
): string {
  return (
    article.metaDescription?.trim() || excerpt(article.summary) || excerpt(article.content)
  );
}
