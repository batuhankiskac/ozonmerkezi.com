import AnalyticsConsent from "@/components/AnalyticsConsent";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import NotFoundContent from "@/components/NotFoundContent";
import { CONSENT_DEFAULT_SCRIPT } from "@/lib/consent";

// Eşleşmeyen URL'ler (site) düzenine girmez; başlık, alt bilgi, çerez tercihleri
// ve iletişim sayacı burada eklenir.
export default function RootNotFound() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: CONSENT_DEFAULT_SCRIPT }} />
      <Header />
      <NotFoundContent />
      <Footer />
      <AnalyticsConsent />
    </>
  );
}
