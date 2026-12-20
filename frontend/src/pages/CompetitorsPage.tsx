import { useEffect, useMemo, useState } from "react";
import { apiGet, formatExactINR } from "../api/client";
import { EChart } from "../components/EChart";

interface CompetitorData {
  locality: string;
  client_parity_baseline: number;
  tier_summary: Array<{
    tier: string;
    competitor_count: number;
    avg_price_parity: number;
    avg_google_rating: number;
    avg_gbp_trust_score: number;
  }>;
  competitors: Array<{
    competitor_id: string;
    competitor_name: string;
    tier: string;
    distance_km: number;
    google_rating: number;
    review_count: number;
    owner_reply_rate_pct: number;
    price_parity_index: number;
    primary_threat_category: string;
    gbp_trust_score: number;
  }>;
  service_moat_matrix: Array<{
    service_id: string;
    service_name: string;
    category: string;
    net_price_inr: number;
    cm_pach_inr: number;
    physical_moat_score: number;
    recommended_stance: string;
  }>;
}

export function CompetitorsPage({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<CompetitorData | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    apiGet<CompetitorData>(`/api/tenants/${tenantId}/competitors`).then((r) => active && setData(r));
    return () => {
      active = false;
    };
  }, [tenantId]);

  const parityOption = useMemo(() => {
    if (!data) return {};
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "#141413",
        borderWidth: 0,
        textStyle: { color: "#FAFAF8", fontSize: 12 },
      },
      grid: { top: 24, left: 175, right: 32, bottom: 28 },
      xAxis: {
        type: "value",
        min: 50,
        max: 150,
        splitLine: { lineStyle: { color: "#F1F0EC" } },
        axisLabel: { color: "#6B6B66", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        data: data.competitors.map((c) => c.competitor_name),
        axisLine: { lineStyle: { color: "#E6E5E0" } },
        axisLabel: { color: "#141413", fontSize: 11 },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 20,
          data: data.competitors.map((c) => ({
            value: c.price_parity_index,
            itemStyle: {
              borderRadius: [0, 4, 4, 0],
              color:
                c.tier === "organized_chain"
                  ? "#141413"
                  : c.tier === "at_home_app"
                    ? "#B45309"
                    : "#0F6E66",
            },
          })),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#0F6E66", type: "dashed", width: 1.5 },
            label: { formatter: "Salon = 100", color: "#0F6E66", fontSize: 11 },
            data: [{ xAxis: 100 }],
          },
        },
      ],
    };
  }, [data]);

  if (!data) return <div className="text-sm text-[#6B6B66] py-8">Loading catchment benchmark...</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#0F6E66]">
          3-Tier Catchment Audit · {data.locality}
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#141413] mt-0.5">
          Competitor Benchmarking & Physical Moat
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {data.tier_summary.map((t) => (
          <div key={t.tier} className="card p-4">
            <div className="text-[11px] uppercase tracking-[0.05em] text-[#6B6B66] font-medium">
              {t.tier.replace(/_/g, " ")} ({t.competitor_count})
            </div>
            <div className="flex items-baseline justify-between mt-2">
              <div className="num text-[22px] font-semibold text-[#141413]">
                {t.avg_price_parity}
                <span className="text-[12px] font-normal text-[#6B6B66] ml-1">parity</span>
              </div>
              <div className="num text-[12px] text-[#0F6E66] font-medium">
                GBP Trust {t.avg_gbp_trust_score}/100
              </div>
            </div>
            <div className="text-[12px] text-[#6B6B66] mt-1">
              Avg Google Rating {t.avg_google_rating}/5.0
            </div>
          </div>
        ))}
      </div>

      <div className="card p-5">
        <h2 className="text-[15px] font-semibold text-[#141413] mb-1">
          Menu Price Parity Index (Client Salon = 100.0)
        </h2>
        <p className="text-[12px] text-[#6B6B66] mb-3">
          Organized chains (dark) price 20–32% above independent studios; at-home apps (amber) undercut routine grooming by 22–29%.
        </p>
        <EChart option={parityOption} height={260} />
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6E5E0]">
          <h2 className="text-[14px] font-semibold text-[#141413]">
            Service-Level At-Home Substitution Moat Scorecard
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#E6E5E0] bg-[#FAFAF8] text-[11px] uppercase tracking-[0.04em] text-[#6B6B66]">
                <th className="py-2.5 px-4 font-medium">Service</th>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium text-right">Menu Price</th>
                <th className="py-2.5 px-3 font-medium text-right">CM-PACH</th>
                <th className="py-2.5 px-3 font-medium text-center">Studio Moat</th>
                <th className="py-2.5 px-4 font-medium">Commercial Pricing Stance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F0EC]">
              {data.service_moat_matrix.map((s) => (
                <tr key={s.service_id} className="hover:bg-[#FAFAF8]">
                  <td className="py-2.5 px-4 font-medium text-[#141413]">{s.service_name}</td>
                  <td className="py-2.5 px-3 text-[#6B6B66]">{s.category}</td>
                  <td className="py-2.5 px-3 text-right num">{formatExactINR(s.net_price_inr)}</td>
                  <td className="py-2.5 px-3 text-right num font-semibold text-[#0F6E66]">
                    {formatExactINR(s.cm_pach_inr)}/hr
                  </td>
                  <td className="py-2.5 px-3 text-center num font-semibold">
                    {s.physical_moat_score} / 5
                  </td>
                  <td className="py-2.5 px-4 text-[12px] text-[#52524E]">{s.recommended_stance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}