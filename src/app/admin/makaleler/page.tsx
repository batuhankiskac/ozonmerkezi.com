import AdminContentList from "@/components/admin/AdminContentList";
import ArticleTabs from "@/components/admin/ArticleTabs";
import { requireAdmin } from "@/lib/auth";
import { articleBadge } from "@/lib/article-status";
import { countPending, listAllArticles } from "@/lib/content-admin-read";
import { deleteArticle } from "../actions";

export default async function ArticlesAdminPage() {
  await requireAdmin();
  const [articles, pendingCount] = await Promise.all([
    listAllArticles(),
    countPending().catch(() => 0),
  ]);
  const now = new Date();
  return (
    <>
      <ArticleTabs active="all" pendingCount={pendingCount} />
      <AdminContentList
        title="Makaleler"
        addHref="/admin/makaleler/ekle"
        addLabel="Yeni Makale Ekle"
        emptyText="Henüz eklenmiş bir makale yok."
        deleteAction={deleteArticle}
        items={articles.map((article) => ({
          id: article.id,
          title: article.title,
          description: article.summary,
          imageUrl: article.imageUrl,
          editHref: `/admin/makaleler/duzenle/${article.id}`,
          badge: articleBadge(article, now),
        }))}
      />
    </>
  );
}
