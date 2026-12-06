import { describe, expect, it } from "vitest";
import { contactMethod } from "@/lib/analytics";

describe("contactMethod", () => {
  it("telefon bağlantısını phone olarak sınıflandırır", () => {
    expect(contactMethod("tel:+905551112233")).toBe("phone");
  });

  it("wa.me ve api.whatsapp.com bağlantılarını whatsapp olarak sınıflandırır", () => {
    expect(contactMethod("https://wa.me/905551112233")).toBe("whatsapp");
    expect(
      contactMethod("https://api.whatsapp.com/send?phone=905551112233"),
    ).toBe("whatsapp");
  });

  it("diğer bağlantılar için null döner", () => {
    expect(contactMethod("https://example.com")).toBeNull();
    expect(contactMethod("/iletisim")).toBeNull();
    expect(contactMethod("mailto:info@example.com")).toBeNull();
  });

  it("href yoksa null döner", () => {
    expect(contactMethod(null)).toBeNull();
  });
});

describe("contactMethod (sağlamlaştırma)", () => {
  it("tel: büyük/küçük harf duyarsızdır", () => {
    expect(contactMethod("TEL:+905551112233")).toBe("phone");
  });

  it("whatsapp alan adlarını http ve https ile tanır", () => {
    for (const url of [
      "http://wa.me/90555",
      "https://web.whatsapp.com/send?phone=1",
      "https://chat.whatsapp.com/abc",
      "HTTP://API.WHATSAPP.COM/send",
      "whatsapp://send?phone=90555",
    ]) {
      expect(contactMethod(url)).toBe("whatsapp");
    }
  });

  it("benzer alan adlarını reddeder", () => {
    expect(contactMethod("https://wa.me.evil.com/x")).toBeNull();
    expect(contactMethod("https://notwa.me/x")).toBeNull();
  });
});
