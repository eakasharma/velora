import { useEffect, useMemo, useState } from "react";
import { apiGet, formatExactINR, formatINR } from "../api/client";
import { EChart } from "../components/EChart";
import { StatCard } from "../components/StatCard";

interface BusinessModelData {
  pricing_tiers: Array<{
    name: string;
    monthly_inr: number;
    target_chairs: string;
    included_wa_utility: number;
  }>;
  unit_economics: {
    blended_arpu_inr: number;
    variable_cogs_per_salon_inr: number;
    gross_margin_pct: number;
    monthly_logo_churn_pct: number;
    avg_customer_lifetime_months: number;
    blended_cac_inr: number;
    ltv_inr: number;
    ltv_to_cac_ratio: number;
    cac_payback_months: number;
    monthly_breakeven_month: number | null;
    month_24_mrr_inr: number;
    month_24_arr_inr: number;
    month_24_active_salons: number;
  };
  projection_24m: Array<{
    month: number;
    active_salons: number;
    mrr_inr: number;
    monthly_ebitda_inr: number;
    cumulative_cashflow_inr: number;
  }>;
}

export function BusinessModelPage() {
  const [churn, setChurn] = useState(5.5);
  const [cac, setCac] = useState(7800);
  const [data, setData] = useState<BusinessModelData | null>(null);

  useEffect(() => {
    let active = true;
    apiGet<BusinessModelData>(
      `/api/venture/business-model?monthly_churn_pct=${churn}&blended_cac_inr=${cac}`,
    ).then((r) => active && setData(r));
    return () => {
      active = false;
    };
  }, [churn, cac]);

  const chartOption = useMemo(() => {
    if (!data) return {};
    const months = data.projection_24m.map((p) => `M${p.month}`);
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "#141413",
        borderWidth: 0,
        textStyle: { color: "#FAFAF8", fontSize: 12 },
      },
      legend: { top: 0, right: 0, textStyle: { color: "#6B6B66", fontSize: 12 } },
      grid: { top: 38, left: 52, right: 18, bottom: 28 },
      xAxis: {
        type: "category",
        data: months,
        axisLine: { lineStyle: { color: "#E6E5E0" } },
        axisLabel: { color: "#6B6B66", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "₹ Lakh",
        nameTextStyle: { color: "#6B6B66", fontSize: 11 },
        splitLine: { lineStyle: { color: "#F1F0EC" } },
        axisLabel: { color: "#6B6B66", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      series: [
        {
          name: "MRR (₹L)",
          type: "bar",
          barMaxWidth: 18,
          itemStyle: { color: "#0F6E66", borderRadius: [3, 3, 0, 0] },
          data: data.projection_24m.map((p) => Number((p.mrr_inr / 100000).toFixed(2))),
        },
        {
          name: "Monthly EBITDA (₹L)",
          type: "line",
          smooth: 0.2,
          symbolSize: 5,
          lineStyle: { color: "#141413", width: 2.2 },
          itemStyle: { color: "#141413" },
          data: data.projection_24m.map((p) => Number((p.monthly_ebitda_inr / 100000).toFixed(2))),
        },
      ],
    };
  }, [data]);

  if (!data) return <div className="text-sm text-[#6B6B66] py-8">Loading SaaS financial model...</div>;

  const ue = data.unit_economics;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#0F6E66]">
          Stage 5 · Validated Monetization & Sensitivity Model
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#141413] mt-0.5">
          SaaS Business Model & Unit Economics
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.pricing_tiers.map((t) => (
          <div
            key={t.name}
            className={`card p-5 ${t.name === "Growth" ? "border-[#0F6E66] ring-1 ring-[#0F6E66]" : ""}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-semibold text-[#141413]">{t.name}</span>
              <span className="text-[11px] text-[#6B6B66]">{t.target_chairs}</span>
            </div>
            <div className="num text-[26px] font-semibold text-[#141413] mt-2">
              {formatExactINR(t.monthly_inr)}
              <span className="text-[12px] font-normal text-[#6B6B66]"> /mo + GST</span>
            </div>
            <div className="text-[12px] text-[#52524E] mt-2 pt-2 border-t border-[#F1F0EC]">
              Includes {t.included_wa_utility.toLocaleString("en-IN")} Utility WA templates/mo; Meta Marketing pass-through at zero markup.
            </div>
          </div>
        ))}
      </div>

      <div className="card p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="flex justify-between text-[13px] mb-1.5">
              <span className="font-medium text-[#141413]">Monthly SMB Logo Churn Stress Test</span>
              <span className="num font-semibold text-[#0F6E66]">{churn.toFixed(1)}% / mo</span>
            </div>
            <input
              type="range"
              min={2.5}
              max={10.0}
              step={0.5}
              value={churn}
              onChange={(e) => setChurn(Number(e.target.value))}
              className="w-full accent-[#0F6E66]"
            />
            <div className="text-[11px] text-[#6B6B66] mt-1">
              Avg customer lifetime: <span className="num">{ue.avg_customer_lifetime_months} months</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[13px] mb-1.5">
              <span className="font-medium text-[#141413]">Blended Acquisition Cost (Field + WhatsApp)</span>
              <span className="num font-semibold text-[#0F6E66]">{formatExactINR(cac)}</span>
            </div>
            <input
              type="range"
              min={3500}
              max={15000}
              step={500}
              value={cac}
              onChange={(e) => setCac(Number(e.target.value))}
              className="w-full accent-[#0F6E66]"
            />
            <div className="text-[11px] text-[#6B6B66] mt-1">
              Blended ARPU {formatExactINR(ue.blended_arpu_inr)} · Variable COGS {formatExactINR(ue.variable_cogs_per_salon_inr)}/salon
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="LTV : CAC Ratio"
          value={`${ue.ltv_to_cac_ratio}x`}
          delta={ue.ltv_to_cac_ratio >= 3.0 ? "Healthy" : "Tight"}
          deltaTone={ue.ltv_to_cac_ratio >= 3.0 ? "positive" : "negative"}
          footnote={`LTV ${formatExactINR(ue.ltv_inr)} · Gross Margin ${ue.gross_margin_pct}%`}
        />
        <StatCard
          label="CAC Payback"
          value={`${ue.cac_payback_months} mo`}
          deltaTone={ue.cac_payback_months <= 6 ? "positive" : "neutral"}
          footnote="Months of gross profit to recover CAC"
        />
        <StatCard
          label="Month 24 ARR"
          value={formatINR(ue.month_24_arr_inr)}
          footnote={`${ue.month_24_active_salons} active salons · MRR ${formatINR(ue.month_24_mrr_inr)}`}
        />
        <StatCard
          label="Operating Breakeven"
          value={ue.monthly_breakeven_month ? `Month ${ue.monthly_breakeven_month}` : "Beyond M24"}
          footnote="Monthly EBITDA turns positive"
        />
      </div>

      <div className="card p-5">
        <h2 className="text-[15px] font-semibold text-[#141413] mb-1">
          24-Month MRR & Operating EBITDA Trajectory
        </h2>
        <p className="text-[12px] text-[#6B6B66] mb-3">
          Starts from 3 converted pilot outlets with stepped team OpEx (₹1.15L → ₹1.95L → ₹2.90L/mo).
        </p>
        <EChart option={chartOption} height={300} />
      </div>
    </div>
  );
}