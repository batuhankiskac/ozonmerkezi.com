import bioData from "@/data/bio.json";
import contactData from "@/data/contact.json";
import siteData from "@/data/site.json";
import { cleanCitation } from "@/lib/markdown-media";
import { istanbulDayKey } from "@/lib/publish-schedule";
import { SITE_URL } from "@/lib/site";

// Sabit @id: makale düğümleri klinik düğümünü tekrar tanımlamadan bu kimliğe
// başvurur.
export const CLINIC_ID = `${SITE_URL}/#clinic`;

// The title has its own field; the name must not repeat it.
const HONORIFIC = "Prof. Dr.";
const PHYSICIAN_NAME = {
  name: bioData.name.replace(`${HONORIFIC} `, ""),
  honorificPrefix: HONORIFIC,
};
const PHYSICIAN_PROFILE = "https://profdrmuharremkiskac.com/hakkinda";

// Muayenehane saatleri: görünen "Pazartesi - Cuma: 09:30 - 19:00, Cumartesi: 10:00 - 16:00" metniyle
// (contact.json workingHours) aynıdır.
export const OPENING_HOURS = [
  {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    opens: "09:30",
    closes: "19:00",
  },
  {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Saturday"],
    opens: "10:00",
    closes: "16:00",
  },
];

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
  openingHours: ["Mo-Fr 09:30-19:00", "Sa 10:00-16:00"],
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
      ...PHYSICIAN_NAME,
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
  // Last change visible to the public; defaults to updatedAt.
  modifiedAt?: string | null;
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
  modifiedAt,
  publishedAt,
  citations = [],
}: ArticleSchemaOptions) {
  const url = `${SITE_URL}${path}`;
  const reviewed = updatedAt ?? createdAt;
  const modified = modifiedAt ?? reviewed;
  const published = publishedAt ?? createdAt;
  const physician = {
    "@type": "Person",
    ...PHYSICIAN_NAME,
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
        ...(description ? { description } : {}),
        inLanguage: "tr-TR",
        reviewedBy: physician,
        ...(reviewed ? { lastReviewed: istanbulDayKey(new Date(reviewed)) } : {}),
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
        ...(description ? { description } : {}),
        mainEntityOfPage: { "@id": `${url}#webpage` },
        author: physician,
        publisher: { "@id": CLINIC_ID },
        inLanguage: "tr-TR",
        ...(imageUrl ? { image: imageUrl } : {}),
        ...(published ? { datePublished: published } : {}),
        ...(modified ? { dateModified: modified } : {}),
        ...(citations.length > 0 ? { citation: citations.map(cleanCitation) } : {}),
      },
    ],
  };
}

type ServiceSchemaOptions = {
  path: string;
  title: string;
  description: string;
  therapyName: string;
  alternateNames?: string[];
  faq: { question: string; answer: string }[];
  citations: string[];
  lastReviewed: string;
};

function breadcrumbList(crumbs: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: `${SITE_URL}${crumb.path}`,
    })),
  };
}

// Hizmet sayfası: MedicalWebPage (konusu MedicalTherapy), BreadcrumbList ve
// görünen SSS ile birebir aynı FAQPage düğümleri. Yayıncı klinik
// düğümü, gözden geçiren hekimdir.
export function serviceSchema({
  path,
  title,
  description,
  therapyName,
  alternateNames = [],
  faq,
  citations,
  lastReviewed,
}: ServiceSchemaOptions) {
  const url = `${SITE_URL}${path}`;
  const therapyId = `${url}#therapy`;
  const breadcrumbId = `${url}#breadcrumb`;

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
        about: { "@id": therapyId },
        mainEntity: { "@id": therapyId },
        breadcrumb: { "@id": breadcrumbId },
        publisher: { "@id": CLINIC_ID },
        reviewedBy: {
          "@type": "Person",
          ...PHYSICIAN_NAME,
          jobTitle: siteData.brand.doctorTitle,
          sameAs: [PHYSICIAN_PROFILE],
        },
        lastReviewed,
        ...(citations.length > 0 ? { citation: citations } : {}),
      },
      {
        "@type": "MedicalTherapy",
        "@id": therapyId,
        name: therapyName,
        ...(alternateNames.length > 0 ? { alternateName: alternateNames } : {}),
        description,
        url,
      },
      { "@id": breadcrumbId, ...breadcrumbList([
        { name: "Ana Sayfa", path: "" },
        { name: "Hizmetler", path: "/hizmetler" },
        { name: title, path },
      ]) },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };
}

// Hizmetler liste sayfası: CollectionPage, gezinme yolu ve hizmet listesi.
export function servicesIndexSchema({
  path,
  title,
  description,
  items,
}: {
  path: string;
  title: string;
  description: string;
  items: { name: string; path: string }[];
}) {
  const url = `${SITE_URL}${path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        inLanguage: "tr-TR",
        publisher: { "@id": CLINIC_ID },
        breadcrumb: breadcrumbList([
          { name: "Ana Sayfa", path: "" },
          { name: "Hizmetler", path },
        ]),
        mainEntity: {
          "@type": "ItemList",
          itemListElement: items.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            url: `${SITE_URL}${item.path}`,
          })),
        },
      },
    ],
  };
}

// JSON-LD betiğine gömülecek metin; içerikten gelen "<" betiği kapatamasın.
export function jsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
