import AnalyticsConsent from "@/components/AnalyticsConsent";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import NotFoundContent from "@/components/NotFoundContent";
import { CONSENT_DEFAULT_SCRIPT } from "@/lib/consent";

// Unmatched URLs do not use the (site) layout, so the header, footer, cookie
// preferences and contact counter are added here.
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
