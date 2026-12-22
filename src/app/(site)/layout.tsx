import Header from "@/components/Header";
import { ViewTransition } from "react";
import Footer from "@/components/Footer";
import MobileCtaBar from "@/components/MobileCtaBar";
import MotionObserver from "@/components/motion/MotionObserver";
import HashLinkHistory from "@/components/HashLinkHistory";
import SamePageLinkScroll from "@/components/SamePageLinkScroll";
import AnalyticsConsent from "@/components/AnalyticsConsent";
import contactData from "@/data/contact.json";
import { CONSENT_DEFAULT_SCRIPT } from "@/lib/consent";
import { clinicSchema, jsonLd } from "@/lib/schema";
import styles from "./layout.module.css";

// Genel sayfalar ISR ile önceden üretilir ve en fazla 300 sn'de bir yenilenir.
// Admin'de yapılan değişiklikler updateTag ile geçersiz kılınır (bkz.
// src/lib/content.ts). Hostinger CDN `Vary: rsc` başlığını yok saydığı için
// RSC yanıtları next.config.ts içinde önbelleğe alınmaz; HTML yanıtları CDN'de
// s-maxage süresince tutulabilir.
export const revalidate = 300;

export default function SiteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      {/* Consent Mode varsayılanları etkileşimden önce, sunucu HTML'iyle gelir. */}
      <script dangerouslySetInnerHTML={{ __html: CONSENT_DEFAULT_SCRIPT }} />
      {/* Klavye kullanıcıları menüyü geçip doğrudan sayfa içeriğine gidebilir. */}
      <a href="#main-content" className={styles.skipLink}>
        İçeriğe atla
      </a>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(clinicSchema) }}
      />
      <Header />
      {/* Gezinmede sayfa içeriği yumuşak geçişle değişir (globals.css: .page). */}
      <ViewTransition default="page">{children}</ViewTransition>
      <Footer />
      <MobileCtaBar tel={contactData.tel} whatsapp={contactData.whatsapp} />
      <MotionObserver />
      <SamePageLinkScroll />
      <HashLinkHistory />
      <AnalyticsConsent />
    </>
  );
}
