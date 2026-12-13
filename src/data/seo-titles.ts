// Başlığı 60 karakteri aşan makaleler için <title> etiketine özel kısa başlık
// (slug -> başlık). Makalenin görünen başlığı ve adresi değişmez; Firestore'daki
// seoTitle alanı doluysa o önceliklidir.
export const SEO_TITLE_OVERRIDES: Record<string, string> = {
  "diyabet-insulin-direnci-ve-diyabetik-ayak-yaralarinda-ozon-tedavisi":
    "Diyabet, İnsülin Direnci ve Ayak Yaralarında Ozon Tedavisi",
  "ozon-tedavisi-ve-anti-aging-sirtuin-genleri-ve-hucresel-yenilenme":
    "Ozon Tedavisi ve Anti-Aging: Sirtuin ve Hücresel Yenilenme",
  "kronik-yorgunluk-ve-otoimmun-hastaliklarda-major-ozon-tedavisinin-gucu":
    "Kronik Yorgunluk ve Otoimmün Hastalıklarda Majör Ozon",
  "ozon-tedavisi-nedir-major-minor-ve-lokal-uygulamalarin-bilimsel-faydalari":
    "Ozon Tedavisi Nedir? Majör, Minör ve Lokal Uygulamalar",
};
