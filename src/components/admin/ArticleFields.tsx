import type { Article } from "@/types/content";
import { AdminFormField, AdminImageField, hintId } from "./AdminForm";
import styles from "./AdminForm.module.css";

// No maxLength on the fields: browsers cut a longer pasted text without a word.
// The server refuses it with a message and the text stays in the form.
export default function ArticleFields({ article }: { article?: Article }) {
  return (
    <>
      <AdminFormField label="Başlık" htmlFor="title">
        <input
          type="text"
          id="title"
          name="title"
          defaultValue={article?.title}
          required
          className={styles.input}
        />
      </AdminFormField>
      <AdminFormField
        label="Özet"
        htmlFor="summary"
        hint={
          article?.metaDescription
            ? "Listelemede kullanılır."
            : "Listeleme ve arama sonuçlarında kullanılır."
        }
      >
        <textarea
          id="summary"
          name="summary"
          rows={3}
          defaultValue={article?.summary}
          required
          aria-describedby={hintId("summary")}
          className={styles.textarea}
        />
      </AdminFormField>
      {/* Generated articles carry their own search texts. They must be editable
          here, or a corrected claim would stay in search results. */}
      {article?.seoTitle && (
        <AdminFormField
          label="SEO başlığı"
          htmlFor="seoTitle"
          hint="Google sonucunda ve sekmede görünür. Boş bırakırsanız makale başlığı kullanılır."
        >
          <input
            type="text"
            id="seoTitle"
            name="seoTitle"
            defaultValue={article.seoTitle}
            aria-describedby={hintId("seoTitle")}
            className={styles.input}
          />
        </AdminFormField>
      )}
      {article?.metaDescription && (
        <AdminFormField
          label="Meta açıklama"
          htmlFor="metaDescription"
          hint="Google sonucunda başlığın altında görünür. Boş bırakırsanız özet kullanılır."
        >
          <textarea
            id="metaDescription"
            name="metaDescription"
            rows={2}
            defaultValue={article.metaDescription}
            aria-describedby={hintId("metaDescription")}
            className={styles.textarea}
          />
        </AdminFormField>
      )}
      <AdminImageField
        label="Kapak görseli"
        isEdit={Boolean(article)}
        currentImageUrl={article?.imageUrl}
        currentImageAlt={article ? `${article.title} mevcut kapak görseli` : ""}
      />
      <AdminFormField label="İçerik (Markdown)" htmlFor="content">
        <textarea
          id="content"
          name="content"
          rows={20}
          defaultValue={article?.content}
          required
          className={styles.textarea}
        />
      </AdminFormField>
      <AdminFormField
        label="Kaynakça"
        htmlFor="citations"
        hint="Her satıra bir kaynak yazın."
      >
        <textarea
          id="citations"
          name="citations"
          rows={6}
          defaultValue={article?.citations.join("\n")}
          aria-describedby={hintId("citations")}
          className={styles.textarea}
        />
      </AdminFormField>
    </>
  );
}
