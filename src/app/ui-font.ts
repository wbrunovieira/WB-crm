import localFont from "next/font/local";

/**
 * Base UI typeface for the whole app: Inter (variable, OFL 1.1 — see fonts/OFL-NOTICE.md),
 * self-hosted so the build never depends on the network (see book/fonts.ts for why).
 * The latin file covers pt-BR; latin-ext is a fallback family for rarer glyphs.
 * Exposed as --font-ui / --font-ui-ext and consumed by `body` in globals.css.
 * The public /book pages keep their own fonts.
 */
export const uiFont = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-ui",
  display: "swap",
});

export const uiFontExt = localFont({
  src: "./fonts/inter-latin-ext-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-ui-ext",
  display: "swap",
});
