"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlobalSearch } from "@/components/shared/GlobalSearch";
import { LogoutButton } from "@/components/shared/LogoutButton";
import {
  PRIMARY_ITEMS,
  SECONDARY_ITEMS,
  ROLE_LABEL,
  initials,
  isActive,
  isItemVisible,
  visibleGroups,
  type NavLinkItem,
} from "./nav-config";

interface MobileNavProps {
  userRole?: string;
  userName?: string | null;
  userEmail?: string | null;
}

/** Hamburger + full-height drawer, shown below xl. */
export function MobileNav({ userRole, userName, userEmail }: MobileNavProps) {
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // Close on navigation
  useEffect(() => setOpen(false), [pathname]);

  // Scroll lock, Esc, focus management while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      // Focus trap: keep Tab / Shift+Tab inside the modal drawer
      if (e.key === "Tab") {
        const nodes = drawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!nodes || nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const current = document.activeElement;
        if (!drawerRef.current?.contains(current)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && current === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && current === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const renderLink = (item: NavLinkItem, strong = false) => {
    const Icon = item.icon;
    const active = isActive(pathname, item);
    const cls = cn(
      "flex min-h-12 items-center gap-3 rounded-xl px-4 text-[18px] transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--brand-accent-2)",
      strong ? "font-semibold" : "font-medium",
      active ? "bg-primary text-white ring-1 ring-inset ring-white/25" : "text-white hover:bg-[rgb(255_255_255/0.15)]"
    );
    const inner = (
      <>
        <Icon className="h-6 w-6 shrink-0" aria-hidden />
        <span>{item.name}</span>
        {item.external && (
          <ExternalLink className="ml-auto h-4 w-4 opacity-80" aria-hidden />
        )}
      </>
    );
    return item.external ? (
      <a
        key={item.href}
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className={cls}
      >
        {inner}
      </a>
    ) : (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cls}
      >
        {inner}
      </Link>
    );
  };

  const top = [...PRIMARY_ITEMS, ...SECONDARY_ITEMS].filter((i) =>
    isItemVisible(i.href, userRole)
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Abrir menu"
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        onClick={() => setOpen(true)}
        className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-100 transition-[background-color,transform] duration-150 ease-out hover:bg-[rgb(255_255_255/0.15)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) min-[1330px]:hidden"
      >
        <Menu className="h-6 w-6" aria-hidden />
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[60] min-[1330px]:hidden">
            <div
              className="animate-backdrop-in absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setOpen(false)}
              aria-hidden
            />
            <div
              ref={drawerRef}
              id="mobile-nav-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Menu de navegação"
              className="animate-drawer-in absolute inset-y-0 right-0 flex w-full max-w-sm flex-col border-l border-white/20 shadow-2xl"
              style={{ backgroundColor: "var(--brand-surface)" }}
            >
              <div className="flex items-center gap-2 p-4">
                <div className="min-w-0 flex-1">
                  <GlobalSearch />
                </div>
                <button
                  ref={closeRef}
                  type="button"
                  aria-label="Fechar menu"
                  onClick={() => {
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-100 hover:bg-[rgb(255_255_255/0.15)] focus-visible:outline-2 focus-visible:outline-(--brand-accent-2)"
                >
                  <X className="h-6 w-6" aria-hidden />
                </button>
              </div>

              <nav
                aria-label="Principal"
                className="flex-1 overflow-y-auto px-4 pb-4"
              >
                <div className="space-y-1">
                  {top.map((i) => renderLink(i, true))}
                </div>
                {visibleGroups(userRole).map((group) => (
                  <section
                    key={group.id}
                    aria-labelledby={`mnav-${group.id}`}
                    className="mt-4 border-t border-white/15 pt-4"
                  >
                    <h2
                      id={`mnav-${group.id}`}
                      className="px-4 pb-2 text-[16px] font-semibold tracking-wide text-gray-300"
                    >
                      {group.label}
                    </h2>
                    <div className="space-y-1">
                      {group.items.map((i) => renderLink(i))}
                    </div>
                  </section>
                ))}
              </nav>

              <div className="flex items-center gap-3 border-t border-white/20 p-4">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                  style={{ backgroundColor: "var(--brand-accent)" }}
                  aria-hidden
                >
                  {initials(userName, userEmail)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-white">
                    {userName || userEmail}
                  </p>
                  <p className="truncate text-sm text-gray-300">
                    {ROLE_LABEL[userRole?.toLowerCase() ?? ""] ?? userRole}
                  </p>
                </div>
                <LogoutButton className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-100 hover:bg-[rgb(255_255_255/0.15)] focus-visible:outline-2 focus-visible:outline-(--brand-accent-2)" />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
