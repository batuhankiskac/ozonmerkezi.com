import { describe, expect, it, vi } from "vitest";
import { serviceLinkFor } from "@/data/service-links";
import { SERVICES, servicePath } from "@/data/services";
import { SISTER_SITES } from "@/data/sister-sites";

const getArticles = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/content", () => ({ getArticles, articlePath: () => "" }));

const INDEX = "/hizmetler";
const LOCAL = "/hizmetler/lokal-ozon-uygulamalari";
const PAIN = "/hizmetler/agri-tedavisinde-ozon";

describe("article topic to service page (BH-28)", () => {
  it.each([
    ["Ozon Tedavisinin Yararları", INDEX],
    ["Ozon Kimlere Yararlı Olabilir?", INDEX],
    ["Oksidatif Stresin Yarattığı Etkiler", INDEX],
    ["Beslenmeye Eklemeniz Gerekenler", INDEX],
    ["Kronik Yaralarda Ozon", LOCAL],
    ["Yara İyileşmesi ve Ozon", LOCAL],
    ["Yaranın Bakımı", LOCAL],
    ["Eklem Ağrıları", PAIN],
    ["Eklemlerde Ozon", PAIN],
    ["Ayak Yaralarında Ozon", "/hizmetler/diyabetik-ayakta-ozon"],
  ])("%s", (title, href) => {
    expect(serviceLinkFor({ title }).href).toBe(href);
  });

  it("every service page is found by its own title", () => {
    for (const service of SERVICES) {
      expect(serviceLinkFor({ title: service.title }).href, service.title).toBe(
        servicePath(service.slug),
      );
    }
  });
});

describe("sister site topics (BH-29)", () => {
  it("an upper-case SIBO title matches", async () => {
    const { sisterSiteFor } = await import("@/data/sister-sites");
    expect(sisterSiteFor("SIBO Nedir?")?.href).toBe("https://siboklinik.com");
    expect(SISTER_SITES).toHaveLength(4);
  });
});

describe("service page without Firestore (BH-30)", () => {
  it("still renders its static content when articles cannot be read", async () => {
    getArticles.mockRejectedValue(new Error("firestore down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { default: Page } = await import("@/app/(site)/hizmetler/[slug]/page");
    const page = await Page({ params: Promise.resolve({ slug: "rektal-ozon" }) });
    log.mockRestore();
    expect(page.props).toMatchObject({ relatedArticles: [], service: { slug: "rektal-ozon" } });
  });
});
