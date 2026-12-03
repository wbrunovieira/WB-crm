import { backendFetch } from "@/lib/backend/client";
import { ProductivityView } from "@/components/productivity/ProductivityView";
import { lastDaysRange, type ProductivityReport } from "@/lib/productivity";

export default async function ProductivityPage({ searchParams }: { searchParams: { from?: string; to?: string } }) {
  const defaults = lastDaysRange(7);
  const from = searchParams.from ?? defaults.from;
  const to = searchParams.to ?? defaults.to;
  const qs = new URLSearchParams({ from, to });
  const report = await backendFetch<ProductivityReport>(`/productivity?${qs}`).catch(() => null);

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold">Minha produtividade</h1>
      <p className="mb-6 mt-1 text-sm text-gray-500">O que foi feito em cada dia (horário de São Paulo). Clique em um número para ver quem.</p>
      {report ? (
        <ProductivityView report={report} from={from} to={to} />
      ) : (
        <p className="text-sm text-red-400">Não foi possível carregar o período. Confira as datas (máximo de 92 dias).</p>
      )}
    </div>
  );
}
