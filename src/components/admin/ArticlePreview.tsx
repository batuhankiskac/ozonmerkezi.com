import Image from "next/image";
import ReactMarkdown from "react-markdown";
import ExternalLink from "@/components/ExternalLink";
import MarkdownLink, { markdownUrlTransform } from "@/components/MarkdownLink";
import { FOOTNOTE_OPTIONS, PREVIEW_PLUGINS } from "@/lib/article-markdown";
import {
  allowedImageSrc,
  citationParts,
  cleanCitation,
  EXTERNAL_LINK,
} from "@/lib/markdown-media";
import type { Article } from "@/types/content";
import styles from "./ArticlePreview.module.css";

// Read-only admin preview of a whole article (no page wrapper, no <main>).
export function ArticlePreview({ article }: { article: Article }) {
  const keywords = article.keywords ?? [];
  const hasSeo = Boolean(
    article.seoTitle || article.metaDescription || keywords.length,
  );

  return (
    <article className={styles.preview}>
      {article.imageUrl && (
        <Image
          src={article.imageUrl}
          alt=""
          unoptimized
          width={800}
          height={450}
          className={styles.image}
          sizes="(max-width: 800px) 100vw, 800px"
        />
      )}
      <h2 className={styles.title}>{article.title}</h2>
      {article.summary && <p className={styles.summary}>{article.summary}</p>}

      <div className={styles.prose}>
        <ReactMarkdown
          remarkPlugins={PREVIEW_PLUGINS}
          // Several articles share a page: a footnote must not lead to another one.
          remarkRehypeOptions={{ ...FOOTNOTE_OPTIONS, clobberPrefix: `${article.id}-` }}
          urlTransform={markdownUrlTransform}
          components={{
            h1: ({ node, ...props }) => {
              void node;
              return <h3 {...props} />;
            },
            a: ({ node, ...props }) => {
              void node;
              // A typed review note is lost if a link replaces this page.
              const opensPage = /^(?:https?:|\/)/i.test(props.href ?? "");
              return (
                <MarkdownLink
                  {...props}
                  target={opensPage ? "_blank" : undefined}
                />
              );
            },
            img: ({ node, src, alt }) => {
              void node;
              const safeSrc =
                typeof src === "string" ? allowedImageSrc(src) : null;
              if (!safeSrc) return null;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={safeSrc} alt={alt ?? ""} loading="lazy" />
              );
            },
          }}
        >
          {article.content}
        </ReactMarkdown>
      </div>

      {article.citations.length > 0 && (
        <section className={styles.citations}>
          <h3>Kaynakça</h3>
          <ol>
            {article.citations.map((citation, index) => (
              <li key={`${citation}-${index}`}>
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

      {hasSeo && (
        <dl className={styles.seo}>
          {article.seoTitle && (
            <>
              <dt>SEO başlığı</dt>
              <dd>{article.seoTitle}</dd>
            </>
          )}
          {article.metaDescription && (
            <>
              <dt>Meta açıklama</dt>
              <dd>{article.metaDescription}</dd>
            </>
          )}
          {keywords.length > 0 && (
            <>
              <dt>Anahtar kelimeler</dt>
              <dd>{keywords.join(", ")}</dd>
            </>
          )}
        </dl>
      )}
    </article>
  );
}

export default ArticlePreview;
