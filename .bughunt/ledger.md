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
| BH-11 | `src/lib/content-admin.ts`, `src/lib/slug.ts` | STATE | Deleting an article moved every same-title article to a new URL (`x-2` became `x`, old address 404) | fixed (medium) | `tests/slug-stability.test.ts` |
| BH-12 | `src/lib/firebase-admin.ts`, `next.config.ts`, `scripts/*.mjs` | BND | Blank env values copied from `env-example.txt` blocked the documented fallback, so uploads had no bucket | fixed (low) | `tests/admin-config-and-input.test.ts` |
| BH-13 | `src/lib/uploads.ts` | ERR | Image cleanup could throw after the document was committed: the admin saw an error and the public cache was not refreshed | fixed (medium) | `tests/admin-config-and-input.test.ts` |
| BH-14 | `src/lib/validation.ts`, `src/lib/article-approval.ts` | BND | Browsers send `\r\n`: multi-line text at the textarea limit was refused, review notes were cut silently | fixed (low) | `tests/admin-config-and-input.test.ts`, `tests/article-approval.test.ts` |
| - | `src/lib/content-admin.ts` | BND | A selected zero-byte image is ignored without a message | rejected (indistinguishable from "no file" for some form encoders) | - |
| - | `src/lib/content-admin.ts` | STATE | Image of a rejected article may be shared with its revision and be deleted with it | confirmed later as BH-41 | - |
| BH-15 | `src/lib/schema.ts`, `makaleler/[id]/page.tsx`, `src/app/sitemap.ts` | CONTRACT | Scheduled articles were published with a modification date (approval) earlier than the publication date in JSON-LD, Open Graph and the sitemap | fixed (medium) | `tests/publication-dates.test.tsx` |
| BH-16 | `src/lib/schema.ts` | BND | `lastReviewed` used the UTC day; edits between 00:00 and 03:00 Istanbul time showed the previous day | fixed (low) | `tests/publication-dates.test.tsx` |
| BH-17 | `src/lib/schema.ts` | CONTRACT | JSON-LD citations kept list numbers and Markdown marks that the page removes | fixed (low) | `tests/publication-dates.test.tsx` |
| - | `src/lib/publish-schedule.ts`, `src/lib/article-approval.ts` | BND, CONC | Slot at exactly 10:00, day and year rollover, concurrent approvals, invalid dates | rejected (correct and already tested) | - |
| BH-18 | `next.config.ts` | CONTRACT | The Markdown renderer accepts `storage.googleapis.com` images but the CSP blocked them, so they appeared broken | fixed (medium) | `tests/content-links.test.tsx` |
| BH-19 | `src/lib/markdown-media.ts` | BND | Citation addresses written as `<https://...>`, in emphasis or in curly quotes linked to a wrong address | fixed (medium) | `tests/content-links.test.tsx` |
| BH-20 | `src/lib/markdown-media.ts` | BND | An own-domain link with a doubled slash was turned into a link to another host | fixed (low) | `tests/content-links.test.tsx` |
| BH-21 | `src/components/admin/ArticlePreview.tsx` | CONTRACT | The approval preview dropped phone links that the published article keeps | fixed (low) | `tests/content-links.test.tsx` |
| - | `src/lib/text.ts`, `markdown-media.ts`, `sister-links.ts`, `slug.ts` | PERF | Slow regular expressions on 20,000-character hostile input | rejected (all below 150 ms) | - |
| - | `src/lib/schema.ts` | SEC | JSON-LD script breakout | rejected (`<` is escaped, tested) | - |
| BH-22 | `src/lib/contact-stats-server.ts`, `src/lib/public-paths.ts` | RES | The contact counter stored any page name it was sent, so the daily document could grow without limit; a trailing slash also split one page in two | fixed (medium) | `tests/contact-endpoint.test.ts` |
| BH-23 | `src/app/api/olcum/route.ts` | RES | Oversized bodies were read completely before being refused | fixed (low) | `tests/contact-endpoint.test.ts` |
| - | `src/lib/contact-stats.ts` | BND | Istanbul day at UTC midnight, malformed payloads, corrupt stored source | rejected (handled) | - |
| BH-24 | `src/app/not-found.tsx` | STATE | On 404 pages of unmatched URLs the cookie preferences button did nothing and contact clicks were not counted | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-25 | `src/components/AnalyticsConsent.tsx` | STATE | The cookie dialog stayed open over the policy page after following its own link | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-26 | `src/components/AnalyticsConsent.tsx` | STATE | Consent given in another tab started GTM before the consent update, so the first tags ran as denied | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-27 | `tests/e2e/site.spec.ts` | CONTRACT | The e2e suite still expected `/hizmetler` to return 404 | fixed (test only) | `tests/e2e/site.spec.ts` |
| - | `src/app/not-found.tsx` | CONTRACT | 404 pages carry both `noindex` and `index, follow` | rejected (search engines apply the stricter rule, status is 404) | - |
| - | `src/lib/analytics.ts` | STATE | GTM loading without or after withdrawn consent | rejected (browser check: never loaded before consent or after a reload) | - |
| BH-28 | `src/data/service-links.ts` | CONTRACT | Titles with "yararları" or "eklemek" linked to the wound care and joint pain service pages | fixed (low) | `tests/service-topics.test.ts` |
| BH-29 | `src/data/sister-sites.ts` | BND | Upper-case "SIBO" titles did not match the sister site (Turkish lower-casing) | fixed (low) | `tests/service-topics.test.ts` |
| BH-30 | `src/app/(site)/hizmetler/[slug]/page.tsx` | ERR | A failed article read made a static service page fail to render | fixed (medium) | `tests/service-topics.test.ts` |
| - | `src/data/services/**` | CONTRACT | Slugs, references, related links, FAQ schema and unknown-slug 404 | rejected (correct and tested) | - |
| BH-31 | `scripts/seed-content.mjs` | BND | The seed script had its own YouTube pattern: it cut invalid ids to 11 characters, accepted other hosts and refused `/live/` links | fixed (low) | `tests/seed-script.test.ts` |
| BH-32 | `src/lib/uploads.ts` | ERR | Photos above 40 megapixels were reported as unreadable instead of too large | fixed (low) | `tests/upload-processing.test.ts` |
| - | `src/lib/uploads.ts` | SEC, BND | Wrong type behind an image name, EXIF rotation and metadata, AVIF, file names, stored path versus URL | rejected (correct, now tested) | - |
| - | `scripts/seed-content.mjs` | STATE | `--force` with a changed title moves the URL of an article without a stored slug | open question (documented overwrite, seed file is empty) | - |
| BH-33 | `src/components/admin/ApprovalActions.tsx` | STATE | The typed review note was erased when rejecting an article failed | fixed (low) | `tests/approval-feedback.test.tsx`, browser check |
| BH-34 | `src/components/admin/ApprovalActions.tsx`, `UnscheduleForm.tsx` | STATE | The result message (with the publication date) was never visible, because the handled article leaves the list at once | fixed (low) | `tests/approval-feedback.test.tsx`, browser check |
| - | `src/app/(site)/makaleler/[id]/page.tsx` | CONTRACT | The redirect from old `/makaleler/<id>` addresses drops the query string (ad click ids) | open question (reproduced; keeping it needs dynamic rendering or a proxy lookup) | - |
| - | diff of rounds 1-8, admin flow (approve, reject, unschedule, edit, delete, create with image) | all | Run in a browser on a production build with an in-memory Firestore | rejected (no other defect) | - |
| BH-35 | `src/app/admin/actions.ts`, `src/proxy.ts`, `src/components/admin/**` | ERR | Text typed into an admin form was lost when the session had expired or the connection dropped while saving | fixed (medium) | `tests/admin-form-loss.test.ts`, browser check |
| BH-36 | `src/lib/slug.ts` | BND | The address fix BH-11 did not hold for titles of 79-80 slug characters: the stored `-2` address was refused as too long | fixed (low) | `tests/fix-side-effects.test.tsx` |
| BH-37 | `src/lib/slug.ts` | STATE | BH-11 did not hold either when another article is stored as `x-2` | fixed (low) | `tests/fix-side-effects.test.tsx` |
| BH-38 | `src/data/service-links.ts` | BND | The fix BH-28 also excluded "ekleme" (to the joint) | fixed (low) | `tests/fix-side-effects.test.tsx` |
| BH-39 | `src/components/admin/ArticlePreview.tsx` | STATE | Since BH-21, own-site links in the approval preview replaced the page and a typed review note | fixed (low) | `tests/fix-side-effects.test.tsx` |
| BH-40 | `src/app/admin/not-found.tsx` | STATE | Since BH-24, a missing record in the admin panel used the public 404 page with analytics | fixed (low) | `tests/fix-side-effects.test.tsx` |
| BH-41 | `src/lib/content-admin.ts` | STATE | Deleting an article, or replacing its cover, deleted an image file that another article still used | fixed (medium) | `tests/content-admin.test.ts`, browser check |
| - | `src/lib/content-admin.ts` | CONC | Two tabs editing the same article: the later save silently wins | open question (a conflict check would also refuse saves after an approval in another tab) | - |
| - | admin flow in two tabs, slow and failing backend | CONC, ERR | Double click, Enter while saving, approving twice, saving a deleted article, retry after a read failure | rejected (correct) | - |
| - | `src/lib/markdown-media.ts`, `text.ts`, `slug.ts`, `metadata.ts`, `sister-links.ts`, `ContentDetail`, `ArticlePreview` | BND | 20,000 random texts through every parser, 1,500 through the rendered pages | rejected (no crash, unsafe link or lost text; only artificial input gave odd results) | - |
| - | `src/lib/content.ts`, `src/app/sitemap.ts` | STATE | An article reaching `publishAt` while pages are cached | rejected (sitemap at once, pages after the documented window) | - |
| BH-42 | `src/app/globals.css`, `AnalyticsConsent`, `MobileCtaBar`, `(site)/layout.module.css` | STATE | Printed pages missed every section below the first screen (almost the whole home page, references of articles), and fixed bars covered the text | fixed (medium) | `tests/e2e/site.spec.ts` |
| - | public pages at 320, 390 and 1280 px | CONTRACT | axe audit, horizontal overflow, keyboard order, menu and dialog focus, pages without JavaScript | rejected (only a decorative footer word and Markdown task lists were reported) | - |
| BH-43 | `src/components/admin/ArticleFields.tsx`, `src/lib/content-collections.ts` | CONTRACT | Generated articles have their own search title and description; the edit form did not show them, so a corrected claim stayed in Google and JSON-LD | fixed (medium) | `tests/review-findings.test.tsx` |
| BH-44 | `src/data/service-links.ts` | CONTRACT | A side keyword outweighed the article title: the page linked to, and was listed under, the wrong service | fixed (medium) | `tests/review-findings.test.tsx` |
| BH-45 | `src/lib/uploads.ts` | BND | Photos with a harmless JPEG irregularity (known from phone cameras) were refused as unreadable | fixed (low) | `tests/review-findings.test.tsx` |
| BH-46 | `scripts/migrate-image-fields.mjs`, `README.md` | CONTRACT | `migrate:images` ignored `.env.local`; the README admin claim command failed for a base64 key with escaped line breaks | fixed (low) | `tests/review-findings.test.tsx` |
| - | `src/data/seo-titles.ts` | STATE | The four short search titles are tied to the address, so they stay when such an article gets a new title | open question | - |
| - | `src/lib/content.ts` | STATE | After a server restart without a new build, a page changed just before can be served once in its old form | open question (known limit of the in-memory cache tags) | - |
| - | `src/lib/content.ts`, public pages | ERR | Pages during and after a database outage, first load and client navigation | rejected (errors are not cached, pages recover) | - |
| - | admin forms: Back after saving, stale tabs, unreadable image, new deployment while editing | STATE | Old text shown or typed text lost | rejected (correct) | - |
| BH-47 | `src/components/SamePageLinkScroll.tsx` (new), `(site)/layout.tsx` | STATE | A menu, footer or hero link to the section already in the address, and the logo on the home page, did nothing | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-48 | `src/components/Header.module.css` | CONTRACT | The menu button was invisible in high contrast mode | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-49 | `src/components/motion/MotionObserver.tsx` | BND | A section taller than about nine screens (long reference lists) was never revealed | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-50 | `AnalyticsConsent.module.css`, `Header.module.css` | BND | On low screens the cookie dialog ran off the top, and menu rows scrolled over the logo | fixed (low) | `tests/e2e/site.spec.ts` |
| BH-51 | `Header.module.css`, `MobileCtaBar.module.css`, `globals.css` | STATE | During page changes the text was painted over the header and the call bar | fixed (low) | `tests/e2e/site.spec.ts` |
| - | `src/lib/publish-schedule.ts`, `slug.ts`, `article-status.ts` | STATE | 16,000 random approve, withdraw and publish steps: day collisions, moved addresses, dates | rejected (consistent) | - |
| BH-52 | `src/components/SamePageLinkScroll.tsx` | STATE | After a repeated click on a section link the next page opened scrolled down (Next keeps the hash; BH-47 covered only half) | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-53 | `src/components/AnalyticsConsent.tsx`, `src/app/globals.css` | STATE | Page changes also painted text over the first-visit cookie card (missed in BH-51) | fixed (low) | `tests/e2e/site.spec.ts` |
| BH-54 | `src/data/service-links.ts` | CONTRACT | "Diyabetik yara" titles went to the general diabetes page (side effect of BH-44) | fixed (low) | `tests/review-findings.test.tsx` |
| - | `src/components/admin/*`, admin pages at 320 to 1280 px, browser in another time zone | BND | Long texts, wide tables, dates | rejected (only an unbroken 160-character word in a summary overflows) | - |
| - | `content.ts`, `content-admin.ts`, `slug.ts`, `article-approval.ts`, `auth.ts`, `proxy.ts` and 5 more | - | 115 deliberate small code errors: 22 not noticed by the tests, most without effect | tests added for 3 behaviours; the code was correct | `tests/content-visibility.test.ts`, `tests/content-admin.test.ts` |
| BH-55 | `src/app/login/LoginForm.tsx` | STATE, ERR | Fields filled in before the page was interactive were sent empty; a dropped connection was reported as a wrong password | fixed (low) | `tests/login-form.test.tsx` |
| BH-56 | `src/components/admin/SubmitButton.tsx`, `AdminActionForm.tsx` | STATE | Before the page was interactive (slow connection), "Sil" deleted without asking and the edit form lost typed text | fixed (medium) | `tests/admin-form-loss.test.ts` |
| BH-57 | `src/lib/contact-beacon.ts` | STATE | An ad clicked in a tab that had visited the site before was counted under the old source | fixed (medium) | `tests/contact-beacon.test.ts` |
| BH-58 | `src/lib/contact-beacon.ts` | STATE | A site link opened in a new tab counted as a second visit | fixed (low) | `tests/contact-beacon.test.ts` |
| BH-59 | `src/app/(site)/videolar/page.tsx`, `src/lib/content.ts` | ERR | A build that could not read the videos published the page as noindex until its first renewal | fixed (low) | `tests/content-visibility.test.ts` |
| - | `AnalyticsConsent.tsx`, `analytics.ts` | STATE | Google Tag Manager does not see the ad click id if consent is given on a later page | open question (depends on the container and the privacy notice) | - |
| - | `/makaleler/[id]`, `/hizmetler/[slug]` | ERR | Unknown article without JavaScript shows an empty 404; badly encoded addresses return 500 | rejected (framework behaviour, no effect on visitors with JavaScript or on search) | - |
| BH-60 | `src/app/admin/layout.module.css`, `src/components/admin/ApprovalNotice.tsx`, `ApprovalActions.tsx`, `UnscheduleForm.tsx` | STATE | After an approval the message was off screen and the button of another, unread article lay under the pointer: a second press approved it too (BH-34 was incomplete) | fixed (medium) | `tests/admin-flow.test.tsx`, browser check |
| BH-61 | `src/components/admin/ApprovalNotice.tsx`, `ApprovalActions.tsx` | STATE | A repeated result was not announced and focus was lost; an old error hid the reason of the latest one; closing the review note erased it | fixed (low) | browser check |
| BH-62 | `src/components/admin/PendingCount.tsx` (new), `src/app/admin/layout.tsx`, `ArticleTabs.tsx` | STATE | The number in the menu contradicted the one on the page | fixed (low) | browser check |
| BH-63 | `src/lib/content-collections.ts` | BND | Invisible break marks in a title pasted from Word became hyphens in the permanent address | fixed (low) | `tests/admin-flow.test.tsx` |
| BH-64 | `src/components/admin/ArticleFields.tsx`, `AdminActionForm.tsx` | BND | A pasted text over the limit was cut and published without a word; text typed while saving was lost | fixed (medium) | `tests/admin-flow.test.tsx`, browser check |
| BH-65 | `src/components/admin/VideoFields.tsx` | CONTRACT | The browser refused video addresses without https:// that the server accepts | fixed (low) | `tests/admin-flow.test.tsx` |
| - | `src/app/admin/olcum`, `AdminContentList.module.css`, `ArticlePreview.module.css` | BND | Tables and very long words widened the whole page after BH-60 | fixed in the same round (side effect) | `tests/admin-flow.test.tsx` |
| BH-66 | `src/components/admin/ApprovalNotice.tsx` | STATE | While an approval was still running, a note being typed for the next article was interrupted (side effect of BH-60) | fixed (medium) | browser check |
| BH-67 | `src/lib/article-approval.ts`, `ApprovalActions.tsx`, `VideoFields.tsx`, `ServiceFields.tsx` | BND | A long review note was cut without a word (missed in BH-64) | fixed (low) | `tests/article-approval.test.ts` |
| BH-68 | `ArticlePreview.module.css`, `onay.module.css`, `AdminActionForm.tsx`, `PendingCount.tsx` | STATE | Code blocks widened the approval page, a refused save lost the focus, and the menu number could stay old (rest of BH-60, 62, 64) | fixed (low) | browser check |
| - | `src/lib/contact-beacon.ts` | STATE | A call from a site link opened in a new tab counts as "direct", also after an ad | open question (needs data shared between tabs) | - |
| - | `src/lib/content-admin.ts`, `uploads.ts` | STATE | Replacing, sharing and failing to save a cover image in a browser; service and video forms | rejected (correct; BH-41 confirmed in the browser) | - |
| BH-69 | `src/lib/article-markdown.ts` (new), `ContentDetail.tsx`, `ArticlePreview.tsx` | BND | Doses such as "2*1 ... 1*1" or "5~10 ... 20~40" lost their signs and read as other numbers | fixed (high) | `tests/article-markdown.test.tsx` |
| BH-70 | same, `src/lib/text.ts`, `ArticleCard.tsx` | CONTRACT | `<br>`, `<sub>` and `<sup>` were shown as text, also markup in summaries | fixed (medium) | `tests/article-markdown.test.tsx` |
| BH-71 | `src/lib/article-markdown.ts` | CONTRACT | A contents list at the start of an article led nowhere | fixed (low) | `tests/article-markdown.test.tsx` |
| BH-72 | `src/lib/markdown-media.ts` | BND | Citations with "[1]" or a Markdown link were shown raw | fixed (low) | `tests/article-markdown.test.tsx` |
| BH-73 | `src/data/service-links.ts` | CONTRACT | Titles with Turkish suffixes ("ayağa", "omuzda", "kalbin") led to the wrong service | fixed (low) | `tests/article-markdown.test.tsx` |
| BH-74 | `ContentDetail.module.css`, `ArticlePreview.module.css` | BND | On phones tables broke words every few letters instead of scrolling | fixed (medium) | browser check |
| - | tests in a clean copy, two time zones, random order; `seed --dry-run` | - | Hidden dependencies on the machine | rejected (all pass) | - |
| BH-75 | `src/lib/article-markdown.ts` | BND | BH-69 missed doses with units and formulas ("500 mg*2 ve 1000 mg*1"); a `<br>` at the start of a block stayed visible; very long input was slow | fixed (medium) | `tests/article-markdown.test.tsx` |
| BH-76 | `src/lib/text.ts` | BND | Plain text turned 10<sup>9</sup> into 109 (from BH-70) and dropped ordinals such as "2. derece", now also on cards | fixed (medium) | `tests/article-markdown.test.tsx` |
| BH-77 | `src/lib/markdown-media.ts` | BND | Text directly after a Markdown link in a citation became part of the address (from BH-72) | fixed (low) | `tests/article-markdown.test.tsx` |
| - | `src/lib/article-markdown.ts` | - | 30,000 random documents compared with the old rendering (separate reviewer) | rejected (no other text lost) | - |
| BH-78 | `src/app/(site)/page.tsx` | CONTRACT | The home page did not give the size of its share image, unlike the other pages | fixed (low) | `tests/search-preview.test.ts` |
| BH-79 | `src/lib/schema.ts` | CONTRACT | Physician title given twice, and a property that MedicalTherapy does not have | fixed (low) | `tests/search-preview.test.ts` |
| BH-80 | `src/lib/article-status.ts`, `makaleler/[id]/page.tsx` | BND | An article without a summary had no description, and an empty one in structured data | fixed (low) | `tests/search-preview.test.ts` |
| - | `src/app/not-found.tsx` | CONTRACT | Unknown addresses carry the title and description of the home page | open question (page titles are not changed here) | - |
| - | `src/data/services/references.ts` | CONTRACT | A gap inside an author name of one reference | open question (content) | - |
| - | public and admin pages with 1,060 articles, approving among 60 drafts | PERF, CONC | Page times, free publication days | rejected (fast, no day used twice) | - |
| BH-81 | `MobileCtaBar.module.css` | CONTRACT | Keyboard focus disappeared behind the call bar on up to a third of the links | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-82 | `Header.*`, `globals.css`, `HomeHero.module.css` | BND | With a larger browser font the header cut off the name, and the phone button ran off the page | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-83 | `Header.module.css`, `AnalyticsConsent.module.css` | BND | At 300 to 400% zoom the fixed bars left 25 to 43 pixels of the page | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-84 | `src/styles/layout.module.css` | CONTRACT | Dark sections, among them the contraindications, were printed in pale grey on white (missed in BH-42) | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-85 | `HomeHero.module.css` | BND | On a phone held sideways the name card covered the face in the portrait | fixed (low) | `tests/e2e/site.spec.ts` |
| BH-86 | `Header.tsx` | STATE | Back changed the address behind an open mobile menu and left the menu open | fixed (low) | `tests/e2e/site.spec.ts` |
| BH-87 | `SamePageLinkScroll.tsx` | STATE | After a link inside the page (contents list, footnote, skip link) and a visit to another page, Back changed the address but not the page | fixed (medium) | `tests/e2e/site.spec.ts` |
| BH-88 | `AnalyticsConsent.module.css` | STATE | On very low screens the consent card covered the open menu (side effect of BH-83) | fixed (low) | `tests/e2e/site.spec.ts` |
| BH-89 | `src/lib/article-markdown.ts` | BND | "CO**2** düzeyi" showed its asterisks (side effect of BH-75) | fixed (low) | `tests/article-markdown.test.tsx` |
| - | approval page: `ApprovalNotice.tsx`, `ApprovalActions.tsx`, `PendingCount.tsx`, focus after a refused save | - | BH-60 to 62, 66 and 68 are only partly guarded by automatic tests | known gap (checked in a browser; needs a DOM library or a test database) | - |
| - | complete pull request: 42 addresses crawled on the old and the new build | CONTRACT | Changed titles, addresses or headings | rejected (none) | - |
| BH-90 | `src/components/admin/useLeaveWarning.ts` (new), `AdminActionForm.tsx`, `ApprovalActions.tsx` | STATE | Typed text and review notes were lost without a question when a link, a reload or closing the tab left the page | fixed (medium; Back inside the panel cannot be stopped) | browser check |
| BH-91 | `ArticlePreview.tsx`, `src/components/HashLinkHistory.tsx` (new), `admin/layout.tsx` | STATE | On the approval page a footnote opened the one of another article, next to that article's "Onayla", and Back then failed as in BH-87 | fixed (medium) | `tests/admin-flow.test.tsx`, browser check |
| BH-92 | `DeleteContentForm.tsx`, `AdminContentList.tsx` | CONTRACT | The question before deleting did not say which item is meant | fixed (low) | `tests/admin-flow.test.tsx` |
| BH-93 | `ApprovalActions.module.css`, `AdminContentList.module.css`, `admin/layout.module.css`, `article-markdown.ts` | CONTRACT | Buttons without a shape in high contrast mode; English footnote labels for screen readers | fixed (low) | `tests/article-markdown.test.tsx`, browser check |
| - | `ApprovalActions.module.css` | BND | At 400% zoom the message after an approval stays over a third of the window | open question (without it the result would be off screen) | - |
| - | public pages: 40 random visits of 60 steps at five sizes (links, Back, menu, consent, resize, reload) | STATE | Wrong page or position, page left locked, overflow, script errors | rejected (none) | - |
| BH-94 | `useLeaveWarning.ts`, `LogoutButton.tsx` | STATE | Logging out dropped typed text without a question, and phone and mail links asked although they stay (rest of BH-90) | fixed (low) | browser check |
| BH-95 | `src/styles/button.module.css` | CONTRACT | Filled buttons, among them the phone number on the home page, were printed in pale grey or dark on dark (rest of BH-84) | fixed (low) | `tests/e2e/site.spec.ts` |
| BH-96 | `src/components/HashLinkHistory.tsx` | STATE | After the hash was changed by hand, Back could show the page before (rest of BH-87) | fixed (low) | `tests/e2e/site.spec.ts` |
| - | all pages before and after rounds 23 to 25 at nine widths | CONTRACT | Changes of the normal look | rejected (none) | - |
| - | admin panel: 25 random runs in two tabs with failing and slow writes | CONC, ERR | Message, lists, menu number, calendar and public list against the database | rejected (always equal) | - |

## Eliminated bug classes
| pattern | instances fixed | guard |
|---|---|---|
| Admin page without its own `requireAdmin()` | 11 pages | the test discovers every `page.tsx` under `src/app/admin` |
| `process.env.X ?? fallback` with blank values | 5 | grep |
| `updatedAt` shown as the public modification date | 3 | `effectiveModifiedAt()` |
| Link rules duplicated between the article page and the preview | 2 | shared `src/components/MarkdownLink.tsx` |
| Request data used as Firestore field names | 1 (pages) | `isPublicPath()` |
| Static page that depends on an optional Firestore read | 1 | - |
| Parser rules copied into `scripts/` | 1 (YouTube ids) | script tests run the real file with `--dry-run` |
| Unhandled rejection of a server action call | 5 forms | `safeAction()` |

## Yield
Rounds 1 to 9 were merged with pull request 1. Rounds from 10 on are a second hunt on
the merged code, limited by time instead of by the stop rule.

| round | units | findings | confirmed | rejected | medium or higher |
|---|---|---|---|---|---|
| 1 | admin auth: session route, layout, pages, server actions, proxy | 1 | 1 | 0 | 1 |
| 2 | content save/delete, slugs, uploads, Firebase config, form validation | 6 | 4 | 1 | 2 |
| 3 | approval, scheduling, time zones, article dates in JSON-LD, metadata and sitemap | 4 | 3 | 1 | 1 |
| 4 | Markdown, citations, media, CSP, JSON-LD escaping, admin preview | 6 | 4 | 2 | 2 |
| 5 | contact counter: endpoint, storage, summary, client beacon | 3 | 2 | 1 | 1 |
| 6 | consent, contact tracking, 404 pages, headings and landmarks in a real browser | 6 | 4 | 2 | 3 |
| 7 | `hizmetler/[slug]`, service links, sister sites | 4 | 3 | 1 | 1 |
| 8 | uploads with real image data, seed and migration scripts | 4 | 2 | 1 | 0 |
| 9 | diff of rounds 1-8, complete admin flow in a browser, admin reads, metadata, related articles, sister links | 3 | 2 | 0 | 0 |
| 10 | complete diff of pull request 1 (separate reviewer), admin forms with expired session, dropped connection and failing backend | 6 | 6 | 0 | 1 |
| 11 | shared images, admin flow in two tabs with a slow or failing backend | 3 | 1 | 1 | 1 |
| 12 | random input for all parsers, contact summary, publication time against the page cache | 2 | 0 | 2 | 0 |
| 13 | public pages: print, keyboard, screen reader audit, mobile, no JavaScript | 2 | 1 | 1 | 1 |
| 14 | server side (separate reviewer), database outage on public pages, admin navigation in a browser | 8 | 4 | 2 | 2 |
| 15 | public pages in a browser (separate reviewer), random schedule sequences | 6 | 5 | 1 | 3 |
| 16 | second review of the diff since round 10, admin pages, strength of the tests | 4 | 3 | 1 | 1 |
| 17 | login page and slow page start in a browser, HTTP level, visit measurement (separate reviewer) | 8 | 5 | 2 | 2 |
| 18 | complete admin flows in a browser (separate reviewer) | 9 | 9 | 0 | 2 |
| 19 | second review of the diff of rounds 17 and 18, image flows | 6 | 5 | 0 | 1 |
| 20 | ten realistic articles from the visitor's side (separate reviewer), clean install | 7 | 6 | 1 | 3 |
| 21 | second review of the diff of rounds 19 and 20 | 6 | 6 | 0 | 3 |
| 22 | search engine and link preview view of all pages (separate reviewer), large amount of content | 5 | 3 | 0 | 0 |
| 23 | files that no earlier round had named (separate reviewer) | 6 | 6 | 0 | 4 |
| 24 | complete diff of pull request 2 (separate reviewer), strength of its tests | 3 | 3 | 0 | 1 |
| 25 | admin panel by keyboard, zoom and contrast mode (separate reviewer), random visits | 6 | 4 | 0 | 2 |
| 26 | second review of the diff of rounds 23 to 25, random admin runs | 5 | 5 | 0 | 0 |
