// @vitest-environment node
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

const save = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({
  getAdminStorage: () => ({ bucket: () => ({ name: "b", file: () => ({ save }) }) }),
}));

import ArticleFields from "@/components/admin/ArticleFields";
import { serviceLinkFor } from "@/data/service-links";
import { articleCollection } from "@/lib/content-collections";
import { toArticle } from "@/lib/normalize";
import { uploadImage } from "@/lib/uploads";

// BH-43: generated articles carry their own search title and description. The
// form did not show them, so a corrected claim stayed in search results.
describe("search title and description of generated articles", () => {
  const fields = (extra: Record<string, string>) => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ title: "t", summary: "s", content: "c", ...extra })) {
      form.set(key, value);
    }
    return articleCollection.readFields(form);
  };

  it("can be corrected in the edit form", () => {
    const html = renderToStaticMarkup(
      <ArticleFields
        article={toArticle("a", { title: "t", seoTitle: "Eski iddia", metaDescription: "Eski açıklama" })}
      />,
    );
    expect(html).toContain('value="Eski iddia"');
    expect(html).toMatch(/name="metaDescription"[^>]*>Eski açıklama</);
    expect(fields({ seoTitle: " Yeni ", metaDescription: "" })).toMatchObject({
      seoTitle: "Yeni",
      metaDescription: "",
    });
  });

  it("are neither offered nor written for other articles", () => {
    const html = renderToStaticMarkup(<ArticleFields article={toArticle("a", { title: "t" })} />);
    expect(html).not.toMatch(/seoTitle|metaDescription/);
    expect(fields({})).not.toHaveProperty("seoTitle");
    expect(fields({})).not.toHaveProperty("metaDescription");
  });
});

it.each([
  ["Rektal ozon uygulaması nasıl yapılır?", ["rektal ozon", "diyabet"], "rektal-ozon"],
  ["Bel fıtığında ozon tedavisi", ["omuz ağrısı"], "agri-tedavisinde-ozon"],
  ["Majör ozon tedavisi nedir?", ["kalp damar", "ağrı"], "major-ozon-tedavisi"],
  ["Sık sorulan sorular", ["rektal ozon"], "rektal-ozon"],
  ["Diyabetik Yaralarda Ozon Tedavisi", ["diyabetik ayak ozon"], "diyabetik-ayakta-ozon"],
  ["Diyabet ve ozon", ["diyabetik ayak"], "diyabette-ozon"],
])("BH-44: '%s' follows its title before its keywords", (title, keywords, slug) => {
  expect(serviceLinkFor({ title, keywords }).href).toBe(`/hizmetler/${slug}`);
});

describe("BH-45: phone photos with a harmless JPEG irregularity", () => {
  const jpeg = async () => {
    const data = await sharp({
      create: { width: 400, height: 300, channels: 3, background: "#a42" },
    }).jpeg().toBuffer();
    return data;
  };
  const upload = (data: Buffer) =>
    uploadImage(new File([new Uint8Array(data)], "a.jpg", { type: "image/jpeg" }), "articles");

  it("are accepted", async () => {
    const data = await jpeg();
    const scan = data.indexOf(Buffer.from([0xff, 0xda]));
    // Last bytes of the scan header: Ss, Se, AhAl. Some cameras write Se = 0.
    data[scan + 2 + data.readUInt16BE(scan + 2) - 2] = 0;
    await expect(upload(data)).resolves.toBeTruthy();
  });

  it("but a file cut off in transfer is still refused", async () => {
    const data = await jpeg();
    await expect(upload(data.subarray(0, Math.floor(data.length * 0.6)))).rejects.toThrow(
      "Görsel okunamadı",
    );
  });
});

describe("BH-46: npm run migrate:images", () => {
  let dir = "";
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("reads .env.local like the seed script", () => {
    const root = path.join(__dirname, "..");
    dir = mkdtempSync(path.join(root, "node_modules/.migrate-test-"));
    mkdirSync(path.join(dir, "scripts"));
    cpSync(path.join(root, "scripts/migrate-image-fields.mjs"), path.join(dir, "scripts/m.mjs"));
    // The invalid key stops the script before any connection is made.
    writeFileSync(
      path.join(dir, ".env.local"),
      "FIREBASE_PROJECT_ID=demo\nFIREBASE_CLIENT_EMAIL=a@b.c\nFIREBASE_PRIVATE_KEY=invalid\n",
    );
    const { stderr } = spawnSync(process.execPath, [path.join(dir, "scripts/m.mjs")], {
      env: { PATH: process.env.PATH, NODE_ENV: "test" },
      encoding: "utf8",
    });
    expect(stderr).not.toContain("zorunludur");
    expect(stderr).toMatch(/private key/i);
  });
});
