"use client";

import { useEffect } from "react";

// Next.js scrolls after a link click only when the page or the hash changes.
// A menu link to the section already in the address, or the logo on the home
// page, therefore did nothing. This scrolls the way a plain link would.
export default function SamePageLinkScroll() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      // "#..." links are plain anchors; the browser scrolls for them itself.
      if (!link || link.target || link.getAttribute("href")?.startsWith("#")) return;
      const to = new URL(link.href, location.href);
      if (to.origin !== location.origin || to.pathname !== location.pathname) return;
      if (to.search !== location.search || (to.hash && to.hash !== location.hash)) return;

      // Next would keep the hash of a navigation that changes nothing and scroll
      // the following page to it. The link's own onClick still runs.
      if (to.hash === location.hash) event.preventDefault();

      // After the click handlers, which close the mobile menu.
      requestAnimationFrame(() => {
        if (to.hash) document.getElementById(decodeURIComponent(to.hash.slice(1)))?.scrollIntoView();
        else window.scrollTo(0, 0);
      });
    };
    // Capture: the address must be read before the router changes it.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
