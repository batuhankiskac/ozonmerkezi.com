import { describe, expect, it } from "vitest";
import { serviceLinkFor } from "@/data/service-links";

describe("makale → hizmet bağlantısı", () => {
  it("her makale sitenin bir sayfasına bağlanır", () => {
    const link = serviceLinkFor({ title: "TAMAMEN İLGİSİZ BAŞLIK" });
    expect(link.href.startsWith("/")).toBe(true);
    expect(link.title.length).toBeGreaterThan(3);
  });
});
