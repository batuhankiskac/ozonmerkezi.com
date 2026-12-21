import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  initializeApp: vi.fn((options: unknown) => options),
  bucket: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("firebase-admin/app", () => ({
  applicationDefault: vi.fn(),
  cert: vi.fn((value: unknown) => value),
  getApp: vi.fn(),
  getApps: () => [],
  initializeApp: mocks.initializeApp,
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: vi.fn() }));
vi.mock("firebase-admin/firestore", () => ({ getFirestore: vi.fn(() => ({})) }));
vi.mock("firebase-admin/storage", () => ({
  getStorage: () => ({ bucket: mocks.bucket }),
}));

import { articleCollection } from "@/lib/content-collections";
import { getAdminDb } from "@/lib/firebase-admin";
import { deleteImage } from "@/lib/uploads";
import { loadNextConfig } from "./load-next-config";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("FIREBASE_CLIENT_EMAIL", "a@b.c");
  vi.stubEnv("FIREBASE_PRIVATE_KEY", "key");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET", "demo.appspot.com");
});
afterEach(() => vi.unstubAllEnvs());

describe("blank values copied from env-example.txt (BH-12)", () => {
  it("fall back to the public project id and bucket", () => {
    vi.stubEnv("FIREBASE_PROJECT_ID", "");
    vi.stubEnv("FIREBASE_STORAGE_BUCKET", "");
    expect(getAdminDb()).not.toBeNull();
    expect(mocks.initializeApp).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "demo", storageBucket: "demo.appspot.com" }),
    );
  });

  it("keep image hosts limited to the project's bucket in next.config", async () => {
    vi.stubEnv("FIREBASE_STORAGE_BUCKET", "");
    const config = await loadNextConfig();
    const pattern = config.images?.remotePatterns?.[0] as { pathname: string };
    expect(pattern.pathname).toBe("/v0/b/demo.appspot.com/o/**");
  });
});

describe("old image cleanup (BH-13)", () => {
  it("never throws after the document was already saved or deleted", async () => {
    mocks.bucket.mockImplementation(() => {
      throw new Error("Bucket name not specified or invalid");
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(deleteImage(null, "articles/a.webp")).resolves.toBeUndefined();
    log.mockRestore();
  });
});

describe("line endings sent by browsers (BH-14)", () => {
  // Multipart encoding turns every "\n" into "\r\n", as a browser submit does.
  const submitted = async (fields: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(fields)) data.set(key, value);
    return new Response(data).formData();
  };

  it("a summary at the textarea limit is accepted and stored with \\n", async () => {
    const summary = `${"a".repeat(299)}\n${"b".repeat(300)}`;
    expect(summary).toHaveLength(600);
    const data = await submitted({ title: "T", summary, content: "x\n\ny" });
    expect(data.get("summary")).toHaveLength(601);

    const fields = articleCollection.readFields(data);
    expect(fields.summary).toBe(summary);
    expect(fields.content).toBe("x\n\ny");
  });
});
