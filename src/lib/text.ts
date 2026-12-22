const SUPERSCRIPT: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷",
  "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻",
};
const LIST_NUMBER = /^\s*\d+[.)]\s+/gm;

// Removes list numbers but keeps ordinals: "2. derece yanıklarda ..." (a small
// letter follows) or one number alone at the very start ("3. Evre hastalıkta").
function stripListNumbers(text: string): string {
  const single = (text.match(LIST_NUMBER)?.length ?? 0) === 1;
  return text.replace(LIST_NUMBER, (number, at: number) =>
    (single && at === 0) || /^\p{Ll}/u.test(text.slice(at + number.length, at + number.length + 2))
      ? number
      : "",
  );
}

export function stripMarkdown(markdown: string): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    // Bağlantı adresindeki dengeli parantezler (wiki/Foo_(bar)) de tüketilir.
    .replace(/!\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    .replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    // Otomatik bağlantılar (<https://...>) adres olarak korunur.
    .replace(/<((?:https?:\/\/|mailto:)[^\s<>]+)>/gi, "$1")
    .replace(/<([^\s<>@]+@[^\s<>]+\.[^\s<>]+)>/g, "$1")
    // 10<sup>9</sup> -> 10⁹ (not 109), O<sub>3</sub> -> O3
    .replace(/<sup>([\d+\-−]+)<\/sup>/gi, (_tag, value: string) =>
      value.replace(/./g, (char) => SUPERSCRIPT[char]),
    )
    .replace(/<\/?su[bp]>/gi, "")
    // Yalnızca gerçek HTML etiketleri silinir; "5 < 7 ve > 3" korunur.
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "");
  return stripListNumbers(text)
    .replace(/^\s*(?:[-*_]\s*){3,}$/gm, " ")
    .replace(/`([^`]*)`/g, "$1")
    // Kelime içindeki _ ve * (snake_case, 2*3*4) vurgu sayılmaz.
    .replace(
      /(?<![\p{L}\p{N}*_\\])(\*\*|__)(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}*_])/gu,
      "$2",
    )
    .replace(
      /(?<![\p{L}\p{N}*_\\])([*_])(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}*_])/gu,
      "$2",
    )
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function excerpt(markdown: string, max = 160): string {
  const plain = stripMarkdown(markdown);
  if (plain.length <= max) return plain;

  const cut = plain.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  const trimmed = (lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut)
    .replace(/[\s.,;:!?\-–—]+$/, "");
  return `${trimmed}…`;
}
