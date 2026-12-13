import type { Metadata } from "next";
import site from "@/data/site.json";

export const SITE_NAME = site.brand.siteName;

// Arama sonuçlarında kesilmemesi için <title> en çok 60 karakter olur.
const MAX_TITLE_LENGTH = 60;

const FALLBACK_IMAGE = { url: "/og.jpg", width: 1200, height: 630 };

type PageMetadataOptions = {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  type?: "website" | "article";
  publishedTime?: string | null;
  modifiedTime?: string | null;
};

// 60 karakteri aşan başlığı son sözcük sınırında keser ve "…" ekler. Uzun
// makale başlıkları için önce data/seo-titles.ts'teki elle yazılmış kısa
// başlık kullanılır; bu yalnız yeni makaleler için güvenlik ağıdır.
export function fitTitle(title: string, max = MAX_TITLE_LENGTH): string {
  if (title.length <= max) return title;
  const cut = title.slice(0, max - 1);
  const head = cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:\-–—(]+$/, "");
  return `${head || cut}…`;
}

// Next.js metadata birleştirmesi yüzeyseldir: openGraph/twitter nesnesi
// tanımlayan sayfa üst düzeydeki alanları tamamen ezer. Bu yüzden her sayfa
// için eksiksiz openGraph ve twitter nesnesi üretilir.
export function pageMetadata({
  title,
  description,
  path,
  image,
  type = "website",
  publishedTime,
  modifiedTime,
}: PageMetadataOptions): Metadata {
  // Site adını zaten içeren başlıklar (ana sayfa) şablonsuz kullanılır. Site adı
  // eklenince 60 karakteri aşan başlıklar da site adı olmadan kullanılır;
  // anahtar kelimeler görünür kalır. Başlığın kendisi de uzunsa fitTitle keser.
  const bare = fitTitle(title);
  const hasSiteName =
    title.includes(SITE_NAME) ||
    `${bare} | ${SITE_NAME}`.length > MAX_TITLE_LENGTH;
  const fullTitle = hasSiteName ? bare : `${bare} | ${SITE_NAME}`;
  const images = image ? [{ url: image }] : [FALLBACK_IMAGE];

  const common = {
    locale: "tr_TR",
    siteName: SITE_NAME,
    title: fullTitle,
    description,
    url: path,
    images,
  };

  return {
    title: hasSiteName ? { absolute: bare } : bare,
    description,
    alternates: { canonical: path },
    openGraph:
      type === "article"
        ? {
            ...common,
            type: "article",
            publishedTime: publishedTime ?? undefined,
            modifiedTime: modifiedTime ?? undefined,
          }
        : { ...common, type: "website" },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: images.map((item) => item.url),
    },
  };
}
