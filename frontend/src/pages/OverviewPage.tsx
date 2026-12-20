import { useEffect, useMemo, useState } from "react";
import { apiGet, formatExactINR, formatINR, formatSigned } from "../api/client";
import { EChart } from "../components/EChart";
import { StatCard } from "../components/StatCard";

interface OverviewData {
  profile: {
    tenant_id: string;
    name: string;
    city: string;
    locality: string;
    chairs: number;
    weekly_off: string;
    gst_registered: boolean;
    pilot_status: string;
    previous_tool: string;
  };
  kpis: {
    baseline: Record<string, number>;
    pilot: Record<string, number>;
    causal: {
      causal_rev_lift_pct: number;
      causal_cm_lift_pct: number;
      causal_visits_lift_pct: number;
      seasonally_adjusted_rev_per_day: number;
      seasonally_adjusted_cm_per_day: number;
    };
    deltas: {
      rev_per_open_day_lift_pct: number;
      raw_festive_rev_lift_pct: number;
      cm_per_open_day_lift_pct: number;
      raw_festive_cm_lift_pct: number;
      atv_lift_pct: number;
      overall_util_delta_pp: number;
      offpeak_util_delta_pp: number;
      first_rebook_cancel_delta_pp: number;
      digital_acq_delta_pp: number;
      csat_delta: number;
    };
    unit_economics: {
      monthly_fixed_cost_effective_inr: number;
      monthly_baseline_ebitda_inr: number;
      monthly_pilot_ebitda_inr: number;
      annualized_pilot_revenue_inr: number;
      blended_cm_pct: number;
    };
  };
  sparklines: {
    dates: string[];
    revenue_inr: number[];
    cm_inr: number[];
    utilization_pct: number[];
    cancel_pct: number[];
  };
  monthly_trend: Array<{
    month: string;
    period: string;
    completed_visits: number;
    revenue_inr: number;
    net_cm_inr: number;
    atv_inr: number;
  }>;
  service_economics: Array<{
    service_id: string;
    service_name: string;
    category: string;
    duration_hours: number;
    net_price_inr: number;
    cm_pct: number;
    itc_drag_pp: number;
    cm_pach_inr: number;
    physical_moat_score: number;
    completed_units: number;
    total_revenue_inr: number;
    total_cm_inr: number;
  }>;
}

export function OverviewPage({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    apiGet<OverviewData>(`/api/tenants/${tenantId}/overview`)
      .then((res) => active && setData(res))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenantId]);

  const trendOption = useMemo(() => {
    if (!data) return {};
    const months = data.monthly_trend.map((m) => m.month);
    const rev = data.monthly_trend.map((m) => Math.round(m.revenue_inr / 1000));
    const cm = data.monthly_trend.map((m) => Math.round(m.net_cm_inr / 1000));
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0C0C0C",
        borderWidth: 0,
        textStyle: { color: "#FFFFFF", fontSize: 12, fontFamily: "SuisseIntl" },
      },
      legend: {
        top: 0,
        right: 0,
        textStyle: { color: "#161616", fontSize: 11, fontFamily: "SuisseIntl" },
      },
      grid: { top: 38, left: 48, right: 16, bottom: 26 },
      xAxis: {
        type: "category",
        data: months,
        axisLine: { lineStyle: { color: "#161616" } },
        axisLabel: { color: "#161616", fontFamily: "SuisseIntl", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "₹ '000",
        nameTextStyle: { color: "#161616", fontSize: 11, fontFamily: "SuisseIntl" },
        splitLine: { lineStyle: { color: "#E5E7EB" } },
        axisLabel: { color: "#161616", fontFamily: "SuisseIntl", fontSize: 11 },
      },
      series: [
        {
          name: "Net Revenue (₹k)",
          type: "bar",
          barMaxWidth: 26,
          itemStyle: { color: "#DDD6FE", borderRadius: [3, 3, 0, 0] },
          data: rev,
        },
        {
          name: "Post-GST Contribution Margin (₹k)",
          type: "line",
          smooth: 0.2,
          symbolSize: 7,
          lineStyle: { color: "#5B21B6", width: 2.5 },
          itemStyle: { color: "#5B21B6", borderColor: "#FFFFFF", borderWidth: 1.5 },
          data: cm,
        },
      ],
    };
  }, [data]);

  if (error) return <div className="p-6 text-sm text-[#991B1B]">{error}</div>;
  if (!data) return <div className="text-sm text-[#161616] py-12">Loading studio data...</div>;

  const { baseline, pilot, causal, deltas, unit_economics: ue } = data.kpis;
  const maxPach = Math.max(...data.service_economics.map((s) => s.cm_pach_inr), 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b-[1.5px] border-[#161616]">
        <div>
          <div className="font-display text-[11px] font-medium uppercase tracking-[0.08em] text-[#5B21B6]">
            {data.profile.city} · {data.profile.locality.replace(" (NDA-Redacted)", "")}
          </div>
          <h1 className="font-display text-[22px] sm:text-[28px] font-normal tracking-[-0.02em] text-[#161616] mt-1">
            {data.profile.name}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="num px-2.5 py-1 rounded-[2px] bg-[#F5F2FC] border border-[#161616] text-[#161616]">
            {data.profile.chairs} chairs · Off {data.profile.weekly_off}
          </span>
          <span className="num px-2.5 py-1 rounded-[2px] bg-[#F5F2FC] border border-[#161616] text-[#161616]">
            {data.profile.gst_registered ? "GST 5% (No ITC)" : "Unregistered (<=₹20L)"}
          </span>
          <span className="num px-2.5 py-1 rounded-[2px] bg-[#F5F2FC] border border-[#161616] text-[#161616]">
            POS: {data.profile.previous_tool}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          index="01"
          label="Adj. Revenue / Day"
          value={formatExactINR(causal.seasonally_adjusted_rev_per_day)}
          delta={`${formatSigned(deltas.rev_per_open_day_lift_pct, "%")} adj.`}
          deltaTone={deltas.rev_per_open_day_lift_pct >= 0 ? "positive" : "negative"}
          footnote={`Baseline ${formatExactINR(baseline.rev_per_open_day)} · Raw Oct–Nov ${formatExactINR(pilot.rev_per_open_day)} (${formatSigned(deltas.raw_festive_rev_lift_pct, "%")})`}
          sparkline={data.sparklines.revenue_inr}
          sparkColor="#5B21B6"
        />
        <StatCard
          index="02"
          label="Off-Peak Utilization"
          value={`${pilot.offpeak_util_pct}%`}
          delta={formatSigned(deltas.offpeak_util_delta_pp, " pp")}
          deltaTone={deltas.offpeak_util_delta_pp >= 0 ? "positive" : "negative"}
          footnote={`Baseline ${baseline.offpeak_util_pct}% · All-hour utilization ${pilot.overall_util_pct}%`}
          sparkline={data.sparklines.utilization_pct}
          sparkColor="#0D5C46"
        />
        <StatCard
          index="03"
          label="1st-Rebook Cancellation"
          value={`${pilot.first_rebook_cancel_pct}%`}
          delta={formatSigned(deltas.first_rebook_cancel_delta_pp, " pp")}
          deltaTone={deltas.first_rebook_cancel_delta_pp <= 0 ? "positive" : "negative"}
          footnote={`Baseline ${baseline.first_rebook_cancel_pct}% · Realized CSAT ${pilot.avg_csat}/5.0`}
          sparkline={data.sparklines.cancel_pct}
          sparkColor="#5B21B6"
        />
        <StatCard
          index="04"
          label="Run-Rate EBITDA / Mo"
          value={formatINR(ue.monthly_pilot_ebitda_inr)}
          delta={`${formatSigned(deltas.cm_per_open_day_lift_pct, "%")} CM`}
          deltaTone={
            ue.monthly_pilot_ebitda_inr >= ue.monthly_baseline_ebitda_inr ? "positive" : "negative"
          }
          footnote={`Blended CM ${ue.blended_cm_pct}% · Fixed ${formatINR(ue.monthly_fixed_cost_effective_inr)}/mo`}
          sparkline={data.sparklines.cm_inr}
          sparkColor="#5B21B6"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border-[1.5px] border-[#161616] rounded-[6px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-[15px] font-medium text-[#161616]">
              Monthly Revenue vs. Post-GST Contribution Margin
            </h2>
            <span className="num text-[11px] px-2.5 py-1 rounded-[2px] bg-[#F3EEFE] text-[#5B21B6] border border-[#5B21B6]">
              Pilot ATV {formatExactINR(pilot.atv_inr)} ({formatSigned(deltas.atv_lift_pct, "%")})
            </span>
          </div>
          <EChart option={trendOption} height={290} />
        </div>

        <div className="lg:col-span-4 bg-[#1D1536] text-white border-[1.5px] border-[#0C0C0C] rounded-[6px] p-5 flex flex-col justify-between">
          <div>
            <div className="font-display text-[10px] uppercase tracking-[0.09em] text-[#DDD6FE] font-medium">
              Seasonal Adjustment
            </div>
            <h3 className="font-display text-[18px] font-normal mt-1.5 leading-snug">
              Festive Volume vs. Operational Lift
            </h3>
            <p className="text-[13px] text-white/90 mt-2.5 leading-relaxed">
              October–November totals include Karwa Chauth, Diwali, and wedding muhurat peaks.
              Headline lift controls for calendar seasonality.
            </p>
          </div>

          <div className="my-5 space-y-3 border-y border-white/20 py-4 text-[12.5px]">
            <div className="flex justify-between items-center">
              <span className="text-[#DDD6FE]">Unadjusted Oct–Nov Delta</span>
              <span className="num text-white">
                {formatSigned(deltas.raw_festive_rev_lift_pct, "%")}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#DDD6FE]">Seasonally Adjusted Lift</span>
              <span className="num font-medium text-white">
                {formatSigned(deltas.rev_per_open_day_lift_pct, "%")}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#DDD6FE]">Adjusted Daily Visits</span>
              <span className="num font-medium text-white">
                {formatSigned(causal.causal_visits_lift_pct, "%")}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#DDD6FE]">Digital Acquisition Shift</span>
              <span className="num font-medium text-white">
                {formatSigned(deltas.digital_acq_delta_pp, " pp")}
              </span>
            </div>
          </div>

          <div className="text-[12px] text-white leading-snug">
            Annualized run-rate:{" "}
            <span className="num text-[#DDD6FE] font-medium">
              {formatINR(ue.annualized_pilot_revenue_inr)}
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white border-[1.5px] border-[#161616] rounded-[6px] overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b-[1.5px] border-[#161616]">
          <h2 className="font-display text-[15px] font-medium text-[#161616]">
            Service Unit Economics & CM-PACH Yield
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b-[1.5px] border-[#161616] bg-[#F5F2FC] font-display text-[10px] uppercase tracking-[0.06em] text-[#161616]">
                <th className="py-3 px-4 font-medium">Service</th>
                <th className="py-3 px-3 font-medium">Category</th>
                <th className="py-3 px-3 font-medium text-right">Menu</th>
                <th className="py-3 px-3 font-medium text-right">Hours</th>
                <th className="py-3 px-3 font-medium text-right">Net CM %</th>
                <th className="py-3 px-3 font-medium text-right">ITC Drag</th>
                <th className="py-3 px-4 font-medium">CM-PACH (₹/hr)</th>
                <th className="py-3 px-4 font-medium text-right">Total CM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#161616]/15">
              {data.service_economics.map((s) => {
                const pct = Math.round((s.cm_pach_inr / maxPach) * 100);
                return (
                  <tr key={s.service_id} className="hover:bg-[#FAF8FF]">
                    <td className="py-3 px-4 font-normal text-[#161616]">{s.service_name}</td>
                    <td className="py-3 px-3 text-[#161616]">{s.category}</td>
                    <td className="py-3 px-3 text-right num text-[#161616]">
                      {formatExactINR(s.net_price_inr)}
                    </td>
                    <td className="py-3 px-3 text-right num text-[#161616]">
                      {s.duration_hours}h
                    </td>
                    <td className="py-3 px-3 text-right num text-[#161616]">{s.cm_pct}%</td>
                    <td
                      className={`py-3 px-3 text-right num ${
                        s.itc_drag_pp <= -3.5 ? "text-[#991B1B] font-medium" : "text-[#161616]"
                      }`}
                    >
                      {s.itc_drag_pp === 0 ? "0.0 pp" : `${s.itc_drag_pp} pp`}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-24 h-1.5 bg-[#EDE9FE] overflow-hidden shrink-0">
                          <div
                            className="h-full bg-[#5B21B6]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="num font-medium text-[#161616]">
                          {formatExactINR(s.cm_pach_inr)}/hr
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right num font-medium text-[#161616]">
                      {formatINR(s.total_cm_inr)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}