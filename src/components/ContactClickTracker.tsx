"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { contactMethod, pushDataLayer } from "@/lib/analytics";
import { sendContactEvent, trackLandingOnce, trackPageView } from "@/lib/contact-beacon";

const DEDUPE_MS = 1500;

// Telefon ve WhatsApp tıklamaları consent'ten bağımsız dataLayer'a yazılır;
// GTM yalnız kabul edildikten sonra yüklendiği için analiz tarafında gate edilir.
// Ayrıca anonim, birleşik sayaç (/api/olcum) consent'ten bağımsız çalışır.
export default function ContactClickTracker() {
  const pathname = usePathname();

  useEffect(() => {
    trackLandingOnce();

    let lastMethod: string | null = null;
    let lastTime = 0;

    const handleClick = (event: MouseEvent) => {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      const method = link ? contactMethod(link.getAttribute("href")) : null;
      if (!method) return;

      const now = Date.now();
      if (method === lastMethod && now - lastTime < DEDUPE_MS) return;
      lastMethod = method;
      lastTime = now;

      pushDataLayer({
        event: "contact_click",
        contact_method: method,
        page_path: window.location.pathname,
        page_hostname: window.location.hostname,
      });
      if (event.isTrusted) sendContactEvent(method);
    };
    document.addEventListener("click", handleClick, { capture: true });
    return () =>
      document.removeEventListener("click", handleClick, { capture: true });
  }, []);

  // Runs for the first page and after every client-side navigation.
  useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);

  return null;
}
