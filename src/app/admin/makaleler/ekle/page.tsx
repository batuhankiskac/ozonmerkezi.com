import { AdminForm } from "@/components/admin/AdminForm";
import ArticleFields from "@/components/admin/ArticleFields";
import { requireAdmin } from "@/lib/auth";
import { createArticle } from "../../actions";

export default async function AddArticlePage() {
  await requireAdmin();
  return (
    <AdminForm
      title="Yeni Makale Ekle"
      action={createArticle}
      submitLabel="Kaydet"
    >
      <ArticleFields />
    </AdminForm>
  );
}
