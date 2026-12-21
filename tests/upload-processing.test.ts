import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ save: vi.fn(), file: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminStorage: () => ({ bucket: () => ({ name: "demo.appspot.com", file: mocks.file }) }),
}));

import { uploadImage } from "@/lib/uploads";
import { parseDownloadUrl } from "@/lib/validation";

const image = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#246" } });
const file = (data: Buffer, name: string, type: string) =>
  new File([new Uint8Array(data)], name, { type });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.file.mockReturnValue({ save: mocks.save });
  mocks.save.mockResolvedValue(undefined);
});

describe("uploadImage with real image data", () => {
  it("resizes, applies EXIF rotation, and returns a URL that resolves to the stored path", async () => {
    const source = await image(2000, 1000).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const result = await uploadImage(file(source, "İLK Görsel (1).JPG", "image/jpeg"), "articles");

    const stored = await sharp(mocks.save.mock.calls[0][0] as Buffer).metadata();
    expect(stored).toMatchObject({ format: "webp", width: 800, height: 1600 });
    expect(stored.exif).toBeUndefined();
    expect(result.imagePath).toMatch(/^articles\/\d+-[a-z0-9-]+\.webp$/);
    expect(parseDownloadUrl(result.imageUrl)).toEqual({
      bucket: "demo.appspot.com",
      path: result.imagePath,
    });
  });

  it("accepts AVIF", async () => {
    const source = await image(64, 64).avif().toBuffer();
    await expect(uploadImage(file(source, "a.avif", "image/avif"), "articles")).resolves.toBeTruthy();
  });

  it.each([
    ["text renamed to .png", async () => Buffer.from("not an image"), "Görsel okunamadı"],
    ["SVG sent as PNG", async () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'), "Yalnız JPEG"],
    ["more than 40 megapixels", () => image(8000, 5100).png().toBuffer(), "çözünürlüğü çok yüksek"],
  ])("refuses %s with a clear message", async (_name, build, message) => {
    await expect(
      uploadImage(file(await build(), "a.png", "image/png"), "articles"),
    ).rejects.toThrow(message);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
