import Link from "next/link";
import type { CSSProperties } from "react";
import ArrowIcon from "@/components/ArrowIcon";
import { formatDate } from "@/lib/format";
import { effectivePublishedAt } from "@/lib/article-status";
import { stripMarkdown } from "@/lib/text";
import buttonStyles from "@/styles/button.module.css";
import type { ArticleSummary } from "@/types/content";
import CardMedia from "./CardMedia";
import styles from "./ArticleCard.module.css";

type ArticleCardProps = {
  article: ArticleSummary;
  // Izgaradaki sıra; açılış gecikmesi için (--i = index % 3).
  index?: number;
};

export default function ArticleCard({ article, index = 0 }: ArticleCardProps) {
  // Show the publication date (publishAt, else createdAt).
  const published = effectivePublishedAt(article);

  return (
    <article
      className={styles.card}
      data-reveal
      style={{ "--i": index % 3 } as CSSProperties}
    >
      <Link
        href={`/makaleler/${article.slug || article.id}`}
        className={styles.anchor}
        aria-label={`${article.title} makalesini oku`}
      >
        {article.imageUrl ? (
          <CardMedia className={styles.media} src={article.imageUrl} />
        ) : null}
        <div
          className={
            article.imageUrl ? styles.content : `${styles.content} ${styles.textOnly}`
          }
        >
          {published && (
            <time className={styles.date} dateTime={published}>
              {formatDate(published)}
            </time>
          )}
          <h2 className={styles.title}>{article.title}</h2>
          <p className={styles.summary}>{stripMarkdown(article.summary)}</p>
          <span className={styles.readMore}>
            Devamını Oku
            <ArrowIcon className={buttonStyles.icon} />
          </span>
        </div>
      </Link>
    </article>
  );
}
