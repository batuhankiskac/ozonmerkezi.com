import ApprovalNotice from "@/components/admin/ApprovalNotice";
import ArticleTabs from "@/components/admin/ArticleTabs";
import UnscheduleForm from "@/components/admin/UnscheduleForm";
import { requireAdmin } from "@/lib/auth";
import { countPending, listScheduledArticles } from "@/lib/content-admin-read";
import { formatDateTime } from "@/lib/format";
import styles from "./takvim.module.css";

export default async function ScheduleAdminPage() {
  await requireAdmin();
  const [articles, pendingCount] = await Promise.all([
    listScheduledArticles(),
    countPending().catch(() => 0),
  ]);
  const now = new Date();

  return (
    <>
      <ArticleTabs active="schedule" pendingCount={pendingCount} />
      <section className={styles.container}>
        <h1 className={styles.title}>Yayın takvimi</h1>
        <ApprovalNotice>
          {articles.length === 0 ? (
            <p className={styles.empty}>Planlanmış makale yok.</p>
          ) : (
            <ul className={styles.list}>
              {articles.map((article) => {
                const time = article.publishAt
                  ? Date.parse(article.publishAt)
                  : Number.NaN;
                const dateMissing = Number.isNaN(time);
                // Missing/invalid publishAt is hidden from the public, so it is
                // offered for unscheduling like a future one.
                const canUnschedule = dateMissing || time > now.getTime();
                return (
                  <li key={article.id} data-card className={styles.item}>
                    <div className={styles.info}>
                      <p className={styles.date}>
                        {dateMissing
                          ? "Yayın tarihi eksik"
                          : formatDateTime(article.publishAt)}
                      </p>
                      <h2>{article.title}</h2>
                    </div>
                    {canUnschedule ? (
                      <UnscheduleForm id={article.id} />
                    ) : (
                      <span className={styles.published}>Yayında</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </ApprovalNotice>
      </section>
    </>
  );
}
