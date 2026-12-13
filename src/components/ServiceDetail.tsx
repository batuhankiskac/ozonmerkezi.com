import type { CSSProperties } from "react";
import Link from "next/link";
import ArrowIcon from "@/components/ArrowIcon";
import {
  formatReference,
  pubmedUrl,
  type PubMedReference,
  type ServicePage,
} from "@/data/services";
import { jsonLd } from "@/lib/schema";
import buttonStyles from "@/styles/button.module.css";
import ContactActions from "./ContactActions";
import ExternalLink from "./ExternalLink";
import styles from "./ContentDetail.module.css";
import local from "./ServiceDetail.module.css";

// data-enter gecikmesi: sıra numarası CSS'te --i olarak okunur.
const enterDelay = (i: number) => ({ "--i": i }) as CSSProperties;

type LinkItem = { href: string; title: string };

interface ServiceDetailProps {
  service: ServicePage;
  references: PubMedReference[];
  // MedicalWebPage + MedicalTherapy + BreadcrumbList + FAQPage JSON-LD.
  schema: object;
  relatedServices: LinkItem[];
  relatedArticles: LinkItem[];
}

// Statik hizmet sayfası. Okuma sütunu, kaynakça, ilgili bağlantılar ve
// iletişim bloğu makale detayıyla aynı görünümü paylaşır.
export default function ServiceDetail({
  service,
  references,
  schema,
  relatedServices,
  relatedArticles,
}: ServiceDetailProps) {
  return (
    <main id="main-content" className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
      />
      <article>
        <div className={`${styles.top} ${local.single}`}>
          <header className={styles.header}>
            <Link
              href="/hizmetler"
              className={styles.backLink}
              data-enter
              style={enterDelay(0)}
            >
              ← Hizmetlere Dön
            </Link>
            <p className={styles.eyebrow} data-enter style={enterDelay(1)}>
              Hizmet
            </p>
            <h1 className={styles.title} data-enter style={enterDelay(2)}>
              {service.title}
            </h1>
            <p className={local.lead} data-enter style={enterDelay(3)}>
              {service.lead}
            </p>
          </header>
        </div>

        <div className={styles.column}>
          <div className={`${styles.content} ${local.body}`}>
            {service.sections.map((section) => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.list && (
                  <ul>
                    {section.list.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <section aria-labelledby="faq">
              <h2 id="faq">Sıkça sorulan sorular</h2>
              {service.faq.map((item) => (
                <div key={item.question} className={local.faqItem}>
                  <h3>{item.question}</h3>
                  <p>{item.answer}</p>
                </div>
              ))}
            </section>
          </div>

          <section
            className={styles.citationsSection}
            aria-labelledby="sources"
            data-reveal
          >
            <h2 id="sources" className={styles.citationsTitle}>
              Kaynakça
            </h2>
            <ol className={styles.citationsList}>
              {references.map((reference) => (
                <li key={reference.pmid} className={styles.citationItem}>
                  <span>{formatReference(reference)} PMID: </span>
                  <ExternalLink href={pubmedUrl(reference.pmid)}>
                    {reference.pmid}
                  </ExternalLink>
                </li>
              ))}
            </ol>
          </section>

          {relatedServices.length > 0 && (
            <nav className={styles.related} aria-labelledby="related-services">
              <h2 id="related-services" className={styles.citationsTitle}>
                İlgili uygulamalar
              </h2>
              <ul className={styles.relatedList}>
                {relatedServices.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.title}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {relatedArticles.length > 0 && (
            <nav className={styles.related} aria-labelledby="related-articles">
              <h2 id="related-articles" className={styles.citationsTitle}>
                Bu konudaki makaleler
              </h2>
              <ul className={styles.relatedList}>
                {relatedArticles.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.title}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <section className={styles.contactBlock} aria-labelledby="contact-block">
            <h2 id="contact-block" className={styles.citationsTitle}>
              Randevu ve bilgi için
            </h2>
            <p>Randevu ile hasta kabul edilir.</p>
            <ContactActions />
          </section>

          <footer className={styles.end}>
            <Link href="/hizmetler" className={buttonStyles.link}>
              Tüm uygulama yöntemleri
              <ArrowIcon className={buttonStyles.icon} />
            </Link>
          </footer>
        </div>
      </article>
    </main>
  );
}
