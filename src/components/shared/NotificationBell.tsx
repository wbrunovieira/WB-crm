"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Bell, BellRing, Mail, MailOpen, MailX, MousePointerClick, MessageCircle, CheckCheck } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  summary: string | null;
  payload: string | null;
  read: boolean;
  createdAt: string;
}

export function NotificationBell() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { data: session, update: updateSession } = useSession();
  const token = session?.user?.accessToken ?? "";

  // Always keep a ref to the latest token so reconnect closures use the fresh value
  const tokenRef = useRef(token);
  useEffect(() => { tokenRef.current = token; }, [token]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Fetch initial notifications
  const fetchNotifications = useCallback(async () => {
    if (!tokenRef.current) return;
    try {
      const data = await apiFetch<{ notifications: NotificationItem[] }>("/notifications?limit=20", tokenRef.current);
      setNotifications(data.notifications);
    } catch {
      // silently ignore
    }
  }, []);

  // SSE connection with auto-reconnect
  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;
    let destroyed = false;

    function connect() {
      if (destroyed) return;
      const currentToken = tokenRef.current;
      if (!currentToken) return;
      const backendUrl =
        process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:3010";
      es = new EventSource(
        `${backendUrl}/notifications/stream?token=${encodeURIComponent(currentToken)}`
      );

      es.onmessage = (event) => {
        try {
          const notification: NotificationItem = JSON.parse(event.data);
          if (!notification.id) return; // keepalive or malformed
          setNotifications((prev) => {
            if (prev.some((n) => n.id === notification.id)) return prev;
            return [{ ...notification, read: false }, ...prev].slice(0, 20);
          });
        } catch {
          // malformed event
        }
      };

      es.onerror = () => {
        es?.close();
        es = null;
        if (destroyed) return;
        // Force session refresh so jwt callback regenerates expired accessToken,
        // then reconnect with the fresh token after 5s.
        updateSession().finally(() => {
          if (!destroyed) retryTimeout = setTimeout(connect, 5_000);
        });
      };
    }

    fetchNotifications();
    connect();

    return () => {
      destroyed = true;
      es?.close();
      if (retryTimeout) clearTimeout(retryTimeout);
    };
  }, [fetchNotifications, updateSession]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  async function markRead(ids: string[]) {
    setNotifications((prev) =>
      prev.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n))
    );
    if (token) {
      await apiFetch("/notifications/read", token, {
        method: "PATCH",
        body: JSON.stringify({ ids }),
      }).catch(() => {});
    }
  }

  async function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (token) {
      await apiFetch("/notifications/read", token, {
        method: "PATCH",
        body: JSON.stringify({ all: true }),
      }).catch(() => {});
    }
  }

  function handleNotificationClick(notification: NotificationItem) {
    if (!notification.read) markRead([notification.id]);
    const link = notification.payload
      ? (() => {
          try {
            return JSON.parse(notification.payload).link as string | undefined;
          } catch {
            return undefined;
          }
        })()
      : undefined;
    if (link) {
      setOpen(false);
      router.push(link);
    }
  }

  function getIcon(type: string) {
    if (type === "EMAIL_RECEIVED") return <Mail className="h-4 w-4 text-blue-400 flex-shrink-0" />;
    if (type === "EMAIL_OPENED") return <MailOpen className="h-4 w-4 text-amber-400 flex-shrink-0" />;
    if (type === "EMAIL_CLICKED") return <MousePointerClick className="h-4 w-4 text-emerald-400 flex-shrink-0" />;
    if (type === "EMAIL_BOUNCED") return <MailX className="h-4 w-4 text-red-400 flex-shrink-0" />;
    if (type === "WHATSAPP_RECEIVED") return <MessageCircle className="h-4 w-4 text-green-400 flex-shrink-0" />;
    if (type === "ACTIVITY_REMINDER") return <BellRing className="h-4 w-4 text-amber-400 flex-shrink-0" />;
    return <Bell className="h-4 w-4 text-purple-400 flex-shrink-0" />;
  }

  function formatTime(iso: string) {
    const date = new Date(iso);
    if (isNaN(date.getTime())) return "";
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return "agora";
    if (diffMin < 60) return `${diffMin}m`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}h`;
    return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-11 w-11 items-center justify-center rounded-lg text-gray-100 hover:text-white hover:bg-[rgb(255_255_255/0.15)] transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
        aria-label="Notificações"
      >
        <Bell className="h-[22px] w-[22px]" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-80 rounded-xl shadow-2xl border z-50 overflow-hidden"
          style={{ backgroundColor: "var(--brand-surface)", borderColor: "var(--brand-border)" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: "var(--brand-border)" }}>
            <span className="text-sm font-semibold text-white">Notificações</span>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="flex items-center gap-1 text-xs text-purple-300 hover:text-white transition-colors"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar todas como lidas
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-sm text-gray-500">
                Nenhuma notificação
              </div>
            ) : (
              notifications.map((n) => {
                const isExpanded = expandedId === n.id;
                return (
                  <div
                    key={n.id}
                    className="w-full flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[rgb(255_255_255/0.05)] border-b last:border-b-0"
                    style={{ borderColor: "#2a0033" }}
                  >
                    <div className="mt-0.5">{getIcon(n.type)}</div>
                    <button
                      onClick={() => handleNotificationClick(n)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p
                        title={n.title}
                        className={`text-sm ${isExpanded ? "whitespace-normal break-words" : "truncate"} ${n.read ? "text-gray-400" : "text-white font-medium"}`}
                      >
                        {n.title}
                      </p>
                      {n.summary && (
                        <p
                          title={n.summary}
                          className={`text-xs text-gray-500 mt-0.5 ${isExpanded ? "whitespace-pre-wrap break-words" : "truncate"}`}
                        >
                          {n.summary}
                        </p>
                      )}
                    </button>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-gray-600">{formatTime(n.createdAt)}</span>
                        {!n.read && (
                          <span className="block h-2 w-2 rounded-full bg-purple-500" />
                        )}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedId(isExpanded ? null : n.id);
                        }}
                        className="text-gray-500 hover:text-gray-300 transition-colors p-0.5"
                        aria-label={isExpanded ? "Recolher" : "Expandir"}
                        title={isExpanded ? "Recolher" : "Expandir"}
                      >
                        <svg
                          className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
