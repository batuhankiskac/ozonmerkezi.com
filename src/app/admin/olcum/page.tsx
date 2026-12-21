import { readContactSummary } from "@/lib/contact-stats-server";
import {
  contactRate,
  type ContactSource,
  type ContactSummary,
  type CountRow,
} from "@/lib/contact-stats";
import { campaignLabel } from "@/lib/ads-campaigns";
import listStyles from "@/components/admin/AdminContentList.module.css";
import { requireAdmin } from "@/lib/auth";
import styles from "./olcum.module.css";

export const dynamic = "force-dynamic";

const SOURCE_LABELS: Array<[ContactSource, string, string]> = [
  [
    "ads",
    "Reklam",
    "Google'da arama yaptı, üstte \"Sponsorlu\" yazan reklamımıza tıklayıp geldi. Bu ziyaretlerin parasını ödüyoruz.",
  ],
  [
    "organic",
    "Organik arama",
    "Google, Bing veya Yandex'te arama yaptı, reklam olmayan normal sonuçlarda siteyi bulup tıkladı. Ücretsiz; makaleler ve SEO bu sayıyı büyütür.",
  ],
  [
    "social",
    "Sosyal medya",
    "Instagram, YouTube, Facebook, LinkedIn gibi bir sosyal ağdaki bağlantıya tıklayıp geldi.",
  ],
  [
    "sister",
    "Kardeş siteler",
    "Hekimin diğer sitelerinden (profdrmuharremkiskac.com, siboklinik.com, doktorhacamat.com, ozonmerkezi.com) bir bağlantıya tıklayıp geldi.",
  ],
  [
    "direct",
    "Doğrudan",
    "Nereden geldiği bilinmiyor: adresi kendisi yazdı, yer iminden açtı ya da WhatsApp/SMS mesajındaki, Google Haritalar uygulamasındaki veya bir QR koddaki bağlantıyla geldi.",
  ],
  [
    "other",
    "Diğer",
    "Yukarıdakilerin dışında başka bir web sitesindeki bağlantıdan geldi (ör. bir rehber veya haber sitesi).",
  ],
];

const rate = (row: CountRow) => `%${contactRate(row).toFixed(1)}`;

function CountCells({ row }: { row: CountRow }) {
  return (
    <>
      <td>{row.landing}</td>
      <td>{row.phone}</td>
      <td>{row.whatsapp}</td>
      <td>{rate(row)}</td>
    </>
  );
}

const HEAD = (
  <>
    <th>Ziyaret</th>
    <th>Telefon tıklaması</th>
    <th>WhatsApp tıklaması</th>
    <th>İletişim oranı %</th>
  </>
);

export default async function MeasurementPage() {
  await requireAdmin();
  let summary: ContactSummary | null = null;
  try {
    summary = await readContactSummary(30);
  } catch {
    summary = null;
  }

  return (
    <section className={listStyles.container}>
      <div className={listStyles.header}>
        <h1 className={listStyles.title}>Ölçüm</h1>
      </div>
      <p className={styles.note}>
        Son 30 güne ait bu sayılar, çerez onayından bağımsız olarak her ziyaretçi
        için sayılan anonim toplamlardır; kişisel veri içermez.
      </p>

      {!summary ? (
        <p className={listStyles.empty}>Ölçüm verileri okunamadı.</p>
      ) : (
        <>
          <h2 className={styles.heading}>Kaynağa göre toplam</h2>
          <div className={styles.scroll} role="region" aria-label="Kaynağa göre toplam" tabIndex={0}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Kaynak</th>
                  {HEAD}
                </tr>
              </thead>
              <tbody>
                {SOURCE_LABELS.map(([key, label, help]) => (
                  <tr key={key}>
                    <td title={help}>{label}</td>
                    <CountCells row={summary.sources[key]} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className={styles.legend}>
            {SOURCE_LABELS.map(([key, label, help]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{help}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.note}>
            Kaynak, ziyaretçinin siteye ilk girdiği sayfada belirlenir ve o ziyaret
            boyunca aynı kalır. &quot;Sosyal medya&quot; ve &quot;Kardeş siteler&quot;
            10 Aralık 2026&apos;da ayrıldı; o tarihten önceki bu ziyaretler
            &quot;Diğer&quot; içinde sayıldı.
          </p>

          <h2 className={styles.heading}>Reklam kampanyaları</h2>
          {summary.campaigns.length === 0 ? (
            <p className={listStyles.empty}>Kampanya verisi yok.</p>
          ) : (
            <div className={styles.scroll} role="region" aria-label="Reklam kampanyaları" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Kampanya (kimlik ve ad)</th>
                    {HEAD}
                  </tr>
                </thead>
                <tbody>
                  {summary.campaigns.map((c) => (
                    <tr key={c.id}>
                      <td>{campaignLabel(c.id)}</td>
                      <CountCells row={c} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className={styles.heading}>En çok iletişim kurulan sayfalar</h2>
          {summary.pages.length === 0 ? (
            <p className={listStyles.empty}>Henüz iletişim tıklaması yok.</p>
          ) : (
            <div className={styles.scroll} role="region" aria-label="En çok iletişim kurulan sayfalar" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Sayfa</th>
                    <th>Telefon tıklaması</th>
                    <th>WhatsApp tıklaması</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.pages.map((p) => (
                    <tr key={p.path}>
                      <td>{p.path}</td>
                      <td>{p.phone}</td>
                      <td>{p.whatsapp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 className={styles.heading}>Günlük</h2>
          {summary.days.length === 0 ? (
            <p className={listStyles.empty}>Henüz veri yok.</p>
          ) : (
            <div className={styles.scroll} role="region" aria-label="Günlük" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    {HEAD}
                  </tr>
                </thead>
                <tbody>
                  {summary.days.map((d) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <CountCells row={d} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
