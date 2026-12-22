"use client";

import { useEffect } from "react";

// Plain "#..." links scroll and move the focus themselves, but their history
// entry lacks the state that Next.js needs: coming back to it from another page
// left that other page on the screen. The entry gets the state of its page.
export default function HashLinkHistory() {
  useEffect(() => {
    let pageState: unknown = null;
    const onClick = () => {
      pageState = history.state ?? pageState;
    };
    const onHashChange = () => {
      if (history.state === null && pageState) history.replaceState(pageState, "", location.href);
    };
    // Capture: the state must be read before the link is followed.
    document.addEventListener("click", onClick, true);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  return null;
}
