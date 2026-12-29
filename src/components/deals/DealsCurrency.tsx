"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { AVAILABLE_CURRENCIES } from "@/lib/utils";

const KEY = "deals:displayCurrency";
const Ctx = createContext<{ currency: string; setCurrency: (c: string) => void }>({ currency: "BRL", setCurrency: () => {} });

/** Currency used for totals on /deals. Per-viewer convenience, remembered in localStorage. */
export function DealsCurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setState] = useState("BRL");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved && AVAILABLE_CURRENCIES.some((c) => c.code === saved)) setState(saved);
    } catch {
      /* storage unavailable: keep BRL */
    }
  }, []);

  const setCurrency = (c: string) => {
    setState(c);
    try {
      window.localStorage.setItem(KEY, c);
    } catch {
      /* ignore */
    }
  };

  return <Ctx.Provider value={{ currency, setCurrency }}>{children}</Ctx.Provider>;
}

export const useDisplayCurrency = () => useContext(Ctx);
