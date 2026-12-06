import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import ArrowIcon from "@/components/ArrowIcon";
import contactData from "@/data/contact.json";
import { telHref, whatsappHref } from "@/lib/contact-links";
import buttonStyles from "@/styles/button.module.css";
import type { HomeHeroSection } from "./types";
import styles from "./HomeHero.module.css";

type HomeHeroProps = {
  section: HomeHeroSection;
  imageAlt: string;
  // site.json brand.doctorName ve brand.doctorTitle; yüzen kartta gösterilir.
  doctorName: string;
  doctorTitle?: string;
};

// Başlıkta vurgulanacak kelimeyi <em> içine alır; bulunamazsa düz metin döner.
function renderTitle(title: string, emphasis?: string) {
  const index = emphasis ? title.indexOf(emphasis) : -1;
  if (!emphasis || index === -1) return title;
  return (
    <>
      {title.slice(0, index)}
      <em>{emphasis}</em>
      {title.slice(index + emphasis.length)}
    </>
  );
}

// data-enter gecikmesi: sıra numarası CSS'te --i olarak okunur.
const enterDelay = (i: number) => ({ "--i": i }) as CSSProperties;

function PhoneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

// Bölünmüş hero: solda metin, sağda çerçeveli portre ve yüzen hekim kartı.
export default function HomeHero({
  section,
  imageAlt,
  doctorName,
  doctorTitle,
}: HomeHeroProps) {
  const { addressLocality, addressRegion } = contactData.addressParts;

  return (
    <section className={styles.hero} id={section.id}>
      <div className={styles.grid}>
        <div className={styles.copy}>
          {section.eyebrow ? (
            <p className={styles.eyebrow} data-enter="fade" style={enterDelay(0)}>
              {section.eyebrow}
            </p>
          ) : null}
          <h1 className={styles.title} data-enter style={enterDelay(1)}>
            {renderTitle(section.title, section.titleEmphasis)}
          </h1>
          <p className={styles.subtitle} data-enter style={enterDelay(2)}>
            {section.subtitle}
          </p>
          <div className={styles.actions} data-enter style={enterDelay(3)}>
            <a href={telHref} className={styles.primary}>
              <PhoneIcon />
              Hemen Ara · {contactData.phone}
            </a>
            {contactData.whatsapp ? (
              <a
                href={whatsappHref()}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.secondary}
              >
                WhatsApp&apos;tan Yazın
                <span className="sr-only"> (yeni sekmede açılır)</span>
              </a>
            ) : null}
            {section.ctas.map((cta) => (
              <Link key={cta.href} href={cta.href} className={styles.textCta}>
                {cta.label}
                <ArrowIcon className={buttonStyles.icon} />
              </Link>
            ))}
          </div>
          <p className={styles.ctaNote} data-enter style={enterDelay(3)}>
            {addressLocality}, {addressRegion} · Randevu ile hasta kabul edilir.
          </p>
        </div>

        <div className={styles.media}>
          {/* Portre LCP öğesidir: preload ile erken istenir; çerçevede giriş
              animasyonu yoktur, LCP animasyonu beklemez. */}
          <div className={styles.frame}>
            <Image
              src="/images/doctor.jpg"
              alt={imageAlt}
              fill
              preload
              sizes="(max-width: 520px) 90vw, 448px"
              className={styles.image}
            />
          </div>
          <div className={styles.chip} data-enter="fade" style={enterDelay(4)}>
            <span className={styles.dot} aria-hidden="true" />
            <span>
              <span className={styles.chipName}>{doctorName}</span>
              {doctorTitle ? (
                <span className={styles.chipRole}>{doctorTitle}</span>
              ) : null}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
