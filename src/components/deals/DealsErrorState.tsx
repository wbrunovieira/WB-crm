"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

/** The backend failed: say so instead of pretending the list is empty. */
export function DealsErrorState() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className="rounded-xl border border-rose-300/40 bg-[rgb(251_113_133/0.08)] px-6 py-14 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-rose-200" aria-hidden />
      <h2 className="mt-3 text-xl font-semibold text-white">Não foi possível carregar os negócios.</h2>
      <p className="mx-auto mt-2 max-w-xl text-[15px] text-gray-100">Verifique a conexão e tente de novo. Nada foi alterado.</p>
      <button
        type="button"
        onClick={() => startTransition(() => router.refresh())}
        disabled={pending}
        className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-[15px] font-semibold text-white transition-[filter] hover:brightness-110 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
      >
        <RotateCw className={`h-[18px] w-[18px] ${pending ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
        Tentar novamente
      </button>
    </div>
  );
}
