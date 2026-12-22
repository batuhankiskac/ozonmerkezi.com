import { existsSync } from "node:fs";
import fileSystemCache from "next/dist/server/lib/incremental-cache/file-system-cache.js";

// ESM sees the CommonJS module as an object, bundlers and tests as the class.
const FileSystemCache = fileSystemCache.default ?? fileSystemCache;

// Next's own page cache, except that the 404 of an address that never had a page
// is not stored. Next writes a set of files for every such address and never
// removes them, so requests for made-up addresses would fill the disk.
// A page that did exist is still replaced by its 404: skipping that would leave
// the withdrawn content on disk.
export default class PageCache extends FileSystemCache {
  async set(key, data, ctx) {
    if (data?.kind === "APP_PAGE" && data.status === 404) {
      const file = this.getFilePath(`${key}.html`, "APP_PAGE");
      // The path is only known at run time; without the comment the build would
      // copy the whole project next to the server code.
      if (!existsSync(/* turbopackIgnore: true */ file)) return;
    }
    return super.set(key, data, ctx);
  }
}
