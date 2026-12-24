"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";

interface LogoutButtonProps {
  /** "icon" keeps the original icon-only button; "menu" renders a labelled menu item. */
  variant?: "icon" | "menu";
  className?: string;
}

export function LogoutButton({ variant = "icon", className }: LogoutButtonProps) {
  const logout = () => signOut({ callbackUrl: "/login" });

  if (variant === "menu") {
    return (
      <button
        type="button"
        role="menuitem"
        onClick={logout}
        className={
          className ??
          "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-[15px] font-medium text-white transition-colors hover:bg-[rgb(255_255_255/0.15)] focus:bg-[rgb(255_255_255/0.15)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--brand-accent-2)"
        }
      >
        <LogOut className="h-5 w-5" aria-hidden />
        Sair
      </button>
    );
  }

  return (
    <button
      onClick={logout}
      className={className ?? "p-2 rounded-md text-gray-400 hover:bg-purple-900/50 hover:text-gray-200 transition-colors"}
      title="Sair"
      aria-label="Sair"
    >
      <LogOut className="h-5 w-5" />
    </button>
  );
}
