# Bug Hunt Ledger

Ids BH-1 to BH-5 belong to the light round of 2026-12-03 (URL, Markdown-link and
YouTube-id parsing; slug collision order); see `tests/seo-fixes.test.ts`.
This ledger starts at BH-10. The repository is public, so security-related rows
stay short and the details go to the owner.

## Risk map
| rank | unit | why (boundary / churn / complexity) | categories |
|---|---|---|---|
| 1 | `src/app/admin/**`, `src/lib/auth.ts`, `src/app/api/session` | auth boundary, few page tests | SEC |
| 2 | `src/lib/slug.ts`, `src/lib/content-admin.ts`, `src/lib/content.ts` | public URLs, Firestore writes, caching | STATE, ERR |
| 3 | `src/lib/article-approval.ts`, `src/lib/publish-schedule.ts` | time zones, concurrency | BND, CONC |
| 4 | `src/lib/schema.ts`, `src/lib/metadata.ts`, `src/app/sitemap.ts` | dates and structured data | CONTRACT |
| 5 | `src/lib/markdown-media.ts`, `ContentDetail`, `ArticlePreview` | parsing of stored text | BND, SEC |
| 6 | `src/app/api/olcum`, `src/lib/contact-stats*.ts`, `contact-beacon.ts` | public write endpoint, recent churn | RES, STATE |
| 7 | `AnalyticsConsent`, `src/app/not-found.tsx`, `ContactClickTracker` | consent state | STATE |
| 8 | `src/data/service-links.ts`, `hizmetler/[slug]` | new, differs from the sister sites | CONTRACT |
| 9 | `scripts/*.mjs`, `src/lib/uploads.ts`, `src/lib/validation.ts` | duplicated rules, file input | BND, ERR |

## Findings
| id | file | cat | defect (one line) | status | test / fix ref |
|---|---|---|---|---|---|
| BH-10 | `src/app/admin/**/page.tsx` | SEC | Admin pages did not check the session themselves | fixed (high) | `tests/admin-pages-auth.test.ts` |

## Eliminated bug classes
| pattern | instances fixed | guard |
|---|---|---|
| Admin page without its own `requireAdmin()` | 11 pages | the test discovers every `page.tsx` under `src/app/admin` |

## Yield
| round | units | findings | confirmed | rejected | medium or higher |
|---|---|---|---|---|---|
| 1 | admin auth: session route, layout, pages, server actions, proxy | 1 | 1 | 0 | 1 |
