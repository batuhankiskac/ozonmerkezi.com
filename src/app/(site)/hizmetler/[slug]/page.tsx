import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ServiceDetail from "@/components/ServiceDetail";
import { serviceLinkFor } from "@/data/service-links";
import {
  formatReference,
  getService,
  pubmedUrl,
  relatedServices,
  serviceReferences,
  servicePath,
  SERVICES,
  SERVICES_REVIEWED_AT,
} from "@/data/services";
import { articlePath, getArticles } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";
import { serviceSchema } from "@/lib/schema";

type PageProps = { params: Promise<{ slug: string }> };

// İçerik repodaki statik veriden gelir; tüm hizmet sayfaları build anında
// üretilir. Listede olmayan adresler 404 döner.
export const dynamicParams = false;

export function generateStaticParams() {
  return SERVICES.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();

  return pageMetadata({
    title: service.seoTitle,
    description: service.description,
    path: servicePath(service.slug),
  });
}

const MAX_RELATED_ARTICLES = 6;

export default async function ServiceDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();
  const path = servicePath(service.slug);
  const references = serviceReferences(service);

  // Makale → hizmet eşlemesi (data/service-links.ts) bu sayfayı gösteren
  // makaleler "Bu konudaki makaleler" altında listelenir. Firestore okunamazsa
  // statik içerik makale listesi olmadan gösterilir; sayfa ISR ile yenilenir.
  const published = await getArticles().catch((error: unknown) => {
    console.error("Hizmet sayfası için makaleler okunamadı:", error);
    return [];
  });
  const articles = published
    .filter((article) => serviceLinkFor(article).href === path)
    .slice(0, MAX_RELATED_ARTICLES)
    .map((article) => ({ href: articlePath(article), title: article.title }));

  return (
    <ServiceDetail
      service={service}
      references={references}
      schema={serviceSchema({
        path,
        title: service.title,
        description: service.description,
        therapyName: service.therapyName,
        alternateNames: service.alternateNames,
        faq: service.faq,
        citations: references.map(
          (reference) => `${formatReference(reference)} ${pubmedUrl(reference.pmid)}`,
        ),
        lastReviewed: SERVICES_REVIEWED_AT,
      })}
      relatedServices={relatedServices(service).map((item) => ({
        href: servicePath(item.slug),
        title: item.shortTitle,
      }))}
      relatedArticles={articles}
    />
  );
}
