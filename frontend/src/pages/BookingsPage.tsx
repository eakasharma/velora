import { useEffect, useMemo, useState } from "react";
import { apiGet, formatINR } from "../api/client";
import { EChart } from "../components/EChart";

interface BookingsData {
  weekly_off: string;
  heatmap: Array<{
    day_of_week: string;
    hour_of_day: number;
    utilization_pct: number;
    completed_visits: number;
    revenue_inr: number;
  }>;
  dead_capacity_slots: Array<{
    day_of_week: string;
    hour_of_day: number;
    utilization_pct: number;
    completed_visits: number;
  }>;
  peak_bottleneck_slots: Array<{
    day_of_week: string;
    hour_of_day: number;
    utilization_pct: number;
    completed_visits: number;
  }>;
  rebook_leakage_audit: Array<{
    period: string;
    rebook_stage: string;
    total_bookings: number;
    completed: number;
    cancelled: number;
    no_show: number;
    leakage_pct: number;
  }>;
  channel_mix: Array<{
    period: string;
    acquisition_channel: string;
    completed_visits: number;
    revenue_inr: number;
  }>;
  payment_mix: Array<{
    payment_mode: string;
    invoices: number;
    revenue_inr: number;
  }>;
}

const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

export function BookingsPage({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<BookingsData | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    apiGet<BookingsData>(`/api/tenants/${tenantId}/bookings`).then((r) => active && setData(r));
    return () => {
      active = false;
    };
  }, [tenantId]);

  const heatmapOption = useMemo(() => {
    if (!data) return {};
    const openDays = DAY_ORDER.filter((d) => d !== data.weekly_off);
    const matrix = data.heatmap.map((cell) => [
      HOURS.indexOf(cell.hour_of_day),
      openDays.indexOf(cell.day_of_week),
      cell.utilization_pct,
    ]);
    return {
      tooltip: {
        position: "top",
        backgroundColor: "#141413",
        borderWidth: 0,
        textStyle: { color: "#FAFAF8", fontSize: 12 },
        formatter: (params: { value: [number, number, number] }) => {
          const hr = HOURS[params.value[0]];
          const day = openDays[params.value[1]];
          return `${day} · ${hr}:00–${hr + 1}:00<br/>Chair Utilization: <b>${params.value[2]}%</b>`;
        },
      },
      grid: { top: 18, left: 90, right: 24, bottom: 52 },
      xAxis: {
        type: "category",
        data: HOURS.map((h) => `${h}:00`),
        axisLine: { lineStyle: { color: "#E6E5E0" } },
        axisLabel: { color: "#6B6B66", fontFamily: "JetBrains Mono", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        data: openDays,
        axisLine: { lineStyle: { color: "#E6E5E0" } },
        axisLabel: { color: "#141413", fontSize: 12 },
      },
      visualMap: {
        min: 0,
        max: 85,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        text: ["Peak Load", "Dead Capacity"],
        textStyle: { color: "#6B6B66", fontSize: 11 },
        inRange: {
          color: ["#F7F6F2", "#D5EBE7", "#74B8AE", "#0F6E66", "#09433E"],
        },
      },
      series: [
        {
          type: "heatmap",
          data: matrix,
          label: {
            show: true,
            fontSize: 10,
            fontFamily: "JetBrains Mono",
            formatter: (p: { value: [number, number, number] }) => `${Math.round(p.value[2])}%`,
          },
          itemStyle: { borderColor: "#FFFFFF", borderWidth: 2, borderRadius: 4 },
        },
      ],
    };
  }, [data]);

  if (!data) return <div className="text-sm text-[#6B6B66] py-8">Loading booking matrix...</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#0F6E66]">
          Capacity & Rebooking Audit
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#141413] mt-0.5">
          Booking Analysis & Chair Utilization
        </h1>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#141413]">
              Hourly Chair Utilization Heatmap (Closed {data.weekly_off})
            </h2>
            <p className="text-[12px] text-[#6B6B66]">
              Highlights perishable weekday dead capacity for fenced off-peak bundles vs. weekend congestion.
            </p>
          </div>
        </div>
        <EChart option={heatmapOption} height={330} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="text-[14px] font-semibold text-[#141413] mb-3">
            Lowest-Utilization Windows (Bundle Targets)
          </h3>
          <div className="space-y-2">
            {data.dead_capacity_slots.map((s) => (
              <div
                key={`${s.day_of_week}-${s.hour_of_day}`}
                className="flex items-center justify-between py-2 px-3 rounded-md bg-[#FAFAF8] border border-[#F1F0EC] text-[13px]"
              >
                <span className="font-medium text-[#141413]">
                  {s.day_of_week} · {s.hour_of_day}:00–{s.hour_of_day + 1}:00
                </span>
                <span className="num text-[#B45309] font-medium">{s.utilization_pct}% utilized</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-[14px] font-semibold text-[#141413] mb-3">
            Peak Bottleneck Windows (Zero-Discount Zone)
          </h3>
          <div className="space-y-2">
            {data.peak_bottleneck_slots.map((s) => (
              <div
                key={`${s.day_of_week}-${s.hour_of_day}`}
                className="flex items-center justify-between py-2 px-3 rounded-md bg-[#FAFAF8] border border-[#F1F0EC] text-[13px]"
              >
                <span className="font-medium text-[#141413]">
                  {s.day_of_week} · {s.hour_of_day}:00–{s.hour_of_day + 1}:00
                </span>
                <span className="num text-[#0F6E66] font-semibold">{s.utilization_pct}% utilized</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E6E5E0]">
            <h3 className="text-[14px] font-semibold text-[#141413]">
              Calendar Inflation & Rebooking Leakage (Baseline vs. Pilot)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#E6E5E0] bg-[#FAFAF8] text-[11px] uppercase tracking-[0.04em] text-[#6B6B66]">
                  <th className="py-2.5 px-4 font-medium">Period</th>
                  <th className="py-2.5 px-3 font-medium">Rebook Stage</th>
                  <th className="py-2.5 px-3 font-medium text-right">Completed</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cancelled</th>
                  <th className="py-2.5 px-3 font-medium text-right">No-Show</th>
                  <th className="py-2.5 px-4 font-medium text-right">Leakage %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F0EC]">
                {data.rebook_leakage_audit.map((r, i) => (
                  <tr key={i} className="hover:bg-[#FAFAF8]">
                    <td className="py-2.5 px-4 capitalize text-[#6B6B66]">{r.period}</td>
                    <td className="py-2.5 px-3 font-medium text-[#141413]">
                      {r.rebook_stage.replace(/_/g, " ")}
                    </td>
                    <td className="py-2.5 px-3 text-right num">{r.completed}</td>
                    <td className="py-2.5 px-3 text-right num text-[#6B6B66]">{r.cancelled}</td>
                    <td className="py-2.5 px-3 text-right num text-[#6B6B66]">{r.no_show}</td>
                    <td
                      className={`py-2.5 px-4 text-right num font-semibold ${
                        r.leakage_pct >= 50 ? "text-[#B91C1C]" : "text-[#0F6E66]"
                      }`}
                    >
                      {r.leakage_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-[14px] font-semibold text-[#141413] mb-3">Payment Mix</h3>
          <div className="space-y-3">
            {data.payment_mix.map((p) => (
              <div
                key={p.payment_mode}
                className="flex items-center justify-between pb-2.5 border-b border-[#F1F0EC] last:border-0 text-[13px]"
              >
                <span className="uppercase font-medium text-[#141413]">{p.payment_mode}</span>
                <div className="text-right">
                  <div className="num font-semibold text-[#141413]">{formatINR(p.revenue_inr)}</div>
                  <div className="num text-[11px] text-[#6B6B66]">{p.invoices} invoices</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}