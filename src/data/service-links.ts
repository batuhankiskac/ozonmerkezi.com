// Article -> the site's own service/topic page (first matching rule wins,
// otherwise the fallback). Patterns use ASCII-folded text (see fold()).
type Topic = { title: string; keywords?: string[] };
export type ServiceLink = { href: string; title: string };

// Sıra önemlidir: özel konular (diyabetik ayak, hastalık sayfaları, ağrı)
// genel konulardan (diyabet, majör) önce gelir. "yara" kökü "yarar" ve "yarat-"
// sözcüklerini, "eklem" kökü "eklemek" fiilini kapsamaz
// (yalnız "ekleme", "eklem" sözcüğünün yönelme hâli sayılır).
const RULES: (ServiceLink & { pattern: RegExp })[] = [
  {
    href: "/hizmetler/diyabetik-ayakta-ozon",
    title: "Diyabetik ayakta ozon uygulaması",
    pattern: /\bdiyabetik (?:aya[kg]|yara(?![rt]))|\bayak yara/,
  },
  {
    href: "/hizmetler/koroner-arter-hastaliginda-ozon",
    title: "Koroner arter hastalığında ozon uygulaması",
    pattern: /\bkoroner|\bkalp(?:te|ten|ler[a-z]*)?\b|\bkalb|\bkardiyovaskuler/,
  },
  {
    href: "/hizmetler/periferik-arter-hastaliginda-ozon",
    title: "Periferik arter hastalığında ozon uygulaması",
    pattern: /\bperiferik arter|\bperiferik damar|\bdamar tikanik|\bkladikasyon|\btopallama/,
  },
  {
    href: "/hizmetler/fibromiyaljide-ozon",
    title: "Fibromiyaljide ozon uygulaması",
    pattern: /\bfibromiyalji|\bfibromyalji/,
  },
  {
    href: "/hizmetler/miyofasiyal-agri-sendromunda-ozon",
    title: "Miyofasiyal ağrı sendromunda ozon",
    pattern: /\bmiyofasiyal|\bmyofasiyal|\btetik nokta/,
  },
  {
    href: "/hizmetler/karpal-tunel-sendromunda-ozon",
    title: "Karpal tünel sendromunda ozon",
    pattern: /\bkarpal tunel/,
  },
  {
    href: "/hizmetler/plantar-fasiitte-ozon",
    title: "Plantar fasiitte ozon",
    pattern: /\bplantar fasi|\btopuk dikeni|\btopuk agri/,
  },
  {
    href: "/hizmetler/omuz-agrisinda-ozon",
    title: "Omuz ağrısında ozon",
    pattern: /\bomuz|\bomz|\bdonuk omuz|\bdonmus omuz|\brotator manset|\badeziv kapsulit/,
  },
  {
    href: "/hizmetler/diyabette-ozon",
    title: "Diyabette ozon uygulaması",
    pattern: /\bdiyabet|\binsulin direnc|\bseker hastal/,
  },
  {
    href: "/hizmetler/rektal-ozon",
    title: "Rektal ozon uygulaması",
    pattern: /\brektal\b|\binsuflasyon/,
  },
  {
    href: "/hizmetler/ozonlu-serum-fizyolojik",
    title: "Serum fizyolojik ile ozon uygulaması",
    pattern: /\bsalin\b|\bserum fizyolojik|\bozonlu serum/,
  },
  {
    href: "/hizmetler/agri-tedavisinde-ozon",
    title: "Ağrı tedavisinde ozon",
    pattern:
      /\bbel\b|\bboyun\b|\bfitik|\bdiz\b|\beklem(?!e[a-z])|\bagri|\bkirecle|\bosteoartrit|\btendinopati|\bepikondilit|\bdirsek|\bspor yaralanma|\bomuz\b/,
  },
  {
    href: "/hizmetler/major-ozon-tedavisi",
    title: "Majör ozon tedavisi",
    pattern: /\bmajor\b(?! depres)|\botohemoterapi|\bperiferik arter|\bkronik yorgunluk|\botoimmun/,
  },
  {
    href: "/hizmetler/lokal-ozon-uygulamalari",
    title: "Lokal ozon uygulamaları",
    pattern:
      /\bozon torba|\bozonlu yag|\btorba|\blokal\b|\btopikal|\bcilt\b|\byara(?![rt])|\btirnak|\bmantar|\bvajinal/,
  },
];
const FALLBACK: ServiceLink = { href: "/hizmetler", title: "Ozon uygulama yöntemleri" };

// ASCII-folded lowercase text so "SIBO", "SİBO" and slugs all match.
function fold(topic: Topic): string {
  return [topic.title, ...(topic.keywords ?? [])]
    .join(" ")
    .replace(/[İIı]/g, "i")
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğöşüâîû]/g, (ch) => "cgosuaiu"["çğöşüâîû".indexOf(ch)])
    .replace(/[^a-z0-9]+/g, " ");
}

export function serviceLinkFor(topic: Topic): ServiceLink {
  // The title names the subject; keywords also list side topics, so they only
  // decide when the title matches nothing.
  const match = (text: string) => RULES.find(({ pattern }) => pattern.test(text));
  const rule = match(fold({ title: topic.title })) ?? match(fold(topic));
  return rule ? { href: rule.href, title: rule.title } : FALLBACK;
}
