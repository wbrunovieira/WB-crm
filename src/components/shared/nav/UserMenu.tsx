"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { LogoutButton } from "@/components/shared/LogoutButton";
import { initials, ROLE_LABEL } from "./nav-config";
import { useMenuKeys } from "./use-menu-keys";

interface UserMenuProps {
  name?: string | null;
  email?: string | null;
  role?: string;
}

export function UserMenu({ name, email, role }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { onPanelKeyDown, onTriggerKeyDown } = useMenuKeys(open, () => setOpen(false), triggerRef, panelRef);
  const display = name || email || "Usuário";
  const roleLabel = ROLE_LABEL[role?.toLowerCase() ?? ""] ?? role;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menu do usuário: ${display}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => onTriggerKeyDown(e, () => setOpen(true))}
        className="flex h-11 items-center gap-2 rounded-full p-1 pr-2 text-gray-100 transition-[background-color,transform] duration-150 ease-out hover:bg-[rgb(255_255_255/0.15)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) 2xl:pr-3"
      >
        <span
          className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ring-1 ring-white/30 text-white"
          style={{ backgroundColor: "var(--brand-accent)" }}
          aria-hidden
        >
          {initials(name, email)}
        </span>
        <span className="hidden max-w-[140px] truncate text-[16px] font-medium text-white 2xl:block">{display}</span>
        <ChevronDown strokeWidth={2.5} className={cn("h-4 w-4 transition-transform duration-200 ease-out motion-reduce:transition-none", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label="Conta"
          onKeyDown={onPanelKeyDown}
          className="animate-menu-in absolute right-0 top-full z-50 mt-2 w-64 origin-top-right rounded-xl border border-white/20 p-2 shadow-2xl"
          style={{ backgroundColor: "var(--brand-surface)" }}
        >
          <div className="border-b border-white/15 px-3 pb-2.5 pt-2">
            <p className="truncate text-[16px] font-semibold text-white">{display}</p>
            {email && name && <p className="truncate text-[14px] text-gray-300">{email}</p>}
            {roleLabel && <p className="mt-0.5 text-[14px] text-gray-300">{roleLabel}</p>}
          </div>
          <div className="pt-1.5">
            <LogoutButton variant="menu" />
          </div>
        </div>
      )}
    </div>
  );
}
