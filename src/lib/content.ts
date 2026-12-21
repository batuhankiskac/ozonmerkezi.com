import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Firestore } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase-admin";
import { effectivePublishedAt, isPublic } from "./article-status";
import { assignSlugs } from "./slug";
import {
  newestFirst,
  toArticle,
  toArticleSummary,
  toService,
  toVideo,
  type RawDocument,
} from "./normalize";
import type {
  Article,
  ArticleSummary,
  Service,
  Video,
} from "@/types/content";

// Route ve veri önbelleği bu süreyle yenilenir. updateTag etiket kaydını süreç
// içi bellekte tutar; birden fazla worker çalışıyorsa diğerleri en geç bu süre
// sonunda güncel veriyi görür.
const REVALIDATE_SECONDS = 300;
const FIRESTORE_TIMEOUT_MS = 8000;

class MissingFirebaseConfigError extends Error {
  constructor() {
    super("Firebase Admin yapılandırması eksik.");
    this.name = "MissingFirebaseConfigError";
  }
}

function isMissingFirebaseConfig(error: unknown): boolean {
  return error instanceof Error && error.name === "MissingFirebaseConfigError";
}

// unstable_cache fırlatılan hataları önbelleğe almaz; böylece yapılandırma
// eksikken (ör. build ortamı) boş içerik önbelleğe yazılmaz.
function requireDb(): Firestore {
  const db = getAdminDb();
  if (!db) throw new MissingFirebaseConfigError();
  return db;
}

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Firestore isteği zaman aşımına uğradı: ${label}`)),
      FIRESTORE_TIMEOUT_MS,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

let warnedMissingConfig = false;

async function orFallback<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (error) {
    const missingConfig = isMissingFirebaseConfig(error);
    // Build sırasında Firestore hatası build'i düşürmesin; sayfa boş listeyle
    // üretilir ve ISR en fazla REVALIDATE_SECONDS sonra yeniden üretir.
    const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
    if (!missingConfig && !isBuildPhase) throw error;
    if (!missingConfig) {
      console.error(
        "Build sırasında içerik okunamadı; boş liste kullanılıyor.",
        error,
      );
      return fallback;
    }
    if (!warnedMissingConfig) {
      console.warn(
        "Firebase yapılandırması eksik; içerik önbelleğe alınmadan boş döndürülüyor.",
      );
      warnedMissingConfig = true;
    }
    return fallback;
  }
}

// normalize null dönerse belge listeye alınmaz (ör. geçersiz YouTube kimliği).
async function readCollection<T>(
  collectionName: string,
  normalize: (id: string, data: RawDocument) => T | null,
  fields?: string[],
): Promise<T[]> {
  const collection = requireDb().collection(collectionName);
  const query = fields ? collection.select(...fields) : collection;
  const snapshot = await withTimeout(query.get(), collectionName);
  return snapshot.docs
    .map((document) => normalize(document.id, document.data()))
    .filter((item): item is T => item !== null);
}

const cachedArticles = unstable_cache(
  async () =>
    newestFirst(
      await readCollection("articles", toArticleSummary, [
        "title",
        "summary",
        "imageUrl",
        "image",
        "createdAt",
        "updatedAt",
        "status",
        "publishAt",
        // Stored public slug and keywords (related-articles scoring).
        "slug",
        "keywords",
      ]),
    ),
  ["articles"],
  { revalidate: REVALIDATE_SECONDS, tags: ["articles"] },
);

const cachedServices = unstable_cache(
  async () => newestFirst(await readCollection("services", toService)),
  ["services"],
  { revalidate: REVALIDATE_SECONDS, tags: ["services"] },
);

const cachedVideos = unstable_cache(
  async () => newestFirst(await readCollection("videos", toVideo)),
  ["videos"],
  { revalidate: REVALIDATE_SECONDS, tags: ["videos"] },
);

const cachedArticleById = (id: string) =>
  unstable_cache(
    async () => {
      const document = await withTimeout(
        requireDb().collection("articles").doc(id).get(),
        `articles/${id}`,
      );
      const data = document.data();
      return data ? toArticle(document.id, data) : null;
    },
    ["article", id],
    { revalidate: REVALIDATE_SECONDS, tags: ["articles"] },
  )();

// React cache(): generateMetadata ve sayfa aynı istekte tek okuma paylaşır.
// The cached list is raw (includes pending/scheduled); visibility is evaluated
// here against the current time so a scheduled article appears after publishAt
// without any cache invalidation.
export const getArticles = cache(async (): Promise<ArticleSummary[]> => {
  const all = await orFallback(cachedArticles, []);
  const now = new Date();
  const visible = all.filter((article) => isPublic(article, now));
  // `slug` is overwritten with the resolved, collision-free public slug so
  // every link builder can use article.slug directly.
  const slugs = assignSlugs(visible);
  // Order by publication time (publishAt, else createdAt), not generation time.
  return visible
    .map((article) => ({ ...article, slug: slugs.get(article.id) ?? article.id }))
    .sort((a, b) =>
      (effectivePublishedAt(b) ?? "").localeCompare(effectivePublishedAt(a) ?? ""),
    );
});

export function articlePath(article: { id: string; slug?: string | null }): string {
  return `/makaleler/${article.slug || article.id}`;
}

// Resolves a URL segment to a public article. `redirectTo` is set when the
// segment is a Firestore id (old URL) so the page can 308 to the slug URL.
export const resolveArticleParam = cache(
  async (
    param: string,
  ): Promise<{ id: string; slug: string; redirectTo: string | null } | null> => {
    const segment = safeDecode(param);
    const articles = await getArticles();
    const bySlug = articles.find((article) => article.slug === segment);
    if (bySlug) return { id: bySlug.id, slug: bySlug.slug!, redirectTo: null };
    const byId = articles.find((article) => article.id === segment);
    if (byId) {
      return { id: byId.id, slug: byId.slug!, redirectTo: articlePath(byId) };
    }
    return null;
  },
);

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export const getServices = cache(
  (): Promise<Service[]> => orFallback(cachedServices, []),
);

export const getVideos = cache(
  (): Promise<Video[]> => orFallback(cachedVideos, []),
);

// False when the videos could not be read. getVideos() also returns an empty list
// then, if the read fails during the build.
export async function videosKnownToBeEmpty(): Promise<boolean> {
  try {
    return (await cachedVideos()).length === 0;
  } catch {
    return false;
  }
}

// Yalnız listede bulunan id'ler sorgulanır; rastgele id'ler önbellek kaydı
// oluşturmaz ve "/" içeren id'ler doc() çağrısına ulaşmaz.
export const getArticle = cache(
  async (id: string): Promise<Article | null> => {
    const articles = await getArticles();
    if (!articles.some((article) => article.id === id)) return null;
    const article = await orFallback(() => cachedArticleById(id), null);
    // Re-check the cached full doc so a stale copy never leaks after
    // unschedule/reject.
    return article && isPublic(article, new Date()) ? article : null;
  },
);

export const getService = cache(
  async (id: string): Promise<Service | null> => {
    const services = await getServices();
    return services.find((service) => service.id === id) ?? null;
  },
);
