import "server-only";

import { SERVICES, SERVICES_INDEX, servicePath } from "@/data/services";
import { articlePath, getArticles } from "./content";

const STATIC_PATHS = new Set([
  "/",
  SERVICES_INDEX.path,
  ...SERVICES.map((service) => servicePath(service.slug)),
  "/makaleler",
  "/videolar",
  "/iletisim",
  "/gizlilik",
]);

// Yol, sitede gerçekten var olan bir herkese açık sayfa mı? Makale listesi
// önbellekten gelir; okunamazsa yol bilinmiyor sayılır.
export async function isPublicPath(path: string): Promise<boolean> {
  if (STATIC_PATHS.has(path)) return true;
  if (!path.startsWith("/makaleler/")) return false;
  const articles = await getArticles().catch(() => []);
  return articles.some((article) => articlePath(article) === path);
}
