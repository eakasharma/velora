import { useEffect, useMemo, useState } from "react";
import { apiGet, formatExactINR, formatINR } from "../api/client";
import { EChart } from "../components/EChart";
import { StatCard } from "../components/StatCard";

interface ForecastData {
  model_mase: number;
  weekly_off: string;
  horizon_days: number;
  projected_14d_visits: number;
  projected_14d_revenue_inr: number;
  recent_history: Array<{
    date: string;
    day_of_week: string;
    actual_visits: number;
    event_label: string | null;
  }>;
  forecast: Array<{
    date: string;
    day_of_week: string;
    is_salon_open: boolean;
    predicted_visits: number;
    band_low: number;
    band_high: number;
    projected_revenue_inr: number;
    chair_load_pct: number;
    event_label: string | null;
    staffing_action: string;
  }>;
}

export function ForecastPage({ tenantId }: { tenantId: string }) {
  const [horizon, setHorizon] = useState(14);
  const [data, setData] = useState<ForecastData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    apiGet<ForecastData>(`/api/tenants/${tenantId}/forecast?horizon_days=${horizon}`)
      .then((r) => active && setData(r))
      .catch((e) => active && setError(e instanceof Error ? e.message : "Failed to load forecast."));
    return () => {
      active = false;
    };
  }, [tenantId, horizon]);

  const chartOption = useMemo(() => {
    if (!data) return {};
    const histDates = data.recent_history.map((h) => `${h.date.slice(5)} (${h.day_of_week})`);
    const futDates = data.forecast.map((f) => `${f.date.slice(5)} (${f.day_of_week})`);
    const allLabels = [...histDates, ...futDates];

    const histSeries = [
      ...data.recent_history.map((h) => h.actual_visits),
      ...data.forecast.map(() => null),
    ];
    const predSeries = [
      ...data.recent_history.map(() => null),
      ...data.forecast.map((f) => f.predicted_visits),
    ];
    const highSeries = [
      ...data.recent_history.map(() => null),
      ...data.forecast.map((f) => f.band_high),
    ];
    const lowSeries = [
      ...data.recent_history.map(() => null),
      ...data.forecast.map((f) => f.band_low),
    ];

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
      grid: { top: 38, left: 44, right: 16, bottom: 48 },
      xAxis: {
        type: "category",
        data: allLabels,
        axisLine: { lineStyle: { color: "#161616" } },
        axisLabel: { color: "#161616", fontFamily: "SuisseIntl", fontSize: 10, rotate: 35 },
      },
      yAxis: {
        type: "value",
        name: "Visits",
        nameTextStyle: { color: "#161616", fontSize: 11, fontFamily: "SuisseIntl" },
        splitLine: { lineStyle: { color: "#E5E7EB" } },
        axisLabel: { color: "#161616", fontFamily: "SuisseIntl", fontSize: 11 },
      },
      series: [
        {
          name: "Actual Visits",
          type: "line",
          smooth: 0.15,
          symbolSize: 5,
          lineStyle: { color: "#161616", width: 2 },
          itemStyle: { color: "#161616" },
          data: histSeries,
        },
        {
          name: "Panchang Forecast",
          type: "line",
          smooth: 0.15,
          symbolSize: 6,
          lineStyle: { color: "#5B21B6", width: 2.5, type: "dashed" },
          itemStyle: { color: "#5B21B6" },
          data: predSeries,
        },
        {
          name: "80% Upper Band",
          type: "line",
          symbol: "none",
          lineStyle: { color: "#A78BFA", width: 1.2, type: "dotted" },
          data: highSeries,
        },
        {
          name: "80% Lower Band",
          type: "line",
          symbol: "none",
          lineStyle: { color: "#A78BFA", width: 1.2, type: "dotted" },
          data: lowSeries,
        },
      ],
    };
  }, [data]);

  if (error) {
    return (
      <div className="p-5 rounded-[6px] border-[1.5px] border-[#991B1B] bg-[#FDECEC] text-[13px] text-[#991B1B]">
        Unable to compute demand forecast: {error}
      </div>
    );
  }

  if (!data) {
    return <div className="text-sm text-[#161616] py-8">Running Panchang demand model...</div>;
  }

  const peakDays = data.forecast.filter((f) => f.chair_load_pct >= 46).length;
  const idleDays = data.forecast.filter((f) => f.is_salon_open && f.chair_load_pct <= 24).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b-[1.5px] border-[#161616]">
        <div>
          <div className="font-display text-[11px] font-medium uppercase tracking-[0.08em] text-[#5B21B6]">
            Panchang & Festival Demand Planning
          </div>
          <h1 className="font-display text-[22px] sm:text-[26px] font-normal tracking-[-0.02em] text-[#161616] mt-1">
            Service Demand Forecast
          </h1>
        </div>
        <div className="flex items-center gap-1 rounded-[4px] border border-[#161616] bg-[#F5F2FC] p-1 text-[12px]">
          {[7, 14, 21].map((d) => (
            <button
              key={d}
              onClick={() => setHorizon(d)}
              className={`num px-3 py-1 rounded-[2px] font-medium transition-colors cursor-pointer ${
                horizon === d
                  ? "bg-[#5B21B6] text-white"
                  : "text-[#161616] hover:bg-white"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          index="01"
          label={`Projected ${horizon}d Visits`}
          value={String(data.projected_14d_visits)}
          footnote={`Weekly off: ${data.weekly_off} (zero-day handled)`}
        />
        <StatCard
          index="02"
          label={`Projected ${horizon}d Revenue`}
          value={formatINR(data.projected_14d_revenue_inr)}
          footnote="Valued at realized tenant ATV"
        />
        <StatCard
          index="03"
          label="Holdout Accuracy (MASE)"
          value={String(data.model_mase)}
          delta={data.model_mase < 1.0 ? "Beats Naive" : "Baseline"}
          deltaTone={data.model_mase < 1.0 ? "positive" : "neutral"}
          footnote="Rolling seasonal-naive scaled error"
        />
        <StatCard
          index="04"
          label="Roster Alerts"
          value={`${peakDays} Peak / ${idleDays} Idle`}
          footnote="Days needing freelance cover vs. off-peak bundles"
        />
      </div>

      <div className="card p-4 sm:p-5">
        <div className="mb-3">
          <h2 className="font-display text-[15px] font-medium text-[#161616]">
            Trailing 21-Day Actuals & {horizon}-Day Forecast Band
          </h2>
          <p className="text-[12px] text-[#222222] mt-0.5">
            Ridge harmonic regression with Indian festival and Kartik-Margashirsha wedding muhurat indicators.
          </p>
        </div>
        <EChart option={chartOption} height={310} />
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b-[1.5px] border-[#161616]">
          <h2 className="font-display text-[15px] font-medium text-[#161616]">
            Daily Staffing & Promotional Schedule
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b-[1.5px] border-[#161616] bg-[#F5F2FC] font-display text-[10px] uppercase tracking-[0.06em] text-[#161616]">
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-3 font-medium">Calendar Window</th>
                <th className="py-2.5 px-3 font-medium text-right">Forecast Visits</th>
                <th className="py-2.5 px-3 font-medium text-right">80% Band</th>
                <th className="py-2.5 px-3 font-medium text-right">Projected Rev</th>
                <th className="py-2.5 px-3 font-medium text-right">Chair Load</th>
                <th className="py-2.5 px-4 font-medium">Recommended Staffing Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#161616]/15">
              {data.forecast.map((f) => (
                <tr
                  key={f.date}
                  className={f.is_salon_open ? "hover:bg-[#FAF8FF]" : "bg-[#F5F2FC]/60 text-[#222222]"}
                >
                  <td className="py-2.5 px-4 num font-medium text-[#161616]">
                    {f.date} <span className="font-normal">({f.day_of_week})</span>
                  </td>
                  <td className="py-2.5 px-3">
                    {f.event_label ? (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-[2px] bg-[#F3EEFE] text-[#5B21B6] border border-[#5B21B6]">
                        {f.event_label}
                      </span>
                    ) : (
                      <span className="text-[12px] text-[#222222]">Standard</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right num font-medium text-[#161616]">
                    {f.predicted_visits}
                  </td>
                  <td className="py-2.5 px-3 text-right num text-[#222222]">
                    {f.is_salon_open ? `${f.band_low}–${f.band_high}` : "Closed"}
                  </td>
                  <td className="py-2.5 px-3 text-right num text-[#161616]">
                    {formatExactINR(f.projected_revenue_inr)}
                  </td>
                  <td className="py-2.5 px-3 text-right num text-[#161616]">{f.chair_load_pct}%</td>
                  <td className="py-2.5 px-4 text-[12px] text-[#161616]">{f.staffing_action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}