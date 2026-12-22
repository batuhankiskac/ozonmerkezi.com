import {
  FieldValue,
  type CollectionReference,
  type DocumentData,
} from "firebase-admin/firestore";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import type { ContentCollectionConfig } from "./content-collections";
import { getAdminDb } from "./firebase-admin";
import { isPublic } from "./article-status";
import { toArticleSummary } from "./normalize";
import { baseSlug, isValidSlug, slugify, slugsToFreeze } from "./slug";
import { deleteImage, uploadImage, type UploadedImage } from "./uploads";
import {
  assertDocumentId,
  FormError,
  parseDownloadUrl,
  validateImageFile,
} from "./validation";

export type FormState = { error?: string };

function selectedFile(formData: FormData): File | null {
  const value = formData.get("image");
  return value instanceof File && value.size > 0 ? value : null;
}

function database() {
  const db = getAdminDb();
  if (!db) throw new FormError("Firebase Admin veritabanı yapılandırması eksik.");
  return db;
}

function currentImage(data: DocumentData) {
  return {
    imageUrl:
      typeof data.imageUrl === "string"
        ? data.imageUrl
        : typeof data.image === "string"
          ? data.image
          : null,
    imagePath: typeof data.imagePath === "string" ? data.imagePath : null,
  };
}

// A revised article may reuse the cover of the rejected one, so a file goes only
// when no other document in the collection shows it. If that cannot be checked,
// the file stays: an unused file is harmless, a missing cover is not.
async function deleteUnusedImage(
  collectionRef: CollectionReference,
  image: ReturnType<typeof currentImage>,
): Promise<void> {
  const file = (item: ReturnType<typeof currentImage>) =>
    item.imagePath || (item.imageUrl && parseDownloadUrl(item.imageUrl)?.path);
  const target = file(image);
  if (!target) return;
  try {
    const others = await collectionRef
      .select("imageUrl", "image", "imagePath")
      .get();
    if (others.docs.some((doc) => file(currentImage(doc.data())) === target)) return;
  } catch (error) {
    console.error("Görselin kullanımı denetlenemedi; dosya silinmedi:", error);
    return;
  }
  await deleteImage(image.imageUrl, image.imagePath);
}

function errorState(error: unknown): FormState {
  if (error instanceof FormError) return { error: error.message };
  console.error("Admin işlemi başarısız:", error);
  return { error: "İşlem tamamlanamadı. Lütfen tekrar deneyin." };
}

export async function saveContent(
  config: ContentCollectionConfig,
  id: string | null,
  formData: FormData,
): Promise<FormState> {
  try {
    // Tüm alanlar, görsel yüklenmeden önce doğrulanır.
    const fields = config.readFields(formData);
    const image = selectedFile(formData);
    const invalidImage = image && validateImageFile(image);
    if (invalidImage) throw new FormError(invalidImage);

    const docId = id === null ? null : assertDocumentId(id);
    const db = database();
    const collectionRef = db.collection(config.collection);

    const uploaded: UploadedImage | null = image
      ? await uploadImage(image, config.folder)
      : null;
    let replaced: ReturnType<typeof currentImage> | null = null;
    try {
      if (docId) {
        const reference = collectionRef.doc(docId);
        // Okuma ve güncelleme tek işlemde yapılır; eşzamanlı düzenlemelerde
        // gerçekten değiştirilen önceki görsel silinir.
        replaced = await db.runTransaction(async (transaction) => {
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists) throw new FormError(config.notFound);
          const data = snapshot.data()!;
          const previous = currentImage(data);
          // Freeze the URL the article had before this edit (derived from the
          // previous title) the first time a slug-less doc is saved.
          const slugField =
            config.stableSlug && !isValidSlug(data.slug)
              ? {
                  slug: baseSlug({
                    id: docId,
                    title: typeof data.title === "string" ? data.title : "",
                  }),
                }
              : {};
          transaction.update(reference, {
            ...fields,
            ...slugField,
            imageUrl: uploaded?.imageUrl ?? previous.imageUrl,
            imagePath: uploaded?.imagePath ?? previous.imagePath,
            updatedAt: FieldValue.serverTimestamp(),
          });
          return previous;
        });
      } else {
        const slug = config.stableSlug ? slugify(String(fields.title ?? "")) : "";
        await collectionRef.doc().set({
          ...fields,
          ...(slug ? { slug } : {}),
          imageUrl: uploaded?.imageUrl ?? null,
          imagePath: uploaded?.imagePath ?? null,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    } catch (error) {
      if (uploaded) await deleteImage(uploaded.imageUrl, uploaded.imagePath);
      throw error;
    }
    if (uploaded && replaced) {
      await deleteUnusedImage(collectionRef, replaced);
    }
  } catch (error) {
    return errorState(error);
  }

  updateTag(config.cacheTag);
  redirect(config.listPath);
}

// Silme hataları da kaydetme işlemleriyle aynı biçimde (Türkçe mesajlı FormState)
// döner; admin arayüzü bunu gösterebilir.
export async function deleteContent(
  config: ContentCollectionConfig,
  id: string,
): Promise<FormState> {
  try {
    const docId = assertDocumentId(id);
    const db = database();
    const collectionRef = db.collection(config.collection);
    const reference = collectionRef.doc(docId);
    const previous = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists) return null;
      if (config.stableSlug) {
        // Same-title articles share a base slug (x, x-2, ...). Their current
        // addresses are stored before the owner of x disappears.
        const all = await transaction.get(
          collectionRef.select("title", "slug", "status", "publishAt", "createdAt"),
        );
        const now = new Date();
        const published = all.docs
          .map((document) => toArticleSummary(document.id, document.data()))
          .filter((article) => isPublic(article, now));
        for (const [id, slug] of slugsToFreeze(published, docId)) {
          transaction.update(collectionRef.doc(id), { slug });
        }
      }
      transaction.delete(reference);
      return currentImage(snapshot.data()!);
    });
    // Belge silindikten sonra etiket hemen güncellenir; görsel silme hatası
    // belgenin silinmiş olduğu gerçeğini değiştirmez.
    updateTag(config.cacheTag);
    if (previous) await deleteUnusedImage(collectionRef, previous);
    return {};
  } catch (error) {
    return errorState(error);
  }
}
