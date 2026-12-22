// BH-35: an expired session or a dropped connection must not discard what the
// admin has typed. The complete flow was also checked in a browser.
import { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { describe, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getAdminDb: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminDb: mocks.getAdminDb,
  getAdminAuth: () => ({}),
  getAdminStorage: () => null,
}));

import * as actions from "@/app/admin/actions";
import { safeAction } from "@/components/admin/safe-action";
import { proxy } from "@/proxy";

beforeEach(() => vi.clearAllMocks());

type AnyAction = (...args: unknown[]) => Promise<{ error?: string }>;

it.each(Object.entries(actions) as [string, AnyAction][])(
  "%s reports a missing session and touches nothing",
  async (name, action) => {
    const form = new FormData();
    form.set("id", "doc-1");
    const args = /^delete/.test(name)
      ? ["doc-1"]
      : /^update/.test(name)
        ? ["doc-1", {}, form]
        : [{}, form];
    const result = await action(...args);
    expect(result.error).toContain("Oturumunuz sona erdi");
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
  },
);

it("lets server actions reach their own session check without a cookie", () => {
  const send = (method: string, headers?: Record<string, string>) =>
    proxy(new NextRequest("https://ozonmerkezi.com/admin/makaleler", { method, headers }))
      .headers.get("location");
  expect(send("POST", { "next-action": "abc" })).toBeNull();
  expect(send("GET", { "next-action": "abc" })).toBe("https://ozonmerkezi.com/login");
  expect(send("POST")).toBe("https://ozonmerkezi.com/login");
});

it("turns a dropped connection into a form message", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await safeAction(async () => {
    throw new TypeError("Failed to fetch");
  });
  expect(result.error).toContain("Yazdıklarınız duruyor");
});

it("still lets the redirect after a save through", async () => {
  await expect(safeAction(async () => redirect("/admin/makaleler"))).rejects.toThrow(
    "NEXT_REDIRECT",
  );
});

// BH-56: until the page's JavaScript runs, a click on "Sil" deleted without
// asking and "Kaydet" reloaded the page without the typed text.
describe("buttons before the page is interactive", () => {
  it("cannot be pressed", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: DeleteContentForm } = await import("@/components/admin/DeleteContentForm");
    const { default: AdminActionForm } = await import("@/components/admin/AdminActionForm");
    const action = async () => ({});
    for (const html of [
      renderToStaticMarkup(createElement(DeleteContentForm, { id: "a", title: "Yazı", deleteAction: action })),
      renderToStaticMarkup(
        createElement(AdminActionForm, { action, submitLabel: "Kaydet", children: null }),
      ),
    ]) {
      expect(html).toMatch(/<button type="submit" disabled=""/);
      if (html.includes("Kaydet")) expect(html).toContain("<fieldset disabled");
    }
  });
});
