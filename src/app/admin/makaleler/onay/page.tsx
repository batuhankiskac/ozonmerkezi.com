import Link from "next/link";
import ApprovalActions from "@/components/admin/ApprovalActions";
import ArticlePreview from "@/components/admin/ArticlePreview";
import ApprovalNotice from "@/components/admin/ApprovalNotice";
import ArticleTabs from "@/components/admin/ArticleTabs";
import { requireAdmin } from "@/lib/auth";
import { countPending, listPendingArticles } from "@/lib/content-admin-read";
import styles from "./onay.module.css";

export default async function PendingArticlesPage() {
  await requireAdmin();
  const [articles, pendingCount] = await Promise.all([
    listPendingArticles(),
    countPending().catch(() => null),
  ]);

  return (
    <>
      <ArticleTabs active="pending" pendingCount={pendingCount ?? articles.length} />
      <section className={styles.container}>
        <h1 className={styles.title}>Onay bekleyenler</h1>
        <ApprovalNotice>
          {articles.length === 0 ? (
            <p className={styles.empty}>Onay bekleyen makale yok.</p>
          ) : (
            <div className={styles.list}>
              {articles.map((article) => (
                <article key={article.id} data-card className={styles.card}>
                  <ArticlePreview article={article} />
                  <div className={styles.footer}>
                    <ApprovalActions id={article.id} />
                    <Link
                      href={`/admin/makaleler/duzenle/${article.id}`}
                      className={styles.edit}
                    >
                      Düzenle
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </ApprovalNotice>
      </section>
    </>
  );
}
