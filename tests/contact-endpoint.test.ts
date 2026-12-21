import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ set: vi.fn(), getArticles: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { increment: (n: number) => n },
}));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminDb: () => ({ collection: () => ({ doc: () => ({ set: mocks.set }) }) }),
}));
vi.mock("@/lib/content", () => ({
  getArticles: mocks.getArticles,
  articlePath: (a: { id: string; slug?: string }) => `/makaleler/${a.slug || a.id}`,
}));

import { POST } from "@/app/api/olcum/route";

const send = (path: string, init: { body?: BodyInit; headers?: Record<string, string> } = {}) =>
  POST(
    new NextRequest("https://ozonmerkezi.com/api/olcum", {
      method: "POST",
      headers: { origin: "https://ozonmerkezi.com", ...init.headers },
      body: init.body ?? JSON.stringify({ event: "phone", source: "direct", path }),
    }),
  );
const written = () => mocks.set.mock.calls.at(-1)?.[0] as Record<string, unknown> | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.set.mockResolvedValue(undefined);
  mocks.getArticles.mockResolvedValue([{ id: "a1", slug: "ozon-nedir" }]);
});

describe("page names stored by the contact counter (BH-22)", () => {
  it.each(["/", "/iletisim", "/hizmetler/rektal-ozon", "/makaleler", "/makaleler/ozon-nedir"])(
    "%s is counted per page",
    async (path) => {
      expect((await send(path)).status).toBe(204);
      expect(written()).toMatchObject({ pages: { [encodeURIComponent(path)]: { phone: 1 } } });
    },
  );

  it.each(["/yok", "/makaleler/uydurma", "/hizmetler/uydurma", "/iletisim/x"])(
    "%s only counts in the totals",
    async (path) => {
      await send(path);
      expect(written()).toMatchObject({ totals: { "direct.phone": 1 } });
      expect(written()).not.toHaveProperty("pages");
    },
  );

  it("still counts the click when the article list cannot be read", async () => {
    mocks.getArticles.mockRejectedValue(new Error("firestore down"));
    await send("/makaleler/ozon-nedir");
    expect(written()).toMatchObject({ totals: { "direct.phone": 1 } });
  });

  it("a trailing slash is the same page", async () => {
    await send("/iletisim/");
    expect(written()).toMatchObject({ pages: { "%2Filetisim": { phone: 1 } } });
  });
});

describe("oversized bodies", () => {
  it("are refused without reading them to the end (BH-23)", async () => {
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        if (pulled > 1000) controller.close();
        else controller.enqueue(new Uint8Array(1024).fill(32));
      },
    });
    const request = new NextRequest("https://ozonmerkezi.com/api/olcum", {
      method: "POST",
      headers: { origin: "https://ozonmerkezi.com" },
      body,
      duplex: "half",
    } as ConstructorParameters<typeof NextRequest>[1]);
    expect((await POST(request)).status).toBe(204);
    expect(pulled).toBeLessThan(20);
    expect(mocks.set).not.toHaveBeenCalled();
  });
});
