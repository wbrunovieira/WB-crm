"use client";

import { useEffect } from "react";

/**
 * Marks the app header with data-scrolled="true" once the page has scrolled, so CSS can
 * strengthen its border/shadow. Passive listener, no re-render.
 */
export function HeaderScrollState() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-app-header]");
    if (!header) return;
    const update = () => header.setAttribute("data-scrolled", String(window.scrollY > 4));
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return null;
}
