import { useEffect, type RefObject } from "react";

const QUESTION = "Yazdıklarınız kaydedilmedi. Sayfadan ayrılmak istiyor musunuz?";
const asked = new WeakSet<Event>();

// Asks before a link, the logout button, a reload or closing the tab throws typed text away. Moving
// back inside the panel cannot be stopped by the page.
export function useLeaveWarning(unsaved: RefObject<boolean>) {
  useEffect(() => {
    let opensApp = false;
    const onUnload = (event: BeforeUnloadEvent) => {
      if (opensApp) return;
      if (unsaved.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (!unsaved.current || asked.has(event)) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href], [data-leaves-page]") : null;
      if (!link) return;
      if (link instanceof HTMLAnchorElement) {
        if (link.target || link.getAttribute("href")!.startsWith("#")) return;
        if (!/^https?:$/.test(link.protocol)) {
          // tel: and mailto: stay here, but browsers announce them as leaving.
          opensApp = true;
          setTimeout(() => (opensApp = false), 500);
          return;
        }
      }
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
