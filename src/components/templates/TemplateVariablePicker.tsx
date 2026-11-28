"use client";

import { ChevronDown } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useSession } from "next-auth/react";
import {
  fetchTemplateVariables,
  type TemplateChannel,
  type TemplateVariableInfo,
} from "@/lib/template-variables";

interface TemplateVariablePickerProps {
  channel: TemplateChannel;
  onInsert: (placeholder: string) => void;
  label?: string;
}

/** Dropdown with every {{variable}} available for a channel (from GET /templates/variables). */
export function TemplateVariablePicker({ channel, onInsert, label = "Inserir variável" }: TemplateVariablePickerProps) {
  const { data: session } = useSession();
  const token = session?.user?.accessToken ?? "";
  const [open, setOpen] = useState(false);
  const [variables, setVariables] = useState<TemplateVariableInfo[] | null>(null);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || variables || !token) return;
    fetchTemplateVariables(token, channel)
      .then(setVariables)
      .catch(() => setError(true));
  }, [open, variables, token, channel]);

  const groups = new Map<string, TemplateVariableInfo[]>();
  for (const v of variables ?? []) {
    if (!groups.has(v.group)) groups.set(v.group, []);
    groups.get(v.group)!.push(v);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded border border-dashed border-blue-400 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors"
      >
        {label}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 max-h-96 w-80 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          <div className="border-b px-3 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Variáveis disponíveis</p>
          </div>
          {error ? (
            <p className="px-3 py-3 text-xs text-red-600">Não foi possível carregar as variáveis.</p>
          ) : !variables ? (
            <p className="px-3 py-3 text-xs text-gray-400">Carregando…</p>
          ) : (
            Array.from(groups.entries()).map(([group, items]) => (
              <div key={group} className="py-1">
                <p className="px-3 pt-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{group}</p>
                <ul>
                  {items.map((v) => (
                    <li key={v.key}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault(); // keep focus in the editor/input
                          onInsert(v.placeholder);
                          setOpen(false);
                        }}
                        className="flex w-full items-start gap-3 px-3 py-1.5 text-left transition-colors hover:bg-gray-50"
                      >
                        <code className="mt-0.5 shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-blue-700">
                          {v.placeholder}
                        </code>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-gray-800">{v.label}</span>
                          <span className="block text-xs text-gray-500">{v.description} · ex.: {v.example}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
          <div className="border-t px-3 py-2">
            <p className="text-xs text-gray-400">
              Substituídas pelos dados do lead/contato ao escolher o template. Use sempre {"{{chave}}"}, nunca [Colchetes].
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
