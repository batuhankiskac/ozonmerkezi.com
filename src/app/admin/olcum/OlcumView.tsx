import Link from "next/link";
import {
  PAGE_GROUPS,
  PERIODS,
  changePercent,
  contactRate,
  fillDays,
  pageGroup,
  type ContactSource,
  type ContactSummary,
  type CountRow,
  type PageGroup,
  type PageRow,
} from "@/lib/contact-stats";
import { campaignLabel } from "@/lib/ads-campaigns";
import listStyles from "@/components/admin/AdminContentList.module.css";
import styles from "./olcum.module.css";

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

const GROUP_LABELS: Record<PageGroup, string> = {
  makale: "Makaleler",
  hizmet: "Hizmetler",
  diger: "Diğer sayfalar",
};

const STATIC_TITLES: Record<string, string> = {
  "/": "Ana sayfa",
  "/hakkinda": "Hakkında",
  "/hizmetler": "Hizmetler (liste)",
  "/makaleler": "Makaleler (liste)",
  "/videolar": "Videolar",
  "/iletisim": "İletişim",
  "/gizlilik": "Gizlilik",
  "/diğer": "Diğer adresler (bulunamayan ya da kaldırılmış sayfalar)",
};

const WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const WEEKDAY_SHORT = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const rate = (row: CountRow) => `%${contactRate(row).toFixed(1)}`;
const number = (n: number) => n.toLocaleString("tr-TR");

function longDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return m >= 1 && m <= 12 ? `${d} ${MONTHS[m - 1]} ${y}` : date;
}

function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return m >= 1 && m <= 12 ? `${d} ${MONTHS[m - 1].slice(0, 3)}` : date;
}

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
    <th scope="col">Ziyaret</th>
    <th scope="col">Telefon tıklaması</th>
    <th scope="col">WhatsApp tıklaması</th>
    <th scope="col">İletişim oranı %</th>
  </>
);

function Change({ current, previous, days }: { current: number; previous: number; days: number }) {
  const change = changePercent(current, previous);
  if (change === null) {
    return <span className={styles.changeNone}>Önceki {days} günle karşılaştırılamıyor</span>;
  }
  const direction = change > 0 ? styles.up : change < 0 ? styles.down : styles.same;
  const arrow = change > 0 ? "▲" : change < 0 ? "▼" : "■";
  return (
    <span className={direction}>
      {arrow} %{Math.abs(change)} {change > 0 ? "arttı" : change < 0 ? "azaldı" : "değişmedi"}
      <span className={styles.changeBase}> (önceki {days} gün: {number(previous)})</span>
    </span>
  );
}

function Card({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: React.ReactNode;
}) {
  return (
    <div className={styles.card}>
      <div className={styles.cardLabel}>{label}</div>
      <div className={styles.cardValue}>{value}</div>
      <div className={styles.cardChange}>{change}</div>
    </div>
  );
}

interface BarItem {
  label: string;
  value: number;
  title: string;
}

// Plain CSS bars; the numbers are also in the tables or printed on the bars.
function BarChart({
  items,
  name,
  showValues = false,
  labelEvery = 0,
  caption,
}: {
  items: BarItem[];
  name: string;
  showValues?: boolean;
  labelEvery?: number;
  caption?: [string, string];
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <figure className={styles.chart}>
      <div className={styles.bars} role="img" aria-label={name}>
        {items.map((item) => (
          <div key={item.label} className={styles.col} title={item.title}>
            {showValues && <span className={styles.barValue}>{item.value}</span>}
            <div className={styles.barTrack}>
              <div
                className={styles.bar}
                style={{ height: `${(item.value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      {labelEvery > 0 && (
        <div className={styles.axis} aria-hidden="true">
          {items.map((item, i) => (
            <span key={item.label} className={styles.axisLabel}>
              {i % labelEvery === 0 ? item.label : ""}
            </span>
          ))}
        </div>
      )}
      {caption && (
        <figcaption className={styles.caption}>
          <span>{caption[0]}</span>
          <span>{caption[1]}</span>
        </figcaption>
      )}
    </figure>
  );
}

function PageName({ row, titles }: { row: PageRow; titles: Record<string, string> }) {
  const title = titles[row.path] ?? STATIC_TITLES[row.path];
  if (row.path === "/diğer") return <span>{title}</span>;
  return (
    <>
      <Link href={row.path} prefetch={false} className={styles.pageLink}>
        {title ?? row.path}
      </Link>
      {title && row.path !== "/" && <span className={styles.pagePath}>{row.path}</span>}
    </>
  );
}

function href(period: number, group: PageGroup | null) {
  const query = new URLSearchParams({ gun: String(period) });
  if (group) query.set("grup", group);
  return `/admin/olcum?${query}`;
}

export default function OlcumView({
  current,
  previous,
  period,
  group,
  titles,
  dates,
}: {
  current: ContactSummary;
  previous: ContactSummary;
  period: number;
  group: PageGroup | null;
  // Article and service titles by address.
  titles: Record<string, string>;
  // Calendar days of the period, in any order.
  dates: string[];
}) {
  const rows = group ? current.pages.filter((p) => pageGroup(p.path) === group) : current.pages;
  const groupStats = Object.fromEntries(
    PAGE_GROUPS.map((g) => {
      const pages = current.pages.filter((p) => pageGroup(p.path) === g);
      return [g, { count: pages.length, views: pages.reduce((n, p) => n + p.views, 0) }];
    }),
  ) as Record<PageGroup, { count: number; views: number }>;
  const daily = fillDays(current.days, dates);
  const ratePrev = contactRate(previous.total);
  const hasPrevious = previous.total.landing > 0;
  const hourItems = current.hours.map((h, i) => {
    const label = String(i).padStart(2, "0");
    return { label, visits: h.landing, contacts: h.phone + h.whatsapp };
  });

  return (
    <section className={`${listStyles.container} ${styles.page}`}>
      <div className={listStyles.header}>
        <h1 className={listStyles.title}>Ölçüm</h1>
      </div>

      <nav className={styles.chips} aria-label="Dönem">
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={href(p, group)}
            prefetch={false}
            className={p === period ? styles.chipActive : styles.chip}
            aria-current={p === period ? "page" : undefined}
          >
            Son {p} gün
          </Link>
        ))}
      </nav>
      <p className={styles.note}>
        Son {period} güne ait bu sayılar, çerez onayından bağımsız olarak her
        ziyaretçi için sayılan anonim toplamlardır; kişisel veri içermez. Değişim
        oranları hemen önceki {period} günle karşılaştırılır.
      </p>

      <div className={styles.cards}>
        <Card
          label="Ziyaret"
          value={number(current.total.landing)}
          change={<Change current={current.total.landing} previous={previous.total.landing} days={period} />}
        />
        <Card
          label="Sayfa görüntüleme"
          value={number(current.views)}
          change={<Change current={current.views} previous={previous.views} days={period} />}
        />
        <Card
          label="Telefon tıklaması"
          value={number(current.total.phone)}
          change={<Change current={current.total.phone} previous={previous.total.phone} days={period} />}
        />
        <Card
          label="WhatsApp tıklaması"
          value={number(current.total.whatsapp)}
          change={<Change current={current.total.whatsapp} previous={previous.total.whatsapp} days={period} />}
        />
        <Card
          label="İletişim oranı"
          value={rate(current.total)}
          change={
            hasPrevious ? (
              <span className={styles.changeBase}>
                Önceki {period} gün: %{ratePrev.toFixed(1)}
              </span>
            ) : (
              <span className={styles.changeNone}>Önceki {period} günle karşılaştırılamıyor</span>
            )
          }
        />
      </div>
      <p className={styles.note}>
        İletişim oranı, telefon ve WhatsApp tıklamalarının ziyaret sayısına
        bölünmesiyle bulunur. Bir ziyaretçi birkaç sayfa gezebilir; ziyaret bir
        kez, görüntüleme her sayfada sayılır.
      </p>

      <h2 className={styles.heading}>Sayfalar</h2>
      {current.detailFrom ? (
        <p className={styles.note}>
          Sayfa, giriş ve saat verisi {longDate(current.detailFrom)} tarihinden
          itibaren toplanıyor. Bu tarihten önceki günlerde bu sütunlar boştur;
          bu, o günlerde ziyaretçi olmadığı anlamına gelmez.
        </p>
      ) : (
        <p className={styles.note}>
          Sayfa, giriş ve saat verisi henüz toplanmadı. Güncellemeden sonraki ilk
          ziyaretlerle dolmaya başlar.
        </p>
      )}
      <nav className={styles.chips} aria-label="Sayfa grubu">
        <Link
          href={href(period, null)}
          prefetch={false}
          className={group === null ? styles.chipActive : styles.chip}
          aria-current={group === null ? "page" : undefined}
        >
          Tümü ({current.pages.length})
        </Link>
        {PAGE_GROUPS.map((g) => (
          <Link
            key={g}
            href={href(period, g)}
            prefetch={false}
            className={group === g ? styles.chipActive : styles.chip}
            aria-current={group === g ? "page" : undefined}
          >
            {GROUP_LABELS[g]} ({groupStats[g].count})
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className={listStyles.empty}>Bu grupta henüz veri yok.</p>
      ) : (
        <div className={styles.scroll} role="region" aria-label="Sayfalara göre sayılar" tabIndex={0}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col" rowSpan={2}>Sayfa</th>
                <th scope="col" rowSpan={2}>Görüntülenme</th>
                <th scope="colgroup" colSpan={3} className={styles.groupHead}>
                  Ziyaret bu sayfada başladı
                </th>
                <th scope="col" rowSpan={2}>Telefon tıklaması</th>
                <th scope="col" rowSpan={2}>WhatsApp tıklaması</th>
                <th scope="col" rowSpan={2}>Buradan girenlerin iletişimi</th>
              </tr>
              <tr className={styles.subRow}>
                <th scope="col">Organik</th>
                <th scope="col">Reklam</th>
                <th scope="col">Diğer</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.path}>
                  <td>
                    <PageName row={p} titles={titles} />
                  </td>
                  <td>{p.views}</td>
                  <td>{p.organic}</td>
                  <td>{p.ads}</td>
                  <td>{p.other}</td>
                  <td>{p.phone}</td>
                  <td>{p.whatsapp}</td>
                  <td>{p.entryPhone + p.entryWhatsapp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <dl className={styles.legend}>
        <div>
          <dt>Görüntülenme</dt>
          <dd>Sayfanın ekranda kaç kez açıldığı. Aynı kişi sayfayı yenilerse yeniden sayılır.</dd>
        </div>
        <div>
          <dt>Ziyaret bu sayfada başladı</dt>
          <dd>
            Ziyaretçinin siteye ilk girdiği sayfa. Hangi makalenin hasta getirdiğini
            gösterir. Organik: arama motorundan, Reklam: Google Ads&apos;ten, Diğer:
            sosyal medya, kardeş site, doğrudan ve diğer kaynaklar.
          </dd>
        </div>
        <div>
          <dt>Telefon / WhatsApp tıklaması</dt>
          <dd>Tıklamanın yapıldığı sayfa.</dd>
        </div>
        <div>
          <dt>Buradan girenlerin iletişimi</dt>
          <dd>
            Ziyareti bu sayfada başlayan kişilerin, siteyi gezerken herhangi bir
            sayfada yaptığı telefon ve WhatsApp tıklamaları toplamı.
          </dd>
        </div>
      </dl>
      <p className={styles.note}>
        {PAGE_GROUPS.map((g) => `${GROUP_LABELS[g]}: ${number(groupStats[g].views)} görüntüleme`).join(" · ")}
      </p>

      <h2 className={styles.heading}>Kaynağa göre toplam</h2>
      <div className={styles.scroll} role="region" aria-label="Kaynağa göre toplam" tabIndex={0}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Kaynak</th>
              {HEAD}
            </tr>
          </thead>
          <tbody>
            {SOURCE_LABELS.map(([key, label, help]) => (
              <tr key={key}>
                <td title={help}>{label}</td>
                <CountCells row={current.sources[key]} />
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
      {current.campaigns.length === 0 ? (
        <p className={listStyles.empty}>Kampanya verisi yok.</p>
      ) : (
        <div className={styles.scroll} role="region" aria-label="Reklam kampanyaları" tabIndex={0}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Kampanya (kimlik ve ad)</th>
                {HEAD}
              </tr>
            </thead>
            <tbody>
              {current.campaigns.map((c) => (
                <tr key={c.id}>
                  <td>{campaignLabel(c.id)}</td>
                  <CountCells row={c} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className={styles.heading}>Günün saatine göre (Türkiye saati)</h2>
      <p className={styles.note}>
        Ziyaretçilerin ve iletişim tıklamalarının günün hangi saatinde olduğu.
        Çubuğun üzerine gelince (ya da basılı tutunca) sayı görünür.
      </p>
      <h3 className={styles.subheading}>Ziyaret</h3>
      <BarChart
        name="Saate göre ziyaret"
        labelEvery={3}
        items={hourItems.map((h) => ({
          label: h.label,
          value: h.visits,
          title: `${h.label}:00 – ${h.visits} ziyaret`,
        }))}
      />
      <h3 className={styles.subheading}>Telefon ve WhatsApp tıklaması</h3>
      <BarChart
        name="Saate göre iletişim tıklaması"
        labelEvery={3}
        items={hourItems.map((h) => ({
          label: h.label,
          value: h.contacts,
          title: `${h.label}:00 – ${h.contacts} tıklama`,
        }))}
      />

      <h2 className={styles.heading}>Haftanın günlerine göre</h2>
      <BarChart
        name="Haftanın gününe göre ziyaret"
        showValues
        labelEvery={1}
        items={current.weekdays.map((w, i) => ({
          label: WEEKDAY_SHORT[i],
          value: w.landing,
          title: `${WEEKDAYS[i]}: ${w.landing} ziyaret, ${w.phone + w.whatsapp} iletişim tıklaması`,
        }))}
      />
      <p className={styles.note}>Çubuklar toplam ziyareti gösterir; seçili dönemdeki aynı haftanın günleri toplanmıştır.</p>

      <h2 className={styles.heading}>Günlük</h2>
      {current.days.length === 0 ? (
        <p className={listStyles.empty}>Henüz veri yok.</p>
      ) : (
        <>
          <h3 className={styles.subheading}>Ziyaret</h3>
          <BarChart
            name="Günlük ziyaret"
            caption={[shortDate(daily[0].date), shortDate(daily[daily.length - 1].date)]}
            items={daily.map((d) => ({
              label: d.date,
              value: d.landing,
              title: `${longDate(d.date)} – ${d.landing} ziyaret`,
            }))}
          />
          <h3 className={styles.subheading}>Telefon ve WhatsApp tıklaması</h3>
          <BarChart
            name="Günlük iletişim tıklaması"
            caption={[shortDate(daily[0].date), shortDate(daily[daily.length - 1].date)]}
            items={daily.map((d) => ({
              label: d.date,
              value: d.phone + d.whatsapp,
              title: `${longDate(d.date)} – ${d.phone + d.whatsapp} tıklama`,
            }))}
          />
          <div className={styles.scroll} role="region" aria-label="Günlük sayılar" tabIndex={0}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Tarih</th>
                  <th scope="col">Görüntüleme</th>
                  {HEAD}
                </tr>
              </thead>
              <tbody>
                {current.days.map((d) => (
                  <tr key={d.date}>
                    <td>{d.date}</td>
                    <td>{d.views}</td>
                    <CountCells row={d} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
