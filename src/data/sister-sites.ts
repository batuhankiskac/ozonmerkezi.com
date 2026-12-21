import { SITE_URL } from "@/lib/site";

// Aynı hekime ait dört site. Her sitenin altbilgisinde diğer üçüne açıklayıcı
// bağlantı verilir; ana site ilgili konuda uzman siteye içerikten de bağlanır.
export interface SisterSite {
  href: string;
  name: string;
  topic: string;
  // Başlıkta geçerse bu siteyi ilgili kaynak olarak öneren anahtar kökler.
  keywords: RegExp;
}

export const SISTER_SITES: SisterSite[] = [
  {
    href: "https://profdrmuharremkiskac.com",
    name: "Prof. Dr. Muharrem Kıskaç",
    topic: "İç hastalıkları ve fonksiyonel tıp",
    keywords: /^$/,
  },
  {
    href: "https://siboklinik.com",
    name: "SIBO Klinik",
    topic: "SIBO nefes testi ve tedavisi",
    keywords: /sibo|ince bağırsak|şişkinlik|geçirgen bağırsak/i,
  },
  {
    href: "https://ozonmerkezi.com",
    name: "Ozon Merkezi",
    topic: "Ozon tedavisi (ozonterapi)",
    keywords: /ozon/i,
  },
  {
    href: "https://doktorhacamat.com",
    name: "Doktor Hacamat",
    topic: "Tıbbi hacamat (kupa tedavisi)",
    keywords: /hacamat|kupa/i,
  },
];

const host = (url: string) => new URL(url).host.replace(/^www\./, "");
const SELF = host(SITE_URL);

// Bu sitenin dışındaki kardeş siteler.
export const OTHER_SITES = SISTER_SITES.filter((site) => host(site.href) !== SELF);

// Başlığa göre konuyla ilgili kardeş site (yoksa null).
export function sisterSiteFor(text: string): SisterSite | null {
  // Turkish lower-casing turns "SIBO" into "sıbo", so the original text is tried too.
  const variants = [text.toLocaleLowerCase("tr"), text];
  return (
    OTHER_SITES.find((site) => variants.some((v) => site.keywords.test(v))) ?? null
  );
}
