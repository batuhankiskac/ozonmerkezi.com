// Google Ads hesabı 428-570-9876 kampanya kimlikleri → kampanya adları.
// Yönetim panelindeki ölçüm tablosunda kimliğin yanında gösterilir.
// Yeni kampanya açılınca buraya eklenmeli; listede olmayan kimlik "adı bilinmiyor" görünür.
export const ADS_CAMPAIGN_NAMES: Record<string, string> = {
  "24339297304": "web site genel trafik #2",
  "24239275158": "website sibo",
  "24238269252": "ozon website",
};

export function campaignLabel(id: string): string {
  const name = ADS_CAMPAIGN_NAMES[id];
  return name
    ? `${id} (${name})`
    : `${id} (adı bilinmiyor: eski, kapatılmış ya da video kampanyası)`;
}
