import type { CSSProperties } from "react";
import Link from "next/link";
import ArrowIcon from "@/components/ArrowIcon";
import cardStyles from "@/components/home/HomeBenefits.module.css";
import { SERVICES, SERVICES_INDEX, servicePath } from "@/data/services";
import { pageMetadata } from "@/lib/metadata";
import { jsonLd, servicesIndexSchema } from "@/lib/schema";
import buttonStyles from "@/styles/button.module.css";
import styles from "./page.module.css";

// data-enter gecikmesi: sıra numarası CSS'te --i olarak okunur.
const enterDelay = (i: number) => ({ "--i": i }) as CSSProperties;

export const metadata = pageMetadata({
  title: SERVICES_INDEX.seoTitle,
  description: SERVICES_INDEX.description,
  path: SERVICES_INDEX.path,
});

const schema = servicesIndexSchema({
  path: SERVICES_INDEX.path,
  title: SERVICES_INDEX.title,
  description: SERVICES_INDEX.description,
  items: SERVICES.map((service) => ({
    name: service.title,
    path: servicePath(service.slug),
  })),
});

export default function ServicesPage() {
  return (
    <main id="main-content" className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
      />
      <header className={styles.header}>
        <p className={styles.eyebrow} data-enter style={enterDelay(0)}>
          Hizmetler
        </p>
        <h1 className={styles.title} data-enter style={enterDelay(1)}>
          {SERVICES_INDEX.title}
        </h1>
        <p className={styles.lead} data-enter style={enterDelay(2)}>
          {SERVICES_INDEX.lead}
        </p>
      </header>

      <div className={styles.body}>
        <ul className={cardStyles.grid} aria-label="Hizmet listesi">
          {SERVICES.map((service, index) => (
            <li
              key={service.slug}
              className={cardStyles.item}
              data-reveal
              style={{ "--i": index % 3 } as CSSProperties}
            >
              <Link
                href={servicePath(service.slug)}
                className={`${cardStyles.card} ${cardStyles.cardLinked}`}
              >
                <span className={cardStyles.index}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h2 className={cardStyles.cardTitle}>{service.shortTitle}</h2>
                <p className={cardStyles.cardText}>{service.cardText}</p>
                <span className={cardStyles.cardLink}>
                  Detayları Okuyun
                  <ArrowIcon className={`${buttonStyles.icon} ${cardStyles.arrow}`} />
                  <span className="sr-only"> ({service.shortTitle})</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className={styles.note}>
          Ozon uygulamaları Sağlık Bakanlığı GETAT mevzuatına uygun olarak
          sertifikalı hekim tarafından yapılır ve mevcut tedavinin yerine geçmez.
          Uygulamanın kişiye uygunluğu hekim değerlendirmesiyle belirlenir.
        </p>
      </div>
    </main>
  );
}
