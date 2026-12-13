import bioData from "@/data/bio.json";
import contactData from "@/data/contact.json";
import siteData from "@/data/site.json";
import { SITE_URL } from "@/lib/site";

// Sabit @id: makale düğümleri klinik düğümünü tekrar tanımlamadan bu kimliğe
// başvurur.
export const CLINIC_ID = `${SITE_URL}/#clinic`;

const PHYSICIAN_PROFILE = "https://profdrmuharremkiskac.com/hakkinda";

// Muayenehane saatleri: görünen "Pazartesi - Cumartesi: 09:00 - 18:00" metniyle
// (contact.json workingHours) aynıdır.
export const OPENING_HOURS = {
  "@type": "OpeningHoursSpecification",
  dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  opens: "09:00",
  closes: "18:00",
};

// Klinik kaydı: işletme adı, adres, telefon ve sosyal hesaplar site.json /
// contact.json dosyalarından gelir. Hekim, klinikte çalışan kişi olarak eklenir;
// sunulan hizmet medikal ozon tedavisidir.
export const clinicSchema = {
  "@context": "https://schema.org",
  "@type": ["MedicalClinic", "MedicalBusiness"],
  "@id": CLINIC_ID,
  name: siteData.brand.siteName,
  description: siteData.brand.shortDescription,
  url: SITE_URL,
  image: `${SITE_URL}/og.jpg`,
  telephone: contactData.tel,
  address: {
    "@type": "PostalAddress",
    ...contactData.addressParts,
  },
  openingHours: "Mo-Sa 09:00-18:00",
  openingHoursSpecification: OPENING_HOURS,
  hasMap: contactData.mapsLink,
  areaServed: { "@type": "City", name: contactData.addressParts.addressRegion },
  availableService: {
    "@type": "MedicalTherapy",
    name: "Medikal ozon tedavisi",
  },
  employee: [
    {
      // employee kişi bekler; Physician schema.org'da kurum türüdür.
      "@type": "Person",
      name: bioData.name,
      jobTitle: "İç Hastalıkları Uzmanı",
      url: SITE_URL,
      sameAs: ["https://profdrmuharremkiskac.com"],
    },
  ],
  sameAs: [contactData.social.instagram, contactData.social.youtube],
};

type ArticleSchemaOptions = {
  path: string;
  title: string;
  description: string;
  imageUrl: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  publishedAt?: string | null;
  citations?: string[];
};

// Makale sayfası için tıbbi web sayfası, Article ve gezinme yolu düğümleri.
// Yazar ve gözden geçiren hekimdir; yayıncı site genelindeki klinik düğümüdür.
export function articleSchema({
  path,
  title,
  description,
  imageUrl,
  createdAt,
  updatedAt,
  publishedAt,
  citations = [],
}: ArticleSchemaOptions) {
  const url = `${SITE_URL}${path}`;
  const modified = updatedAt ?? createdAt;
  const published = publishedAt ?? createdAt;
  const physician = {
    "@type": "Person",
    name: bioData.name,
    honorificPrefix: "Prof. Dr.",
    jobTitle: siteData.brand.doctorTitle,
    sameAs: [PHYSICIAN_PROFILE],
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "MedicalWebPage",
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        inLanguage: "tr-TR",
        reviewedBy: physician,
        ...(modified ? { lastReviewed: modified.slice(0, 10) } : {}),
        ...(imageUrl ? { primaryImageOfPage: imageUrl } : {}),
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            { name: "Ana Sayfa", path: "" },
            { name: "Makaleler", path: "/makaleler" },
            { name: title, path },
          ].map((crumb, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: crumb.name,
            item: `${SITE_URL}${crumb.path}`,
          })),
        },
      },
      {
        "@type": "Article",
        headline: title,
        description,
        mainEntityOfPage: { "@id": `${url}#webpage` },
        author: physician,
        publisher: { "@id": CLINIC_ID },
        inLanguage: "tr-TR",
        ...(imageUrl ? { image: imageUrl } : {}),
        ...(published ? { datePublished: published } : {}),
        ...(modified ? { dateModified: modified } : {}),
        ...(citations.length > 0 ? { citation: citations } : {}),
      },
    ],
  };
}

// JSON-LD betiğine gömülecek metin; içerikten gelen "<" betiği kapatamasın.
export function jsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
