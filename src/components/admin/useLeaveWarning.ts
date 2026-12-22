import { useEffect, type RefObject } from "react";

const QUESTION = "Yazdıklarınız kaydedilmedi. Sayfadan ayrılmak istiyor musunuz?";
const asked = new WeakSet<Event>();

// Asks before a link, a reload or closing the tab throws typed text away. Moving
// back inside the panel cannot be stopped by the page.
export function useLeaveWarning(unsaved: RefObject<boolean>) {
  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (!unsaved.current || asked.has(event)) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.hasAttribute("target") || link.getAttribute("href")!.startsWith("#")) return;
      asked.add(event); // two open notes ask once
      if (window.confirm(QUESTION)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("beforeunload", onUnload);
    // Capture: before the router handles the click.
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);
}
