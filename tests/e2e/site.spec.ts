import { expect, test, type Page } from "@playwright/test";

test("ana sayfa ve temel navigasyon erişilebilir", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /Medikal Ozon Tedavisi/ }),
  ).toBeVisible();
  if (isMobile) {
    await page.getByRole("button", { name: "Menü", exact: true }).click();
  }
  const navigation = page.getByRole("navigation", { name: "Ana menü" });
  await expect(navigation).toBeVisible();
  await expect(
    navigation.getByRole("link", { name: "Yöntemler", exact: true }),
  ).toBeVisible();
  await expect(
    navigation.getByRole("link", { name: "Randevu Al", exact: true }),
  ).toBeVisible();
});

test("public içerik sayfaları yükleniyor metnine bağımlı değil", async ({
  page,
}) => {
  for (const path of ["/makaleler", "/videolar", "/iletisim"]) {
    await page.goto(path);
    await expect(page.getByText("İçerik hazırlanıyor…")).toHaveCount(0);
    await expect(page.locator("main h1")).toBeVisible();
  }
});

test("kaldırılan ve eski rotalar 404 döner", async ({ request }) => {
  for (const path of ["/hizmetler/olmayan-hizmet", "/hakkinda", "/faydalar", "/index.html"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
  }
});

test("ana sayfa bağlantıları diğer sayfalardan ana sayfaya gider", async ({
  page,
  isMobile,
}) => {
  await page.goto("/iletisim");
  if (isMobile) {
    await page.getByRole("button", { name: "Menü", exact: true }).click();
  }
  await page
    .getByRole("navigation", { name: "Ana menü" })
    .getByRole("link", { name: "Yöntemler", exact: true })
    .click();
  await expect(page).toHaveURL(/\/#yontemler$/);
  await expect(page.locator("#yontemler")).toBeVisible();
});

test("mobil menü Escape ile kapanır", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Yalnız mobil projede çalışır.");
  await page.goto("/");
  const menuButton = page.locator('button[aria-controls="primary-navigation"]');
  await menuButton.click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
});

test("analiz tercihi saklanır", async ({ page }) => {
  await page.goto("/");
  const banner = page.getByRole("complementary", {
    name: "Çerez tercihleri",
  });
  await expect(banner).toBeVisible();
  await page.getByRole("button", { name: "Reddet" }).click();
  await expect(banner).toHaveCount(0);
  await page.reload();
  await expect(banner).toHaveCount(0);
  await page.getByRole("button", { name: "Çerez tercihleri" }).click();
  await expect(page.getByRole("dialog", { name: "Çerez tercihleri" })).toBeVisible();
});

test("çerez paneli Escape ile kapanır ve odağı geri verir", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("analytics-consent", "rejected"));
  await page.reload();
  const trigger = page.getByRole("button", { name: "Çerez tercihleri" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Çerez tercihleri" });
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog.getByRole("button", { name: "Kapat" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("içeriğe atla bağlantısı ana içeriğe odaklanır", async ({ page }) => {
  await page.goto("/makaleler");
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "İçeriğe atla" });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toHaveAttribute("href", "#main-content");
});

test("gizlilik sayfası KVKK metnini ve veri sorumlusunu gösterir", async ({
  page,
}) => {
  await page.goto("/gizlilik");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Gizlilik ve Çerez Politikası / KVKK Aydınlatma Metni",
    }),
  ).toBeVisible();
  await expect(page.getByText("Bu metin bir şablondur.")).toHaveCount(0);
  await expect(page.getByText("kampanyasının numarası")).toBeVisible();
});

test("consent varsayılanı reddedilmiş başlar; GTM kabul edilene kadar yüklenmez", async ({
  page,
}) => {
  await page.goto("/iletisim");
  await page.waitForFunction(() =>
    (window.dataLayer ?? []).some(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        (entry as ArrayLike<unknown>)[0] === "consent" &&
        (entry as ArrayLike<unknown>)[1] === "default",
    ),
  );
  await expect(
    page.locator('script[src*="googletagmanager.com/gtm.js"]'),
  ).toHaveCount(0);
  const consentDefault = await page.evaluate(() => {
    const entry = (window.dataLayer ?? []).find(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        (item as ArrayLike<unknown>)[0] === "consent" &&
        (item as ArrayLike<unknown>)[1] === "default",
    ) as ArrayLike<unknown> | undefined;
    return entry?.[2];
  });
  expect(consentDefault).toMatchObject({ ad_storage: "denied" });

  // Bağlantının açılmasını engelleyip yalnız olayı doğrula.
  await page.evaluate(() =>
    document.addEventListener("click", (event) => event.preventDefault()),
  );
  await page
    .getByRole("main")
    .getByRole("link", { name: "WhatsApp üzerinden yaz" })
    .click();
  const events = await page.evaluate(() =>
    (window.dataLayer ?? []).filter(
      (entry) => (entry as { event?: string }).event === "contact_click",
    ),
  );
  expect(events).toContainEqual(
    expect.objectContaining({ contact_method: "whatsapp" }),
  );
});

test("kabul edilene kadar GTM betiği eklenmez, kabulden sonra eklenir", async ({
  page,
}) => {
  await page.goto("/");
  const gtmScript = page.locator('script[src*="googletagmanager.com/gtm.js"]');
  await expect(page.getByRole("button", { name: "Kabul Et" })).toBeVisible();
  await expect(gtmScript).toHaveCount(0);
  await page.getByRole("button", { name: "Kabul Et" }).click();
  await expect(gtmScript).toHaveCount(1);
});

test("aktif sayfa bağlantısı işaretlenir", async ({ page, isMobile }) => {
  await page.goto("/iletisim");
  if (isMobile) {
    await page.getByRole("button", { name: "Menü", exact: true }).click();
  }
  const navigation = page.getByRole("navigation", { name: "Ana menü" });
  await expect(
    navigation.getByRole("link", { name: "Randevu Al", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    navigation.getByRole("link", { name: "Yöntemler", exact: true }),
  ).not.toHaveAttribute("aria-current", "page");
});

test("makaleler sayfasında Makaleler bağlantısı işaretlenir", async ({
  page,
  isMobile,
}) => {
  await page.goto("/makaleler");
  if (isMobile) {
    await page.getByRole("button", { name: "Menü", exact: true }).click();
  }
  await expect(
    page
      .getByRole("navigation", { name: "Ana menü" })
      .getByRole("link", { name: "Makaleler", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("anonim admin isteği login sayfasına yönlenir", async ({ page }) => {
  await page.goto("/admin/hizmetler");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Admin Girişi" }),
  ).toBeVisible();
});

test("sahte admin cookie'si sunucu doğrulamasını geçemez", async ({
  context,
  page,
}) => {
  await context.addCookies([
    {
      name: "admin_session",
      value: "sahte-session",
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  await page.goto("/admin/hizmetler");
  await expect(page).toHaveURL(/\/login$/);
});

test("sitemap olmayan video detay rotaları üretmez", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.ok()).toBeTruthy();
  const body = await response.text();
  expect(body).not.toMatch(/\/videolar\/[^<]+/);
});

test("temel güvenlik başlıkları gönderilir", async ({ request }) => {
  const response = await request.get("/");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(response.headers()["content-security-policy"]).toContain(
    "default-src 'self'",
  );
});

const adminCredentialsAvailable = Boolean(
  process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_PASSWORD,
);

// Test yarıda kalsa bile oluşturulan geçici hizmetler arayüzden silinir.
async function deleteServicesMatching(page: Page, title: string) {
  await page.goto("/admin/hizmetler");
  if (!/\/admin\/hizmetler$/.test(page.url())) return;
  const items = page.getByRole("article").filter({ hasText: title });
  for (let attempt = 0; attempt < 5 && (await items.count()) > 0; attempt++) {
    const remaining = await items.count();
    page.once("dialog", (dialog) => dialog.accept());
    await items.first().getByRole("button", { name: "Sil" }).click();
    await expect(items).toHaveCount(remaining - 1);
  }
}

test("admin login, hizmet CRUD ve logout akışı", async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Paylaşılan veriyi değiştirdiği için yalnız desktop projesinde çalışır.",
  );
  test.skip(
    !adminCredentialsAvailable,
    "Firebase admin E2E bilgileri tanımlı değil.",
  );

  const uniqueTitle = `E2E Hizmet ${Date.now()}`;
  const updatedTitle = `${uniqueTitle} Güncel`;

  await page.goto("/login");
  await page.getByLabel("E-posta").fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel("Şifre").fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Giriş Yap" }).click();
  await expect(page).toHaveURL(/\/admin\/makaleler$/);
  await page.goto("/admin/hizmetler");

  try {
    await page.getByRole("link", { name: "Yeni Hizmet Ekle" }).click();
    await page.getByLabel("Başlık").fill(uniqueTitle);
    await page
      .getByLabel("Açıklama (Markdown)")
      .fill("Playwright tarafından oluşturulan geçici hizmet.");
    await page.getByRole("button", { name: "Kaydet" }).click();
    await expect(page.getByRole("heading", { name: uniqueTitle })).toBeVisible();

    const createdItem = page
      .getByRole("article")
      .filter({ hasText: uniqueTitle });
    await createdItem.getByRole("link", { name: "Düzenle" }).click();
    await page.getByLabel("Başlık").fill(updatedTitle);
    await page.getByRole("button", { name: "Güncelle" }).click();
    await expect(
      page.getByRole("heading", { name: updatedTitle }),
    ).toBeVisible();

    const updatedItem = page
      .getByRole("article")
      .filter({ hasText: updatedTitle });
    page.once("dialog", (dialog) => dialog.accept());
    await updatedItem.getByRole("button", { name: "Sil" }).click();
    await expect(
      page.getByRole("heading", { name: updatedTitle }),
    ).toHaveCount(0);
  } finally {
    // Güncellenmiş başlık da benzersiz öneki içerir.
    await deleteServicesMatching(page, uniqueTitle);
  }

  await page.getByRole("button", { name: "Çıkış Yap" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

// BH-24: unmatched URLs use the root 404 page, outside the (site) layout.
test("eşleşmeyen adresin 404 sayfasında çerez tercihleri açılır", async ({ page }) => {
  const response = await page.goto("/olmayan-sayfa");
  expect(response?.status()).toBe(404);
  await page.getByRole("button", { name: "Reddet" }).click();
  await page.getByRole("button", { name: "Çerez tercihleri" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

// BH-25
test("çerez penceresindeki politika bağlantısı pencereyi kapatır", async ({ page }) => {
  await page.goto("/iletisim");
  await page.getByRole("button", { name: "Reddet" }).click();
  await page.getByRole("button", { name: "Çerez tercihleri" }).click();
  await page.getByRole("dialog").getByRole("link").click();
  await expect(page).toHaveURL(/\/gizlilik$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

// BH-26: GTM must see the granted consent before its own start event.
test("başka sekmede verilen izin GTM'den önce iletilir", async ({ page, context }) => {
  await context.route(/googletagmanager\.com/, (route) => route.abort());
  await page.goto("/");
  const other = await context.newPage();
  await other.goto("/iletisim");
  await other.getByRole("button", { name: "Kabul Et" }).click();
  const order = () =>
    page.evaluate(() =>
      (window.dataLayer ?? [])
        .map((entry) => {
          const item = entry as { event?: string; 0?: string; 1?: string };
          return item.event ?? `${item[0]}:${item[1]}`;
        })
        .filter((name) => name === "gtm.js" || name === "consent:update"),
    );
  await expect.poll(order).toEqual(["consent:update", "gtm.js"]);
});

// BH-42: sections below the first screen were still transparent on paper, and
// the fixed bars covered the text of every sheet.
test("yazdırılan sayfa tüm içeriği gösterir", async ({ page }) => {
  for (const path of ["/", "/hizmetler/major-ozon-tedavisi", "/iletisim"]) {
    await page.emulateMedia({ media: "screen" });
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Reddet" })).toBeVisible();
    await page.emulateMedia({ media: "print" });
    const hidden = await page.locator("[data-reveal]").evaluateAll(
      (elements) =>
        elements.filter((element) => {
          const style = getComputedStyle(element);
          return style.opacity !== "1" || style.clipPath !== "none";
        }).length,
    );
    expect(hidden, path).toBe(0);
    const covering = await page.locator("body *").evaluateAll(
      (elements) =>
        elements
          .filter((element) => {
            const style = getComputedStyle(element);
            return (
              style.position === "fixed" &&
              style.visibility === "visible" &&
              element.getClientRects().length > 0
            );
          })
          .map((element) => element.className),
    );
    expect(covering, path).toEqual([]);
  }
});

async function openMenuOnMobile(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole("button", { name: "Menü", exact: true }).click();
}

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

test("bulunulan adrese giden bağlantı sayfayı yeniden kaydırır", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const methods = page
    .getByRole("navigation", { name: "Ana menü" })
    .getByRole("link", { name: "Yöntemler", exact: true });
  await openMenuOnMobile(page, isMobile);
  await methods.click();
  await expect(page).toHaveURL(/#yontemler$/);
  await expect.poll(() => scrollY(page)).toBeGreaterThan(300);

  await page.evaluate(() => window.scrollTo(0, 0));
  await openMenuOnMobile(page, isMobile);
  await methods.click();
  await expect.poll(() => scrollY(page)).toBeGreaterThan(300);

  // The repeated click must not leave a scroll target behind for the next page.
  await openMenuOnMobile(page, isMobile);
  await page
    .getByRole("navigation", { name: "Ana menü" })
    .getByRole("link", { name: "Hizmetler", exact: true })
    .click();
  await expect(page).toHaveURL(/\/hizmetler$/);
  await page.waitForTimeout(500);
  expect(await scrollY(page)).toBe(0);
  await page.goto("/#yontemler");

  // The logo leads to the top of the home page, with and without a hash.
  const logo = page.getByRole("banner").getByRole("link", { name: /Muharrem/ });
  await logo.click();
  await expect.poll(() => scrollY(page)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 900));
  await logo.click();
  await expect.poll(() => scrollY(page)).toBe(0);
});

test("menü düğmesi yüksek karşıtlık modunda görünür", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/iletisim");
  const [line, canvas] = await page
    .locator('button[aria-controls="primary-navigation"] span')
    .first()
    .evaluate((span) => [
      getComputedStyle(span).backgroundColor,
      getComputedStyle(document.body).backgroundColor,
    ]);
  expect(line).not.toBe(canvas);
});

test("ekrandan çok uzun bölüm de kaydırınca görünür olur", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/hizmetler/rektal-ozon");
  const section = page.locator("main [data-reveal]").last();
  await expect(section).toHaveCSS("opacity", "0");
  await section.evaluate((element) => {
    (element as HTMLElement).style.minHeight = "9000px";
    window.scrollTo({ top: element.getBoundingClientRect().top + 1500, behavior: "instant" });
  });
  await expect(section).toHaveCSS("opacity", "1");
});

test("alçak ekranda çerez penceresi ve menü taşmaz", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 232 });
  await page.goto("/iletisim");
  await page.getByRole("button", { name: "Reddet" }).click();

  await page.getByRole("button", { name: "Menü", exact: true }).click();
  const navigation = page.getByRole("navigation", { name: "Ana menü" });
  await expect(navigation).toBeVisible();
  const logo = page.getByRole("banner").getByRole("link", { name: /Muharrem/ });
  const [logoBox, navigationBox] = [await logo.boundingBox(), await navigation.boundingBox()];
  expect(navigationBox!.y).toBeGreaterThanOrEqual(logoBox!.y + logoBox!.height);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Çerez tercihleri" }).click();
  const dialog = page.getByRole("dialog");
  await expect.poll(async () => (await dialog.boundingBox())!.y).toBeGreaterThanOrEqual(0);
});

test("sayfa geçişinde üst çubuk ve arama çubuğu içeriğin üstünde kalır", async ({
  page,
  isMobile,
}) => {
  await page.goto("/hizmetler");
  await expect(page.getByRole("button", { name: "Reddet" })).toBeVisible();
  await page.locator('main a[href="/hizmetler/rektal-ozon"]').first().evaluate((link) =>
    (link as HTMLElement).click(),
  );
  const groups = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .map((animation) => (animation.effect as KeyframeEffect).pseudoElement ?? "")
        .join(" "),
    );
  await expect.poll(groups, { intervals: [20] }).toContain("group(site-header)");
  await expect.poll(groups, { intervals: [20] }).toContain("group(consent)");
  // No cross-fade: that would show the clinic name twice.
  expect(await groups()).not.toContain("old(site-header)");
  if (isMobile) await expect.poll(groups, { intervals: [20] }).toContain("group(mobile-bar)");
});

// Links that keyboard focus leaves completely behind the header or the call bar.
async function coveredLinks(page: Page): Promise<string[]> {
  const covered: string[] = [];
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press("Tab");
    if (i === 0) await page.waitForTimeout(300); // the skip link slides in
    const name = await page.evaluate(() => {
      const link = document.activeElement;
      if (!link || link === document.body || link.closest("header, [class*='Consent']")) return "";
      const fixed = getComputedStyle(link.parentElement!).position === "fixed";
      const box = link.getBoundingClientRect();
      const points = [box.top + 2, box.top + box.height / 2, box.bottom - 2];
      const seen = points.some((y) => {
        const top = document.elementFromPoint(box.left + box.width / 2, y);
        return top && (link.contains(top) || top.contains(link));
      });
      return fixed || seen ? "" : link.textContent || link.className;
    });
    if (name) covered.push(name);
  }
  return covered;
}

test("klavye odağı arama çubuğunun altında kaybolmaz (BH-81)", async ({ page, isMobile }) => {
  test.skip(isMobile, "boyut elle verilir");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto("/hizmetler/rektal-ozon");
  await page.getByRole("button", { name: "Reddet" }).click();
  expect(await coveredLinks(page)).toEqual([]);
});

test("büyük yazı tipinde üst çubuk hekim adını kesmez (BH-82)", async ({ page, isMobile }) => {
  test.skip(isMobile, "boyut elle verilir");
  const session = await page.context().newCDPSession(page);
  for (const [font, width] of [[24, 1280], [20, 1040], [20, 360], [24, 390]]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await session.send("Page.setFontSizes", { fontSizes: { standard: font } });
    for (const y of [0, 600]) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(700);
      const box = await page.evaluate(() => {
        const header = document.querySelector("header")!.getBoundingClientRect();
        const logo = document.querySelector("header a")!.getBoundingClientRect();
        return { above: header.top - logo.top, below: logo.bottom - header.bottom };
      });
      expect(Math.max(box.above, box.below), `${font}px, ${width}, ${y}`).toBeLessThanOrEqual(0);
      const call = await page.locator("main a[href^='tel:']").first().boundingBox();
      expect(call!.x + call!.width, `${font}px, ${width}`).toBeLessThanOrEqual(width);
    }
  }
});

test("çok alçak ekranda sayfanın çoğu okunur kalır (BH-83)", async ({ page, isMobile }) => {
  test.skip(isMobile, "boyut elle verilir");
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto("/hizmetler/rektal-ozon");
  await page.getByRole("button", { name: "Reddet" }).click();
  await page.evaluate(() => window.scrollTo({ top: 600, behavior: "instant" }));
  const free = await page.evaluate(() => {
    const bar = [...document.querySelectorAll<HTMLElement>("div")].find(
      (element) => element.style.viewTransitionName === "mobile-bar",
    )!;
    const header = document.querySelector("header")!.getBoundingClientRect();
    return bar.getBoundingClientRect().top - Math.max(0, header.bottom);
  });
  expect(free).toBeGreaterThan(90);
});

test("sayfalar kağıtta koyu yazıyla basılır (BH-84)", async ({ page }) => {
  await page.emulateMedia({ media: "print" });
  for (const path of ["/", "/iletisim", "/hizmetler/rektal-ozon", "/yok"]) {
    await page.goto(path);
    // Polled, because links change their colour with a transition.
    const pale = () =>
      page.locator("main, footer").evaluateAll((areas) =>
        areas
          .flatMap((area) => [...area.querySelectorAll("p:not([aria-hidden]), h1, h2, h3, a, button")])
          .filter((element) => {
            const style = getComputedStyle(element);
            const [r, g, b] = style.color.match(/[\d.]+/g)!.map(Number);
            // Browsers can print backgrounds; dark text needs none either.
            const filled = style.backgroundColor.match(/[\d.]+/g)!.map(Number);
            const dark = (filled[3] ?? 1) > 0.5 && (filled[0] + filled[1] + filled[2]) / 3 < 120;
            return element.getClientRects().length > 0 && ((r + g + b) / 3 > 150 || dark);
          })
          .map((element) => element.textContent),
      );
    await expect.poll(pale, { message: path }).toEqual([]);
  }
});

test("yan tutulan telefonda isim kartı portreyi örtmez (BH-85)", async ({ page, isMobile }) => {
  test.skip(isMobile, "boyut elle verilir");
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("/");
  const image = await page.locator("main img").first().boundingBox();
  const card = await page.locator("[class*='chip']").first().boundingBox();
  expect(card!.y).toBeGreaterThanOrEqual(image!.y + image!.height - 1);
});

test("geri tuşu açık menüyü kapatır (BH-86)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "menü düğmesi yalnız mobilde");
  await page.goto("/#nedir");
  await page.evaluate(() => (location.hash = "yontemler"));
  const button = page.getByRole("button", { name: "Menü", exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await page.goBack();
  await expect(button).toHaveAttribute("aria-expanded", "false");
});

test("sayfa içi bağlantıdan sonra geri tuşu doğru sayfayı açar (BH-87)", async ({ page }) => {
  await page.goto("/iletisim");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter"); // "İçeriğe atla"
  await expect(page).toHaveURL(/#main-content$/);
  await page.locator("header a").first().click();
  await expect(page.locator("h1")).toContainText("Medikal Ozon");
  await page.goBack();
  await expect(page).toHaveURL(/\/iletisim#main-content$/);
  await expect(page.locator("h1")).not.toContainText("Medikal Ozon");
  await page.goBack();
  await expect(page).toHaveURL(/\/iletisim$/);
});

test("alçak ekranda çerez kartı açık menüyü örtmez (BH-88)", async ({ page, isMobile }) => {
  test.skip(isMobile, "boyut elle verilir");
  await page.setViewportSize({ width: 667, height: 290 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Kabul Et" })).toBeVisible();
  const box = (await page.getByRole("button", { name: "Kabul Et" }).boundingBox())!;
  await page.getByRole("button", { name: "Menü", exact: true }).click();
  await page.waitForTimeout(600);
  const inMenu = await page.evaluate(
    ([x, y]) => Boolean(getComputedStyle(document.elementsFromPoint(x, y)[0].closest("#primary-navigation")!)),
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  expect(inMenu).toBe(true);
  const layers = await page.evaluate(() => {
    const card = [...document.querySelectorAll<HTMLElement>("[inert]")].find((element) =>
      element.textContent?.includes("Kabul Et"),
    )!;
    return [card, document.querySelector("header")!].map((element) => Number(getComputedStyle(element).zIndex));
  });
  expect(layers[0]).toBeLessThan(layers[1]);
});

test("adresteki bölüm elle değişince geri tuşu doğru sayfayı açar (BH-96)", async ({ page }) => {
  await page.goto("/iletisim");
  await page.getByRole("button", { name: "Reddet" }).click();
  await page.locator("footer a[href='/gizlilik']").click();
  await expect(page).toHaveURL(/\/gizlilik$/);
  const heading = await page.locator("h1").innerText();
  await page.evaluate(() => (location.hash = "x1"));
  await page.locator("footer a[href='/hizmetler']").first().click();
  await expect(page).toHaveURL(/\/hizmetler$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/gizlilik#x1$/);
  await expect(page.locator("h1")).toHaveText(heading);
});
