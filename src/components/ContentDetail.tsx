import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ArrowIcon from "@/components/ArrowIcon";
import { formatDate } from "@/lib/format";
import {
  allowedImageSrc,
  citationParts,
  cleanCitation,
  EXTERNAL_LINK,
  sitePath,
} from "@/lib/markdown-media";
import { jsonLd } from "@/lib/schema";
import buttonStyles from "@/styles/button.module.css";
import ExternalLink from "./ExternalLink";
import styles from "./ContentDetail.module.css";

// data-enter gecikmesi: sıra numarası CSS'te --i olarak okunur.
const enterDelay = (i: number) => ({ "--i": i }) as CSSProperties;

interface ContentDetailProps {
  backHref: string;
  backLabel: string;
  title: string;
  imageUrl?: string | null;
  imageAlt?: string;
  date?: string | null;
  markdown: string;
  citations?: string[] | null;
  // JSON-LD (MedicalWebPage + Article + BreadcrumbList) for the page.
  schema?: object;
  // Contextual internal links shown under the article (related articles).
  related?: { href: string; title: string }[];
  // Shows an appointment/contact call to action linking to /iletisim.
  contactCta?: boolean;
}

export default function ContentDetail({
  backHref,
  backLabel,
  title,
  imageUrl,
  imageAlt = "",
  date,
  markdown,
  citations,
  schema,
  related = [],
  contactCta = false,
}: ContentDetailProps) {
  const sources = (citations ?? []).filter((item) => item.trim() !== "");

  return (
    <main id="main-content" className={styles.page}>
      {schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
        />
      )}
      <article>
        {/* Başlık solda, kapak sağda (masaüstü); mobilde alt alta. */}
        <div className={styles.top}>
          <header className={styles.header}>
            <Link
              href={backHref}
              className={styles.backLink}
              data-enter
              style={enterDelay(0)}
            >
              ← {backLabel}
            </Link>
            <p className={styles.eyebrow} data-enter style={enterDelay(1)}>
              Makale
            </p>
            <h1 className={styles.title} data-enter style={enterDelay(2)}>
              {title}
            </h1>
            {date && (
              <time
                dateTime={date}
                className={styles.date}
                data-enter
                style={enterDelay(3)}
              >
                {formatDate(date)}
              </time>
            )}
          </header>

          {imageUrl && (
            <div className={styles.hero} data-reveal="mask">
              <Image
                src={imageUrl}
                alt={imageAlt}
                fill
                preload
                sizes="(min-width: 900px) 40vw, 100vw"
                className={styles.heroImage}
              />
            </div>
          )}
        </div>

        <div className={styles.column}>
          <div className={styles.content}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                // Sayfa başlığı zaten h1 olduğundan içerikteki h1'ler h2'ye indirilir.
                h1: ({ node, ...props }) => {
                  void node;
                  return <h2 {...props} />;
                },
                // react-markdown'ın verdiği `node` DOM'a aktarılmaz.
                a: ({ node, href, children, ...props }) => {
                  void node;
                  const internal = href ? sitePath(href) : null;
                  if (internal) {
                    return (
                      <Link href={internal} {...props}>
                        {children}
                      </Link>
                    );
                  }
                  if (href && EXTERNAL_LINK.test(href)) {
                    return (
                      <ExternalLink href={href} {...props}>
                        {children}
                      </ExternalLink>
                    );
                  }
                  return (
                    <a href={href} {...props}>
                      {children}
                    </a>
                  );
                },
                // Görseller tembel yüklenir ve yalnız izinli Storage adreslerinden
                // gösterilir; diğer kaynaklar hiç render edilmez.
                img: ({ node, src, alt }) => {
                  void node;
                  const safeSrc =
                    typeof src === "string" ? allowedImageSrc(src) : null;
                  if (!safeSrc) return null;
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={safeSrc}
                      alt={alt ?? ""}
                      loading="lazy"
                      decoding="async"
                    />
                  );
                },
              }}
            >
              {markdown}
            </ReactMarkdown>
          </div>

          {/* Kaynakça yalnız dolu kayıt varsa gösterilir. */}
          {sources.length > 0 && (
            <section
              className={styles.citationsSection}
              aria-labelledby="sources"
              data-reveal
            >
              <h2 id="sources" className={styles.citationsTitle}>
                Kaynakça
              </h2>
              <ol className={styles.citationsList}>
                {sources.map((citation, index) => (
                  <li
                    key={`${citation}-${index}`}
                    className={styles.citationItem}
                  >
                    {citationParts(cleanCitation(citation)).map((part, partIndex) =>
                      EXTERNAL_LINK.test(part) ? (
                        <ExternalLink key={`${part}-${partIndex}`} href={part}>
                          {part}
                        </ExternalLink>
                      ) : (
                        <span key={`${part}-${partIndex}`}>{part}</span>
                      ),
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {related.length > 0 && (
            <nav className={styles.related} aria-labelledby="related-articles">
              <h2 id="related-articles" className={styles.citationsTitle}>
                İlgili Makaleler
              </h2>
              <ul className={styles.relatedList}>
                {related.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.title}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {contactCta && (
            <p className={styles.contactCta}>
              Bu konudaki sorularınız için{" "}
              <Link href="/iletisim">iletişim sayfasından</Link> randevu
              alabilirsiniz.
            </p>
          )}

          <footer className={styles.end}>
            <Link href={backHref} className={buttonStyles.link}>
              Diğer yazılar
              <ArrowIcon className={buttonStyles.icon} />
            </Link>
          </footer>
        </div>
      </article>
    </main>
  );
}
