import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import ContentDetail from "@/components/ContentDetail";
import {
  articleDescription,
  effectiveModifiedAt,
  effectivePublishedAt,
} from "@/lib/article-status";
import {
  articlePath,
  getArticle,
  getArticles,
  resolveArticleParam,
} from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";
import { relatedArticles } from "@/lib/related";
import { SEO_TITLE_OVERRIDES } from "@/data/seo-titles";
import { serviceLinkFor } from "@/data/service-links";
import { articleSchema } from "@/lib/schema";

type PageProps = { params: Promise<{ id: string }> };

// Build'de Firestore'a gidilmez; detay sayfaları ilk istekte üretilip ISR ile
// önbelleğe alınır. Bilinmeyen id'ler notFound() ile 404 döner.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { id: param } = await params;
  const resolved = await resolveArticleParam(param);
  if (!resolved) notFound();
  if (resolved.redirectTo) permanentRedirect(resolved.redirectTo);
  const article = await getArticle(resolved.id);
  if (!article) notFound();

  return pageMetadata({
    title:
      article.seoTitle?.trim() ||
      SEO_TITLE_OVERRIDES[resolved.slug] ||
      article.title,
    description: articleDescription(article),
    path: articlePath(resolved),
    image: article.imageUrl,
    type: "article",
    publishedTime: effectivePublishedAt(article),
    modifiedTime: effectiveModifiedAt(article),
  });
}

// Bu rotayı saran bir loading.tsx/Suspense yoktur; notFound() yanıt akışı
// başlamadan çalışır ve gerçek 404 durum kodu döner.
export default async function ArticleDetailPage({ params }: PageProps) {
  const { id: param } = await params;
  const resolved = await resolveArticleParam(param);
  if (!resolved) notFound();
  // Old /makaleler/<firestore-id> URLs move permanently to the slug URL.
  if (resolved.redirectTo) permanentRedirect(resolved.redirectTo);
  const article = await getArticle(resolved.id);
  if (!article) notFound();
  const path = articlePath(resolved);
  const related = relatedArticles(article, await getArticles()).map((item) => ({
    href: articlePath(item),
    title: item.title,
  }));

  return (
    <ContentDetail
      linkSisters
      backHref="/makaleler"
      backLabel="Makalelere Dön"
      title={article.title}
      imageUrl={article.imageUrl}
      imageAlt={`${article.title} makale kapak görseli`}
      date={effectivePublishedAt(article)}
      schema={articleSchema({
        path,
        title: article.title,
        description: articleDescription(article),
        imageUrl: article.imageUrl,
        createdAt: article.createdAt,
        updatedAt: article.updatedAt,
        modifiedAt: effectiveModifiedAt(article),
        publishedAt: effectivePublishedAt(article),
        citations: article.citations,
      })}
      markdown={article.content}
      citations={article.citations}
      related={related}
      service={serviceLinkFor(article)}
    />
  );
}
