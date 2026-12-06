import { describe, expect, it } from "vitest";
import contactData from "@/data/contact.json";
import { whatsappHref } from "@/lib/contact-links";

describe("whatsappHref", () => {
  it("uses the default message and keeps the tracked wa.me prefix", () => {
    const href = whatsappHref();
    expect(href.startsWith("https://wa.me/905322193364?text=")).toBe(true);
    const text = decodeURIComponent(href.split("?text=")[1]);
    expect(text).toBe(contactData.whatsappText);
  });

  it("adds the topic to the message", () => {
    const text = decodeURIComponent(whatsappHref("Diyabet Takibi").split("?text=")[1]);
    expect(text).toBe(
      "Merhaba, web sitenizden ulaşıyorum. Diyabet Takibi hakkında randevu ve bilgi almak istiyorum.",
    );
  });

  it("ignores a blank topic and encodes special characters", () => {
    expect(whatsappHref("  ")).toBe(whatsappHref());
    expect(whatsappHref("A&B")).toContain(encodeURIComponent("A&B"));
  });
});
