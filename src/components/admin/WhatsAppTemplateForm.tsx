"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useSession } from "next-auth/react";
import { apiFetch } from "@/lib/api-client";
import { renderTemplates } from "@/lib/template-variables";
import { TemplateVariablePicker } from "@/components/templates/TemplateVariablePicker";

interface WhatsAppTemplateFormProps {
  template?: {
    id: string;
    name: string;
    text: string;
    category: string | null;
    active: boolean;
  };
  onSuccess?: () => void;
}

export function WhatsAppTemplateForm({ template, onSuccess }: WhatsAppTemplateFormProps) {
  const { data: session } = useSession();
  const token = session?.user?.accessToken ?? "";
  const [name, setName] = useState(template?.name ?? "");
  const [text, setText] = useState(template?.text ?? "");
  const [category, setCategory] = useState(template?.category ?? "");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<{ text: string; unknown: string[] } | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // Live preview with sample data (debounced) — shows how {{variables}} will be filled.
  useEffect(() => {
    if (!token || !text.includes("{{")) { setPreview(null); return; }
    const timer = setTimeout(() => {
      renderTemplates(token, [text], { sample: true, channel: "whatsapp" })
        .then(([r]) => setPreview({ text: r.text, unknown: r.unknown }))
        .catch(() => setPreview(null));
    }, 400);
    return () => clearTimeout(timer);
  }, [text, token]);

  function insertVariable(placeholder: string) {
    const ta = textRef.current;
    const start = ta?.selectionStart ?? text.length;
    const end = ta?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + placeholder + text.slice(end));
    setTimeout(() => {
      ta?.focus();
      if (ta) ta.selectionStart = ta.selectionEnd = start + placeholder.length;
    }, 0);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (template) {
        await apiFetch(`/whatsapp/templates/${template.id}`, token, { method: "PATCH", body: JSON.stringify({ name, text, category }) });
        toast.success("Template atualizado");
      } else {
        await apiFetch("/whatsapp/templates", token, { method: "POST", body: JSON.stringify({ name, text, category }) });
        toast.success("Template criado");
        setName("");
        setText("");
        setCategory("");
      }
      onSuccess?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar template");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700">
          Nome <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="ex: Boas-vindas, Follow-up 3 dias"
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-[#25D366] focus:outline-none focus:ring-2 focus:ring-[#25D366]/20"
          required
          disabled={loading}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">
          Categoria
        </label>
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="ex: vendas, suporte, cobrança"
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-[#25D366] focus:outline-none focus:ring-2 focus:ring-[#25D366]/20"
          disabled={loading}
        />
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="block text-sm font-medium text-gray-700">
            Mensagem <span className="text-red-500">*</span>
          </label>
          <TemplateVariablePicker channel="whatsapp" onInsert={insertVariable} />
        </div>
        <textarea
          ref={textRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ex.: {{cumprimento}}, Dra. {{primeiro_nome}}! Vi que a senhora atende em {{cidade}}..."
          rows={5}
          className="mt-1 w-full resize-none rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-[#25D366] focus:outline-none focus:ring-2 focus:ring-[#25D366]/20"
          required
          disabled={loading}
        />
        <p className="mt-1 text-xs text-gray-400">{text.length} caracteres</p>
        {preview && (
          <div className="mt-2 rounded-md border border-gray-200 bg-gray-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Prévia com dados de exemplo</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{preview.text}</p>
            {preview.unknown.length > 0 && (
              <p className="mt-1 text-xs text-red-600">
                Variáveis desconhecidas: {preview.unknown.map((k) => `{{${k}}}`).join(", ")} — o template não será salvo assim.
              </p>
            )}
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={loading || !name.trim() || !text.trim()}
        className="w-full rounded-md bg-[#25D366] px-4 py-2 text-sm font-semibold text-white hover:bg-[#20b958] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? "Salvando..." : template ? "Atualizar Template" : "Criar Template"}
      </button>
    </form>
  );
}
