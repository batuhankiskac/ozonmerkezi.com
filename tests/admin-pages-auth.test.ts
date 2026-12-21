import { readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminDb: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: (read: () => unknown) => read,
  updateTag: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminDb: mocks.getAdminDb,
  getAdminStorage: vi.fn(),
}));

const ADMIN_DIR = path.join(__dirname, "../src/app/admin");
const pages = readdirSync(ADMIN_DIR, { recursive: true, encoding: "utf8" })
  .filter((file) => path.basename(file) === "page.tsx")
  // /admin only redirects to the article list and holds no data.
  .filter((file) => file !== "page.tsx");

// BH-10: every admin page checks the session itself; new pages are picked up
// automatically.
describe("admin pages check the session (BH-10)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockRejectedValue(new Error("NEXT_REDIRECT:/login"));
  });

  it("finds the admin pages", () => {
    expect(pages.length).toBeGreaterThanOrEqual(10);
  });

  it.each(pages)("%s redirects before reading any data", async (file) => {
    const { default: Page } = (await import(path.join(ADMIN_DIR, file))) as {
      default: (props: unknown) => unknown;
    };
    const render = async () => Page({ params: Promise.resolve({ id: "doc-1" }) });

    await expect(render()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(mocks.getAdminDb).not.toHaveBeenCalled();
  });
});
