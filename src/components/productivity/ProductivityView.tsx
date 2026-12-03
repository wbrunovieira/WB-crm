"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { METRIC_COLUMNS, formatDay, recordHref, type MetricKey, type ProductivityReport } from "@/lib/productivity";

const GOAL_KEY = "productivity-goal-new-leads";
const EMPTY_REPORT = { days: [], totals: {} } as unknown as ProductivityReport;
// Typing a year by hand passes through values like 0002-12-01; ignore them.
const isUsableDate = (value: string) => value >= "2020-01-01";

/** `report` is null when the period could not be loaded — the date inputs stay so it can be fixed. */
export function ProductivityView({ report: loaded, from, to }: { report: ProductivityReport | null; from: string; to: string }) {
  const report = loaded ?? EMPTY_REPORT;
  const router = useRouter();
  const pathname = usePathname();
  const [selected, setSelected] = useState<{ date: string; metric: MetricKey } | null>(null);
  const [goal, setGoal] = useState(10);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem(GOAL_KEY));
    if (saved > 0) setGoal(saved);
  }, []);

  function changeGoal(value: number) {
    setGoal(value);
    if (value > 0) window.localStorage.setItem(GOAL_KEY, String(value));
  }

  const setRange = (next: { from: string; to: string }) => router.replace(`${pathname}?from=${next.from}&to=${next.to}`);
  const days = [...report.days].reverse(); // newest first
  const detail = selected ? report.days.find((d) => d.date === selected.date)?.metrics[selected.metric] : null;
  const column = selected ? METRIC_COLUMNS.find((c) => c.key === selected.metric) : null;
  const effortCount = METRIC_COLUMNS.filter((c) => c.group === "Esforço").length;
  const inputClass = "rounded-md border border-(--brand-surface-3) bg-(--brand-surface-2) px-3 py-2 text-sm text-gray-100";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-gray-400">De
          <input type="date" value={from} max={to} onChange={(e) => isUsableDate(e.target.value) && setRange({ from: e.target.value, to })} className={`mt-1 block ${inputClass}`} />
        </label>
        <label className="text-xs text-gray-400">Até
          <input type="date" value={to} min={from} onChange={(e) => isUsableDate(e.target.value) && setRange({ from, to: e.target.value })} className={`mt-1 block ${inputClass}`} />
        </label>
        <label className="text-xs text-gray-400">Meta de leads novos por dia
          <input type="number" min={1} value={goal} onChange={(e) => changeGoal(Number(e.target.value))} className={`mt-1 block w-24 ${inputClass}`} />
        </label>
      </div>

      {!loaded && (
        <p className="text-sm text-red-400">Não foi possível carregar o período. Confira as datas (máximo de 92 dias).</p>
      )}

      <div className={`overflow-x-auto rounded-lg border border-(--brand-surface-3) ${loaded ? "" : "hidden"}`}>
        <table className="w-full text-sm">
          <thead className="bg-(--brand-surface-2) text-gray-300">
            <tr>
              <th rowSpan={2} className="px-3 py-2 text-left">Dia</th>
              <th colSpan={effortCount} className="border-l border-(--brand-surface-3) px-3 py-1">Esforço</th>
              <th colSpan={METRIC_COLUMNS.length - effortCount} className="border-l border-(--brand-surface-3) px-3 py-1">Resultado</th>
            </tr>
            <tr>
              {METRIC_COLUMNS.map((c) => (
                <th key={c.key} title={c.hint} className="whitespace-nowrap px-2 py-2 text-xs font-medium text-gray-400">{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date} className="border-t border-(--brand-surface-3)">
                <td className="whitespace-nowrap px-3 py-2 text-gray-200">
                  {formatDay(day.date)}
                  {day.metrics.newLeads.count >= goal && <span title="Meta batida" className="ml-1">✅</span>}
                </td>
                {METRIC_COLUMNS.map((c) => {
                  const count = day.metrics[c.key].count;
                  const active = selected?.date === day.date && selected.metric === c.key;
                  return (
                    <td key={c.key} className="px-2 py-1 text-center">
                      {count === 0 ? (
                        <span className="text-gray-600">·</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelected(active ? null : { date: day.date, metric: c.key })}
                          aria-label={`${c.label} em ${formatDay(day.date)}: ${count}`}
                          className={`min-w-8 rounded px-2 py-1 font-semibold ${active ? "bg-primary text-white" : "text-gray-100 hover:bg-(--brand-surface-2)"}`}
                        >
                          {count}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-(--brand-surface-3) bg-(--brand-surface-2) font-semibold text-gray-100">
            <tr>
              <td className="px-3 py-2">Total</td>
              {METRIC_COLUMNS.map((c) => <td key={c.key} className="px-2 py-2 text-center">{report.totals[c.key]}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>

      {selected && detail && column && (
        <div className="rounded-lg border border-(--brand-surface-3) bg-(--brand-surface) p-4">
          <h2 className="font-semibold text-gray-100">{column.label} — {formatDay(selected.date)}</h2>
          <p className="text-xs text-gray-500">{column.hint}</p>
          {detail.items.length === 0 ? (
            <p className="mt-2 text-sm text-gray-400">Sem registro vinculado.</p>
          ) : (
            <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {detail.items.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <Link href={recordHref(item)} className="text-sm text-purple-300 hover:underline">{item.name}</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
