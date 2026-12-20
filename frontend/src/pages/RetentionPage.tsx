import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, formatExactINR, formatINR } from "../api/client";
import { StatCard } from "../components/StatCard";

interface RetentionData {
  total_at_risk_clients: number;
  total_new_clients_needing_second_visit: number;
  recoverable_cm_pool_inr: number;
  queue: Array<{
    client_id: string;
    segment: string;
    priority: string;
    recency_days: number;
    overdue_days: number;
    p_alive: number;
    last_service: string;
    preferred_stylist: string;
    recoverable_cm_inr: number;
    max_discount_pct: number;
    wa_template_type: string;
    recommended_action: string;
  }>;
}

export function RetentionPage({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<RetentionData | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    apiGet<RetentionData>(`/api/tenants/${tenantId}/retention`).then((r) => active && setData(r));
    return () => {
      active = false;
    };
  }, [tenantId]);

  function exportQueueCsv() {
    if (!data) return;
    const headers = [
      "client_id",
      "segment",
      "priority",
      "recency_days",
      "p_alive",
      "preferred_stylist",
      "wa_template_type",
      "max_discount_pct",
      "recommended_action",
    ];
    const rows = data.queue.map((q) =>
      headers.map((h) => JSON.stringify(String((q as Record<string, unknown>)[h] ?? ""))).join(","),
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${tenantId}_retention_queue.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!data) return <div className="text-sm text-[#6B6B66] py-8">Ranking retention queue...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#0F6E66]">
            Daily Front-Desk Action List
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#141413] mt-0.5">
            Retention Recommendations
          </h1>
        </div>
        <button
          onClick={exportQueueCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F6E66] text-white text-[13px] font-medium hover:bg-[#0B5750]"
        >
          <Download className="w-3.5 h-3.5" />
          Export Outreach CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Recoverable CM Pool"
          value={formatINR(data.recoverable_cm_pool_inr)}
          footnote="Probability-weighted margin across top 40 priority clients"
        />
        <StatCard
          label="At-Risk Overdue Clients"
          value={String(data.total_at_risk_clients)}
          deltaTone="negative"
          footnote="Past individual revisit cycle or P(alive) < 48%"
        />
        <StatCard
          label="New Clients (Habit Lock)"
          value={String(data.total_new_clients_needing_second_visit)}
          deltaTone="positive"
          footnote="Single-visit clients needing 2nd completed booking"
        />
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6E5E0]">
          <h2 className="text-[14px] font-semibold text-[#141413]">
            Prioritized Outreach Queue (Ranked by Expected Recoverable Margin)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#E6E5E0] bg-[#FAFAF8] text-[11px] uppercase tracking-[0.04em] text-[#6B6B66]">
                <th className="py-2.5 px-4 font-medium">Client</th>
                <th className="py-2.5 px-3 font-medium">Priority</th>
                <th className="py-2.5 px-3 font-medium">WA Route</th>
                <th className="py-2.5 px-3 font-medium text-right">Recency</th>
                <th className="py-2.5 px-3 font-medium text-right">Recoverable CM</th>
                <th className="py-2.5 px-4 font-medium">Recommended Front-Desk Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F0EC]">
              {data.queue.map((q) => (
                <tr key={q.client_id} className="hover:bg-[#FAFAF8]">
                  <td className="py-2.5 px-4">
                    <div className="num font-medium text-[#141413]">{q.client_id}</div>
                    <div className="text-[11px] text-[#6B6B66]">{q.segment}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                        q.priority === "High"
                          ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                          : q.priority === "Medium"
                            ? "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                            : "bg-[#F4F3EF] text-[#52524E] border-[#E6E5E0]"
                      }`}
                    >
                      {q.priority}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`num text-[11px] font-medium px-2 py-0.5 rounded-md ${
                        q.wa_template_type === "utility"
                          ? "bg-[#EDF7F5] text-[#0F6E66]"
                          : "bg-[#F4F3EF] text-[#52524E]"
                      }`}
                    >
                      {q.wa_template_type === "utility" ? "Utility ₹0.115" : "Mkt ₹0.863"}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right num text-[#6B6B66]">{q.recency_days}d</td>
                  <td className="py-2.5 px-3 text-right num font-semibold text-[#141413]">
                    {formatExactINR(q.recoverable_cm_inr)}
                  </td>
                  <td className="py-2.5 px-4 text-[#52524E]">{q.recommended_action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}