"use client";

import Link from "next/link";
import { useRef } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActive, isGroupActive, type NavGroup } from "./nav-config";
import { useMenuKeys } from "./use-menu-keys";

interface NavDropdownProps {
  group: NavGroup;
  pathname: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NavDropdown({ group, pathname, open, onOpenChange }: NavDropdownProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const Icon = group.icon;
  const active = isGroupActive(pathname, group);
  const { onPanelKeyDown, onTriggerKeyDown } = useMenuKeys(
    open,
    () => onOpenChange(false),
    triggerRef,
    panelRef,
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={group.label}
        title={group.label}
        data-nav-item
        data-active={active || undefined}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(e) => onTriggerKeyDown(e, () => onOpenChange(true))}
        className={cn(
          "group relative z-10 flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-[17px] font-medium tracking-[0.01em]",
          "transition-[background-color,color,transform] duration-150 ease-out hover:-translate-y-px active:translate-y-0 active:scale-[0.97]",
          "motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)",
          open
            ? "bg-[rgb(255_255_255/0.20)] text-white ring-1 ring-inset ring-white/30"
            : active
              ? "bg-[rgb(255_255_255/0.15)] text-white ring-1 ring-inset ring-white/25"
              : "text-gray-100 hover:text-white",
        )}
      >
        <Icon className="h-5 w-5 shrink-0 min-[1330px]:hidden" aria-hidden />
        <span className="hidden min-[1330px]:inline">{group.label}</span>
        <ChevronDown
          strokeWidth={2.5}
          className={cn("h-4 w-4 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={group.label}
          onKeyDown={onPanelKeyDown}
          className="animate-menu-in absolute left-0 top-full z-50 mt-2 w-96 origin-top-left rounded-xl border border-white/20 p-2 shadow-2xl"
          style={{ backgroundColor: "var(--brand-surface)" }}
        >
          {group.items.map((item, idx) => {
            const ItemIcon = item.icon;
            const itemActive = isActive(pathname, item);
            const cls = cn(
              "animate-menu-item-in relative flex items-start gap-3 overflow-hidden rounded-lg px-3 py-3 transition-colors duration-150 ease-out",
              "before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:origin-center before:scale-y-0 before:rounded-full before:bg-purple-300 before:transition-transform before:duration-150 before:ease-out hover:before:scale-y-100 focus:before:scale-y-100 motion-reduce:before:transition-none motion-reduce:transition-none",
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--brand-accent-2)",
              itemActive ? "bg-primary text-white" : "text-white hover:bg-[rgb(255_255_255/0.15)] focus:bg-[rgb(255_255_255/0.15)]",
            );
            const itemStyle = { animationDelay: `${Math.min(idx, 8) * 25}ms` };
            const body = (
              <>
                <ItemIcon className="mt-0.5 h-5 w-5 shrink-0 text-purple-300" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[17px] font-semibold">
                    {item.name}
                    {item.external && <ExternalLink className="h-3 w-3 opacity-60" aria-hidden />}
                  </span>
                  {item.description && (
                    <span className={cn("mt-0.5 block text-[15px] leading-snug", itemActive ? "text-white" : "text-gray-300")}>{item.description}</span>
                  )}
                </span>
              </>
            );
            return item.external ? (
              <a
                key={item.href}
                role="menuitem"
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onOpenChange(false)}
                className={cls}
                style={itemStyle}
              >
                {body}
              </a>
            ) : (
              <Link
                key={item.href}
                role="menuitem"
                href={item.href}
                aria-current={itemActive ? "page" : undefined}
                onClick={() => onOpenChange(false)}
                className={cls}
                style={itemStyle}
              >
                {body}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
