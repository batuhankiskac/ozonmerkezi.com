// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/app/admin/actions", () => ({
  approveArticleAction: vi.fn(),
  rejectArticleAction: vi.fn(),
  unscheduleArticleAction: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/content-admin-read", () => ({
  listPendingArticles: async () => [],
  listScheduledArticles: async () => [],
  countPending: async () => 0,
}));

// There is no DOM in the unit tests; both flows were also checked in a browser.

// BH-33: React resets a form after its action, which erased the typed note when
// rejecting failed.
it("does not submit the review note through a form action", () => {
  const source = readFileSync(
    join(__dirname, "../src/components/admin/ApprovalActions.tsx"),
    "utf8",
  );
  expect(source).not.toMatch(/<form\s+action=\{rejectForm\}/);
  expect(source).toMatch(/<form\s+onSubmit=\{handleReject\}/);
});

// BH-34: the handled article leaves the list together with its own component,
// so the result message needs a place that is still there with an empty list.
it.each(["onay", "takvim"])("keeps a status area on the empty %s page", async (page) => {
  const { default: Page } = (await import(`../src/app/admin/makaleler/${page}/page.tsx`)) as {
    default: () => Promise<ReactElement>;
  };
  expect(renderToStaticMarkup(await Page())).toContain('role="status"');
});
