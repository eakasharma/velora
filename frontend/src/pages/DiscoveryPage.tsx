import { Check, Minus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiGet, formatExactINR } from "../api/client";
import { EChart } from "../components/EChart";
import { StatCard } from "../components/StatCard";

interface DiscoveryData {
  summary: {
    total_interviews: number;
    cities_covered: number;
    gst_registered_share_pct: number;
    open_to_pilot_pct: number;
    icp_3_to_7_chairs_count: number;
  };
  pain_ranking: Array<{
    metric: string;
    label: string;
    mean_score_5: number;
    pct_severe_4_or_5: number;
  }>;
  van_westendorp_saas_wtp: {
    valid_wtp_responses: number;
    discarded_inconsistent: number;
    point_of_marginal_cheapness_inr: number;
    optimal_price_point_inr: number;
    indifference_price_point_inr: number;
    point_of_marginal_expensiveness_inr: number;
    acceptable_range_inr: [number, number];
    curve: Array<{
      price_inr: number;
      too_cheap_pct: number;
      cheap_pct: number;
      expensive_pct: number;
      too_expensive_pct: number;
    }>;
  };
  interviews: Array<{
    interview_id: string;
    city: string;
    city_tier: string;
    format_type: string;
    chair_count: number;
    current_software: string;
    wtp_cheap_inr: number;
    wtp_expensive_inr: number;
    primary_blocker: string;
    verbatim_note: string;
  }>;
}

interface SaasRow {
  platform_name: string;
  segment_focus: string;
  entry_monthly_inr: number;
  growth_monthly_inr: number;
  onboarding_setup_inr: number;
  supports_gst_cm_pach: boolean;
  supports_bayesian_clv: boolean;
  supports_panchang_forecast: boolean;
  supports_pos_overlay_import: boolean;
  primary_gap: string;
}

export function DiscoveryPage() {
  const [disc, setDisc] = useState<DiscoveryData | null>(null);
  const [saas, setSaas] = useState<{ velora: SaasRow; competitors: SaasRow[] } | null>(null);
  const [cityFilter, setCityFilter] = useState("All");

  useEffect(() => {
    apiGet<DiscoveryData>("/api/venture/discovery").then(setDisc);
    apiGet<{ velora: SaasRow; competitors: SaasRow[] }>("/api/venture/competitors").then(setSaas);
  }, []);

  const wtpOption = useMemo(() => {
    if (!disc) return {};
    const c = disc.van_westendorp_saas_wtp.curve;
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "#141413",
        borderWidth: 0,
        textStyle: { color: "#FAFAF8", fontSize: 12 },
      },
      legend: { top: 0, right: 0, textStyle: { color: "#6B6B66", fontSize: 11 } },
      grid: { top: 36, left: 46, right: 16, bottom: 28 },
      xAxis: {
        type: "category",
        data: c.map((p) => `₹${p.price_inr}`),
        axisLine: { lineStyle: { color: "#E6E5E0" } },
        axisLabel: { color: "#6B6B66", fontFamily: "JetBrains Mono", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        max: 100,
        axisLabel: { formatter: "{value}%", color: "#6B6B66", fontFamily: "JetBrains Mono", fontSize: 11 },
        splitLine: { lineStyle: { color: "#F1F0EC" } },
      },
      series: [
        { name: "Too Cheap", type: "line", smooth: true, symbol: "none", lineStyle: { color: "#94A3B8", width: 2 }, data: c.map((p) => p.too_cheap_pct) },
        { name: "Good Value (Cheap)", type: "line", smooth: true, symbol: "none", lineStyle: { color: "#0F6E66", width: 2.5 }, data: c.map((p) => p.cheap_pct) },
        { name: "Expensive", type: "line", smooth: true, symbol: "none", lineStyle: { color: "#B45309", width: 2 }, data: c.map((p) => p.expensive_pct) },
        { name: "Too Expensive", type: "line", smooth: true, symbol: "none", lineStyle: { color: "#B91C1C", width: 2 }, data: c.map((p) => p.too_expensive_pct) },
      ],
    };
  }, [disc]);

  if (!disc || !saas) {
    return <div className="text-sm text-[#6B6B66] py-8">Loading discovery & market benchmark...</div>;
  }

  const vw = disc.van_westendorp_saas_wtp;
  const cities = ["All", ...Array.from(new Set(disc.interviews.map((i) => i.city)))];
  const filteredInterviews =
    cityFilter === "All"
      ? disc.interviews
      : disc.interviews.filter((i) => i.city === cityFilter);
  const allPlatforms = [saas.velora, ...saas.competitors];

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#0F6E66]">
          Stages 1 & 2 · Primary Field Research & India SaaS Teardown
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#141413] mt-0.5">
          Discovery Research & Competitive Landscape
        </h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Salon Owner Interviews"
          value={String(disc.summary.total_interviews)}
          footnote={`Across ${disc.summary.cities_covered} Indian cities (${disc.summary.icp_3_to_7_chairs_count} in 3–7 chair ICP)`}
        />
        <StatCard
          label="Open to 60-Day Pilot"
          value={`${disc.summary.open_to_pilot_pct}%`}
          deltaTone="positive"
          footnote={`${disc.summary.gst_registered_share_pct}% GST-registered respondents`}
        />
        <StatCard
          label="SaaS Acceptable WTP Band"
          value={`₹${vw.acceptable_range_inr[0]}–₹${vw.acceptable_range_inr[1]}`}
          footnote={`OPP ₹${vw.optimal_price_point_inr}/mo · IDP ₹${vw.indifference_price_point_inr}/mo`}
        />
        <StatCard
          label="SaaS Platforms Audited"
          value={String(saas.competitors.length)}
          footnote={`${vw.discarded_inconsistent} inconsistent WTP response discarded`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-5 lg:col-span-2">
          <h2 className="text-[15px] font-semibold text-[#141413] mb-1">
            Van Westendorp SaaS Subscription Willingness-to-Pay (₹ / Outlet / Month)
          </h2>
          <p className="text-[12px] text-[#6B6B66] mb-3">
            Validates Velora's ₹999 Starter and ₹2,199 Growth tiers directly inside the empirical acceptable band.
          </p>
          <EChart option={wtpOption} height={275} />
        </div>

        <div className="card p-5">
          <h2 className="text-[15px] font-semibold text-[#141413] mb-3">
            Ranked Owner Pain Points (1–5 Scale)
          </h2>
          <div className="space-y-3.5">
            {disc.pain_ranking.map((p) => (
              <div key={p.metric}>
                <div className="flex justify-between text-[12px] mb-1">
                  <span className="font-medium text-[#141413]">{p.label}</span>
                  <span className="num font-semibold text-[#0F6E66]">{p.mean_score_5}/5</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F1F0EC] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0F6E66]"
                    style={{ width: `${(p.mean_score_5 / 5) * 100}%` }}
                  />
                </div>
                <div className="num text-[11px] text-[#6B6B66] mt-0.5">
                  {p.pct_severe_4_or_5}% rated 4 or 5 (severe)
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6E5E0]">
          <h2 className="text-[14px] font-semibold text-[#141413]">
            2026 India Salon SaaS Feature & Pricing Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[#E6E5E0] bg-[#FAFAF8] text-[11px] uppercase tracking-[0.04em] text-[#6B6B66]">
                <th className="py-2.5 px-4 font-medium">Platform</th>
                <th className="py-2.5 px-3 font-medium text-right">Growth / Mo</th>
                <th className="py-2.5 px-3 font-medium text-right">Setup Fee</th>
                <th className="py-2.5 px-2 font-medium text-center">GST CM-PACH</th>
                <th className="py-2.5 px-2 font-medium text-center">Bayesian CLV</th>
                <th className="py-2.5 px-2 font-medium text-center">Panchang</th>
                <th className="py-2.5 px-2 font-medium text-center">POS Overlay</th>
                <th className="py-2.5 px-4 font-medium">Primary Structural Gap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F0EC]">
              {allPlatforms.map((p, idx) => (
                <tr key={p.platform_name} className={idx === 0 ? "bg-[#EDF7F5]/65 font-medium" : "hover:bg-[#FAFAF8]"}>
                  <td className="py-2.5 px-4 text-[#141413]">
                    <div>{p.platform_name}</div>
                    <div className="text-[11px] text-[#6B6B66] font-normal">{p.segment_focus}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right num">{formatExactINR(p.growth_monthly_inr)}</td>
                  <td className="py-2.5 px-3 text-right num text-[#6B6B66]">
                    {formatExactINR(p.onboarding_setup_inr)}
                  </td>
                  {[
                    p.supports_gst_cm_pach,
                    p.supports_bayesian_clv,
                    p.supports_panchang_forecast,
                    p.supports_pos_overlay_import,
                  ].map((flag, i) => (
                    <td key={i} className="py-2.5 px-2 text-center">
                      {flag ? (
                        <Check className="w-4 h-4 text-[#0F6E66] mx-auto" />
                      ) : (
                        <Minus className="w-3.5 h-3.5 text-[#C9C7BE] mx-auto" />
                      )}
                    </td>
                  ))}
                  <td className="py-2.5 px-4 text-[#52524E] font-normal">{p.primary_gap}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6E5E0] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[14px] font-semibold text-[#141413]">
            Primary Discovery Field Log ({filteredInterviews.length} interviews)
          </h2>
          <div className="flex flex-wrap gap-1.5 text-[12px]">
            {cities.map((c) => (
              <button
                key={c}
                onClick={() => setCityFilter(c)}
                className={`px-2.5 py-1 rounded-md border ${
                  cityFilter === c
                    ? "bg-[#141413] text-white border-[#141413]"
                    : "bg-white text-[#52524E] border-[#E6E5E0] hover:bg-[#FAFAF8]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-[#F1F0EC] max-h-[380px] overflow-y-auto">
          {filteredInterviews.map((item) => (
            <div key={item.interview_id} className="p-4 flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="font-semibold text-[#141413]">
                  <span className="num text-[#0F6E66] mr-2">{item.interview_id}</span>
                  {item.city} · {item.format_type} ({item.chair_count} chairs)
                </span>
                <span className="num text-[11px] text-[#6B6B66]">
                  Current: {item.current_software} · WTP ₹{item.wtp_cheap_inr}–₹{item.wtp_expensive_inr}/mo · Blocker: {item.primary_blocker}
                </span>
              </div>
              <p className="text-[13px] text-[#52524E] italic">"{item.verbatim_note}"</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}