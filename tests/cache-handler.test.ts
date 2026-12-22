import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { nodeFs } from "next/dist/server/lib/node-fs-methods";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import PageCache from "../cache-handler.mjs";
import { loadNextConfig } from "./load-next-config";

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "page-cache-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const page = (status: number | undefined, html: string) => ({
  kind: "APP_PAGE",
  status,
  html,
  rscData: Buffer.from("rsc"),
  headers: {},
  postponed: undefined,
  segmentData: undefined,
});

function setup() {
  // The class has no types of its own; Next passes it one options object.
  const Handler = PageCache as unknown as new (options: object) => PageCache;
  const cache = new Handler({
    fs: nodeFs,
    flushToDisk: true,
    serverDistDir: path.join(root, "server"),
    revalidatedTags: [],
    maxMemoryCacheSize: 0,
    dev: false,
    _requestHeaders: {},
  });
  const store = (key: string, value: unknown) =>
    cache.set(key, value as never, { cacheControl: { revalidate: 300, expire: undefined } } as never);
  const file = (key: string) => path.join(root, "server", "app", `${key}.html`);
  return { store, file };
}

describe("page cache", () => {
  it("writes no file for the 404 of an address that never had a page", async () => {
    const { store, file } = setup();
    await store("/makaleler/uydurma-adres", page(404, "yok"));
    expect(existsSync(file("/makaleler/uydurma-adres"))).toBe(false);
  });

  it("stores real pages", async () => {
    const { store, file } = setup();
    await store("/makaleler/gercek", page(undefined, "makale"));
    expect(readFileSync(file("/makaleler/gercek"), "utf8")).toBe("makale");
  });

  it("replaces a withdrawn page by its 404", async () => {
    const { store, file } = setup();
    await store("/makaleler/geri-cekilen", page(200, "eski metin"));
    await store("/makaleler/geri-cekilen", page(404, "yok"));
    expect(readFileSync(file("/makaleler/geri-cekilen"), "utf8")).toBe("yok");
  });

  it("is the handler in next.config", async () => {
    const config = await loadNextConfig();
    expect(existsSync(config.cacheHandler!)).toBe(true);
    expect(config.cacheHandler).toMatch(/cache-handler\.mjs$/);
  });
});
