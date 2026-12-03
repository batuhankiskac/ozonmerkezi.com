# Makale onay akışı — Firestore sözleşmesi (v1)

This contract is shared by two codebases and must stay identical in both:
- `makale-studio` (this repo, runs on Batuhan's Mac): generates articles with headless Claude, uploads them as drafts.
- The four site repos (Next.js 16 + Firebase, same template): admin panel shows drafts, the doctor approves, public pages show an approved article only once its publish time has passed.

Each site has its own Firebase project. Everything below is per site.

## Collection `articles` (existing) — new optional fields

| field | type | meaning |
|---|---|---|
| `status` | `"pending" \| "scheduled" \| "rejected"` or missing | missing = legacy article, already public |
| `publishAt` | Firestore Timestamp or missing | set when approved; article is public from this instant |
| `slug` | string | suggested slug (informational in v1) |
| `seoTitle` | string | meta title (≤ 60 chars) |
| `metaDescription` | string | meta description (≤ 160 chars) |
| `keywords` | string[] | target keywords |
| `source` | `"makale-studio"` | marks generated drafts |
| `reviewNote` | string | doctor's note when rejecting (asks for revision) |
| `revisionOf` | string | doc id of the rejected article this one revises |
| `approvedAt` | Timestamp | when approved |
| `revisedAs` | string | set on a rejected doc once a revision was created |

Existing fields keep their meaning: `title`, `summary`, `content` (Markdown body), `citations` (string[]), `imageUrl`, `createdAt`, `updatedAt`.

## Visibility rule (site side)

An article is public (listings, article page, sitemap, related links) iff
`status` is missing, OR `status == "scheduled"` AND `publishAt <= now`.
`pending` and `rejected` are never public: article page returns 404, excluded from sitemap.
Because of ISR caching, a scheduled article may appear up to the revalidate window after `publishAt`; that is accepted.

## Status transitions

- makale-studio creates docs with `status: "pending"`, `source: "makale-studio"`, no `publishAt`.
- Admin "Onayla" (approve): `pending → scheduled`, sets `approvedAt` and `publishAt` = next free daily slot for this site.
- Admin "Reddet" (reject, optional note): `pending → rejected`, sets `reviewNote`.
- Admin "Yayından çek / sıraya geri al": `scheduled` with `publishAt > now` → `pending`, `publishAt` removed.
- makale-studio may read `rejected` docs with a non-empty `reviewNote`, create a revised doc (`pending`, `revisionOf` = old id) and set `revisedAs` = new id on the old doc (old doc stays `rejected`). Rejected docs with `revisedAs` set are not revised again.

## Scheduling rule (one article per site per day)

Slot time: 10:00 Europe/Istanbul (configurable per site, default 10:00).
On approve: `publishAt` = the earliest slot that is (a) in the future and (b) on a calendar day (Europe/Istanbul) with no other `scheduled` article of that site. Approving several articles fills consecutive days in approval order.

## Images

makale-studio uploads the image to the site's Firebase Storage under `articles/` (same folder the admin uploads use) and stores the public download URL in `imageUrl`. Missing image → `imageUrl: null`.
