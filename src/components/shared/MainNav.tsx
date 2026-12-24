"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { NavDropdown } from "./nav/NavDropdown";
import {
  PRIMARY_ITEMS,
  SECONDARY_ITEMS,
  isActive,
  isItemVisible,
  visibleGroups,
  type NavLinkItem,
} from "./nav/nav-config";

interface MainNavProps {
  userRole?: string;
}

function NavLink({ item, pathname, primary }: { item: NavLinkItem; pathname: string; primary?: boolean }) {
  const Icon = item.icon;
  const active = isActive(pathname, item);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      data-nav-item
      className={cn(
        "group relative z-10 flex h-11 items-center gap-2 rounded-lg text-[17px] tracking-[0.01em]",
        primary ? "px-3" : "px-2.5",
        "transition-[background-color,color,transform] duration-150 ease-out hover:-translate-y-px active:translate-y-0 active:scale-[0.97]",
        "motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)",
        primary ? "font-semibold" : "font-medium",
        active
          ? "bg-primary text-white shadow-sm ring-1 ring-inset ring-white/25"
          : primary
            ? "bg-[rgb(255_255_255/0.10)] text-white ring-1 ring-inset ring-white/15 hover:bg-[rgb(255_255_255/0.20)]"
            : "text-gray-100 hover:text-white",
      )}
    >
      <Icon
        className={cn(
          "h-[18px] w-[18px] shrink-0 transition-transform duration-150 ease-out group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
          primary && !active && "text-purple-300 group-hover:text-white",
        )}
        aria-hidden
      />
      <span>{item.name}</span>
    </Link>
  );
}

/**
 * Desktop/tablet navigation. Atividades and Negócios are always visible (md+);
 * Leads and the grouped dropdowns appear from 1480px (the full row no longer fits at 1280 with 15px type). Below md the MobileNav drawer is used.
 */
export function MainNav({ userRole }: MainNavProps) {
  const pathname = usePathname() ?? "";
  const [openId, setOpenId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  // Shared hover/focus highlight that slides between items (transform + opacity only).
  const [hl, setHl] = useState<{ x: number; w: number } | null>(null);

  const moveHighlight = (target: EventTarget | null) => {
    const el = (target as HTMLElement | null)?.closest?.("[data-nav-item]") as HTMLElement | null;
    const nav = navRef.current;
    if (!el || !nav) return setHl(null);
    const a = el.getBoundingClientRect();
    const b = nav.getBoundingClientRect();
    setHl({ x: a.left - b.left, w: a.width });
  };

  // Close any open menu on route change
  useEffect(() => setOpenId(null), [pathname]);

  // Close on outside click
  useEffect(() => {
    if (!openId) return;
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenId(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openId]);

  const groups = visibleGroups(userRole);

  return (
    <nav
      ref={navRef}
      aria-label="Principal"
      className="relative hidden min-w-0 items-center gap-1.5 md:flex"
      onMouseOver={(e) => moveHighlight(e.target)}
      onMouseLeave={() => setHl(null)}
      onFocus={(e) => moveHighlight(e.target)}
      onBlur={() => setHl(null)}
    >
      <span
        aria-hidden
        data-testid="nav-highlight"
        className="pointer-events-none absolute left-0 top-1/2 -mt-[22px] h-11 rounded-lg bg-[rgb(255_255_255/0.15)] transition-[transform,width,opacity] duration-200 ease-out motion-reduce:transition-none"
        style={{ width: hl?.w ?? 0, transform: `translateX(${hl?.x ?? 0}px)`, opacity: hl ? 1 : 0 }}
      />
      {PRIMARY_ITEMS.filter((i) => isItemVisible(i.href, userRole)).map((item) => (
        <NavLink key={item.href} item={item} pathname={pathname} primary />
      ))}
      <span className="mx-2 hidden h-6 w-px bg-[rgb(255_255_255/0.25)] min-[1330px]:block" aria-hidden />
      <div className="hidden items-center gap-1.5 min-[1330px]:flex">
        {SECONDARY_ITEMS.filter((i) => isItemVisible(i.href, userRole)).map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}
        {groups.map((group) => (
          <NavDropdown
            key={group.id}
            group={group}
            pathname={pathname}
            open={openId === group.id}
            onOpenChange={(o) => setOpenId(o ? group.id : null)}
          />
        ))}
      </div>
    </nav>
  );
}
