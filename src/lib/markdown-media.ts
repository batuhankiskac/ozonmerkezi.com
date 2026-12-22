// URL sonundaki noktalama işaretleri bağlantıya dahil edilmez. Dengeli parantez
// grupları (ör. wiki/Foo_(bar)) URL'nin parçası sayılır; dengesiz kapanış
// parantezi ise cümleye aittir: "(bkz. https://x.com/a)".
const URL_PATTERN =
  /(https?:\/\/(?:[^\s()]|\([^\s()]*\))*(?:[^\s.,;:!?)\]}'"(>”’»…]|\([^\s()]*\)))/g;

export const EXTERNAL_LINK = /^https?:\/\//i;

const SITE_HOSTS = new Set(["ozonmerkezi.com", "www.ozonmerkezi.com"]);

// İçerikte sitenin kendi sayfalarına tam adresle verilen bağlantılar göreli
// yola çevrilir; böylece yeni sekmede açılan dış bağlantı gibi davranmazlar.
export function sitePath(href: string): string | null {
  try {
    const url = new URL(href);
    if (!/^https?:$/.test(url.protocol) || !SITE_HOSTS.has(url.hostname)) return null;
    // Collapse leading slashes so that the path stays on this site.
    return `${url.pathname.replace(/^\/+/, "/")}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

// Markdown görselleri yalnız Firebase Storage barındırmasından kabul edilir.
// Not: Silme tarafındaki `parseDownloadUrl` (validation.ts) bilinçli olarak
// yalnız `firebasestorage.googleapis.com` kabul eder. Uygulama görselleri bu
// host'la üretir (uploads.ts) ve silme yalnız bu URL biçimini çözer. Buradaki
// liste ise markdown içine elle yazılmış görselleri yalnız gösterir, silmez;
// bu yüzden `storage.googleapis.com` de kabul edilir. İki liste birleştirilmemeli.
export const ALLOWED_IMAGE_HOSTS = new Set([
  "firebasestorage.googleapis.com",
  "storage.googleapis.com",
]);

export function allowedImageSrc(src: string | undefined): string | null {
  if (!src) return null;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && ALLOWED_IMAGE_HOSTS.has(url.hostname)
      ? src
      : null;
  } catch {
    return null;
  }
}

// Kaynakça satırları liste içinde (<ol>) gösterilir: baştaki "1." numarası ve
// markdown vurguları (**Yazar**, *Başlık*) ham metin olarak görünmesin.
// URL'lere dokunulmaz; boşluklar korunur.
// Leading "1." / "12)" list markers are removed, but not 4-digit years
// ("2023. WHO ..."). Emphasis is only stripped outside URLs so query strings
// such as ?q=_a_ stay intact.
export function cleanCitation(value: string): string {
  const unlisted = value
    .replace(/^\s*(?:\d{1,3}[.)]|\[\d{1,3}\])\s+/, "")
    .replace(/^\s*[-*+]\s+/, "")
    // [PubMed](https://...) links: the address becomes the link. A space keeps
    // what follows directly out of it.
    .replace(
      /\[([^\][]*)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)(?=(\s|$|[.,;:!?)\]]+(?:\s|$))?)/gi,
      (_link, label: string, url: string, end?: string) =>
        `${label && label !== url ? `${label} ` : ""}${url}${end === undefined ? " " : ""}`,
    )
    // <https://...> autolinks and emphasis that ends with an address (*... https://x*).
    .replace(/<(https?:\/\/[^\s<>]+)>/gi, "$1")
    .replace(
      /(?<![\p{L}\p{N}*_\\/=])(\*\*|\*)(?=[^\s*])([^*]*?https?:\/\/[^\s*]+)\1(?![\p{L}\p{N}*])/giu,
      "$2",
    );
  return citationParts(unlisted)
    .map((part) => (EXTERNAL_LINK.test(part) ? part : stripEmphasis(part)))
    .join("")
    .trim();
}

function stripEmphasis(text: string): string {
  return text
    .replace(/(?<![\p{L}\p{N}*_\\/])(\*\*|__)(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}*_])/gu, "$2")
    .replace(/(?<![\p{L}\p{N}*_\\/])([*_])(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}*_])/gu, "$2");
}

export function citationParts(value: string): string[] {
  return value.split(URL_PATTERN).filter(Boolean);
}
