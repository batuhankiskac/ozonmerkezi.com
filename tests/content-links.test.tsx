import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Article } from "@/types/content";
import ContentDetail from "@/components/ContentDetail";
import ArticlePreview from "@/components/admin/ArticlePreview";
import {
  ALLOWED_IMAGE_HOSTS,
  citationParts,
  cleanCitation,
  sitePath,
} from "@/lib/markdown-media";
import { loadNextConfig } from "./load-next-config";

vi.mock("server-only", () => ({}));

const detail = (markdown: string, citations: string[] = []) =>
  renderToStaticMarkup(
    <ContentDetail
      backHref="/makaleler"
      backLabel="Geri"
      title="T"
      markdown={markdown}
      citations={citations}
    />,
  );
const preview = (content: string) =>
  renderToStaticMarkup(
    <ArticlePreview
      article={{
        id: "a", title: "T", summary: "", content, citations: [],
        imageUrl: null, createdAt: null, updatedAt: null,
      } satisfies Article}
    />,
  );

describe("Markdown images and the content security policy (BH-18)", () => {
  it("every image host the renderer accepts is allowed by img-src", async () => {
    const headers = await (await loadNextConfig()).headers!();
    const csp = headers
      .flatMap((entry) => entry.headers)
      .find((header) => header.key === "Content-Security-Policy")!.value;
    const imgSrc = csp.split("; ").find((rule) => rule.startsWith("img-src"))!.split(" ");
    for (const host of ALLOWED_IMAGE_HOSTS) expect(imgSrc).toContain(`https://${host}`);
  });
});

describe("citation links (BH-19)", () => {
  it.each([
    ["<https://doi.org/10.1/abc>", "https://doi.org/10.1/abc"],
    ["**https://doi.org/10.1/abc**", "https://doi.org/10.1/abc"],
    ["*Kaynak: https://doi.org/10.1/abc*", "https://doi.org/10.1/abc"],
    ["“https://doi.org/10.1/abc”", "https://doi.org/10.1/abc"],
    ["https://doi.org/10.1/abc…", "https://doi.org/10.1/abc"],
  ])("%s links to the bare address", (input, expected) => {
    const links = citationParts(cleanCitation(input)).filter((p) => p.startsWith("http"));
    expect(links).toEqual([expected]);
  });

  it("autolink brackets and emphasis around an address are not shown", () => {
    expect(cleanCitation("Bocci. <https://doi.org/10.1/abc>")).toBe(
      "Bocci. https://doi.org/10.1/abc",
    );
    expect(cleanCitation("**https://doi.org/10.1/abc**")).toBe("https://doi.org/10.1/abc");
  });

  it("DOIs that contain parentheses or angle brackets stay whole", () => {
    const sici = "https://doi.org/10.1002/(SICI)1097-0142(19990101)85:1<1::AID-CNCR1>3.0.CO;2-X";
    expect(citationParts(sici)).toEqual([sici]);
    expect(citationParts("https://doi.org/10.1016/S0140-6736(05)67889-0")).toEqual([
      "https://doi.org/10.1016/S0140-6736(05)67889-0",
    ]);
  });
});

describe("own-domain links (BH-20)", () => {
  it("never become a link to another host", () => {
    for (const href of ["https://ozonmerkezi.com//example.com/a", "https://ozonmerkezi.com/\\example.com"]) {
      const path = sitePath(href)!;
      expect(new URL(path, "https://ozonmerkezi.com").host).toBe("ozonmerkezi.com");
    }
  });
});

describe("admin preview matches the public article (BH-21)", () => {
  it("keeps phone links and treats own-domain links as internal", () => {
    const markdown = "[Ara](tel:+905322193364) [Sayfa](https://ozonmerkezi.com/iletisim)";
    for (const out of [detail(markdown), preview(markdown)]) {
      expect(out).toContain('href="tel:+905322193364"');
      expect(out).toContain('href="/iletisim"');
    }
  });

  it("neither view renders scripts or javascript: links", () => {
    const markdown = '<script>alert(1)</script>\n\n[x](javascript:alert(1)) ![a](https://evil.example/a.png)';
    for (const out of [detail(markdown), preview(markdown)]) {
      expect(out).not.toMatch(/<script|href="javascript|evil\.example/);
    }
  });
});
