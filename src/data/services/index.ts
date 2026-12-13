import { agriOzon } from "./agri-tedavisinde-ozon";
import { diyabetOzon } from "./diyabette-ozon";
import { diyabetikAyakOzon } from "./diyabetik-ayakta-ozon";
import { fibromiyaljiOzon } from "./fibromiyaljide-ozon";
import { karpalTunelOzon } from "./karpal-tunel-sendromunda-ozon";
import { koronerOzon } from "./koroner-arter-hastaliginda-ozon";
import { lokalOzon } from "./lokal-ozon-uygulamalari";
import { majorOzon } from "./major-ozon-tedavisi";
import { miyofasiyalOzon } from "./miyofasiyal-agri-sendromunda-ozon";
import { omuzOzon } from "./omuz-agrisinda-ozon";
import { ozonluSerum } from "./ozonlu-serum-fizyolojik";
import { periferikArterOzon } from "./periferik-arter-hastaliginda-ozon";
import { plantarFasiitOzon } from "./plantar-fasiitte-ozon";
import { REFERENCES } from "./references";
import { rektalOzon } from "./rektal-ozon";
import type { PubMedReference, ServicePage } from "./types";

export type { PubMedReference, ServiceFaq, ServicePage, ServiceSection } from "./types";
export { formatReference, pubmedUrl, REFERENCES } from "./references";

// Liste sayfası, menü ve site haritasındaki sıra.
export const SERVICES: ServicePage[] = [
  majorOzon,
  ozonluSerum,
  rektalOzon,
  lokalOzon,
  agriOzon,
  omuzOzon,
  karpalTunelOzon,
  plantarFasiitOzon,
  miyofasiyalOzon,
  fibromiyaljiOzon,
  diyabetikAyakOzon,
  diyabetOzon,
  koronerOzon,
  periferikArterOzon,
];

export const SERVICES_INDEX = {
  path: "/hizmetler",
  title: "Ozon Uygulama Yöntemleri ve Hizmetler",
  seoTitle: "Ozon Tedavisi Hizmetleri",
  description:
    "Majör ozon, ozonlu serum, rektal ve lokal uygulamalar ile ağrı, fibromiyalji, diyabet ve damar hastalıklarında tamamlayıcı ozon uygulamaları.",
  lead:
    "Medikal ozon; sistemik ve lokal olmak üzere farklı yöntemlerle uygulanır. Aşağıdaki sayfalarda her yöntemin ne olduğu, nasıl uygulandığı ve literatürdeki çalışmalar özetlenmektedir. Hangi yöntemin uygun olduğu muayene ve tahliller sonrasında hekim tarafından belirlenir.",
};

// Hizmet metinlerinin son gözden geçirilme tarihi (schema lastReviewed).
export const SERVICES_REVIEWED_AT = "2026-12-13";

export function servicePath(slug: string): string {
  return `${SERVICES_INDEX.path}/${slug}`;
}

export function getService(slug: string): ServicePage | undefined {
  return SERVICES.find((service) => service.slug === slug);
}

export function serviceReferences(service: ServicePage): PubMedReference[] {
  return service.references.map((pmid) => {
    const reference = REFERENCES[pmid];
    if (!reference) throw new Error(`Bilinmeyen PMID: ${pmid}`);
    return reference;
  });
}

export function relatedServices(service: ServicePage): ServicePage[] {
  return service.related
    .map((slug) => getService(slug))
    .filter((item): item is ServicePage => item !== undefined);
}

// Görünen metin (H1 dışı): giriş, bölümler ve SSS. Kelime sayımı ve yasaklı
// ifade testleri bu metin üzerinden yapılır.
export function serviceBodyText(service: ServicePage): string {
  return [
    service.lead,
    ...service.sections.flatMap((section) => [
      section.heading,
      ...section.paragraphs,
      ...(section.list ?? []),
    ]),
    ...service.faq.flatMap((item) => [item.question, item.answer]),
  ].join("\n");
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}
