import type { Metadata } from "next";
import { type CSSProperties, Suspense } from "react";
import ExternalLink from "@/components/ExternalLink";
import LoadingState from "@/components/LoadingState";
import PublicContentList from "@/components/PublicContentList";
import VideoCard from "@/components/VideoCard";
import { getVideos } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";
import contactData from "@/data/contact.json";
import styles from "./page.module.css";

// Video yokken sayfa noindex olur (sitemap.ts de haritaya eklemez); ilk video
// eklendiğinde kendiliğinden dizine döner.
export async function generateMetadata(): Promise<Metadata> {
  const videos = await getVideos().catch(() => null);
  return {
    ...pageMetadata({
      title: "Videolar",
      description:
        "Medikal ozon tedavisi ve uygulama yöntemleri üzerine Prof. Dr. Muharrem Kıskaç'ın videoları.",
      path: "/videolar",
    }),
    // Okuma hatasında (null) mevcut davranış korunur: index.
    ...(videos && videos.length === 0
      ? { robots: { index: false, follow: true } }
      : {}),
  };
}

// data-enter gecikmesi: sıra numarası CSS'te --i olarak okunur.
const enterDelay = (i: number) => ({ "--i": i }) as CSSProperties;

export default function VideosPage() {
  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow} data-enter style={enterDelay(0)}>
          Rehber
        </p>
        <h1 className={styles.title} data-enter style={enterDelay(1)}>
          Videolar
        </h1>
      </header>
      <div className={styles.body}>
        <Suspense fallback={<LoadingState />}>
          <PublicContentList
            load={getVideos}
            emptyText={
              <>
                Videolarımız çok yakında burada olacak. O zamana kadar{" "}
                <ExternalLink href={contactData.social.youtube}>
                  YouTube kanalımıza
                </ExternalLink>{" "}
                göz atabilirsiniz.
              </>
            }
            renderItem={(video, index) => (
              <VideoCard video={video} index={index} />
            )}
          />
        </Suspense>
      </div>
    </main>
  );
}
