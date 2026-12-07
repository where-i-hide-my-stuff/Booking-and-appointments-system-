"use client";

import { useEffect } from "react";

/**
 * Some browsers restore a page from memory on Back/Forward without asking the server (bfcache).
 * When that happens, reload so the page reflects the current sign-in state.
 */
export function RefreshOnRestore() {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);
  return null;
}
