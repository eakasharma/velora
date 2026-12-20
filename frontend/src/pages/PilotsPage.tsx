import { ArrowRight, Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, formatExactINR, formatSigned } from "../api/client";
import { StatCard } from "../components/StatCard";

interface PilotSalonRow {
  tenant_id: string;
  name: string;
  city: string;
  city_tier: string;
  format: string;
  chairs: number;
  previous_tool: string;
  pilot_status: string;
  converted_plan: string | null;
  pilot_weeks_active: number;
  onboarding_minutes: number;
  wao_sessions_per_week: number;
  sus_score: number;
  rev_lift_pct: number;
  cm_lift_pct: number;
  offpeak_util_baseline_pct: number;
  offpeak_util_pilot_pct: number;
  offpeak_util_delta_pp: number;
  first_rebook_cancel_delta_pp: number;
  csat_pilot: number;
  owner_feedback: string[];
}

interface PilotCohortData {
  summary: {
    total_pilot_salons: number;
    converted_paid_count: number;
    evaluating_count: number;
    churned_count: number;
    pilot_to_paid_conversion_pct: number;
    mean_sus_score: number;
    mean_wao_sessions_per_week: number;
    initial_committed_mrr_inr: number;
    icp_finding: string;
  };
  salons: PilotSalonRow[];
}

const STAGES = [
  "POS CSV\nImported",
  "GST & CLV\nModeled",
  "WhatsApp\nSOP Live",
  "Converted\nPaid Plan",
];

function getStageStatus(status: string): Array<"done" | "pending" | "exit"> {
  if (status === "converted_paid") return ["done", "done", "done", "done"];
  if (status === "active_evaluating") return ["done", "done", "done", "pending"];
  return ["done", "done", "exit", "exit"];
}

export function PilotsPage({ onOpenTenant }: { onOpenTenant: (id: string) => void }) {
  const [data, setData] = useState<PilotCohortData | null>(null);

  useEffect(() => {
    apiGet<PilotCohortData>("/api/venture/pilots").then(setData);
  }, []);

  if (!data) return <div className="text-sm text-[#161616] py-12">Loading pilot cohort...</div>;

  const { summary, salons } = data;

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b-[1.5px] border-[#161616]">
        <div className="font-display text-[11px] font-medium uppercase tracking-[0.09em] text-[#5B21B6]">
          60-Day Multi-Salon Cohort · 5 Studios
        </div>
        <h1 className="font-display text-[24px] sm:text-[34px] font-normal tracking-[-0.02em] text-[#161616] mt-2 max-w-3xl leading-[1.15]">
          Pilot cohort outcomes across five independent urban salons.
        </h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          index="01"
          label="Pilot-to-Paid Rate"
          value={`${summary.converted_paid_count} / ${summary.total_pilot_salons}`}
          delta={`${summary.pilot_to_paid_conversion_pct}%`}
          deltaTone="positive"
          footnote={`${summary.evaluating_count} evaluating · ${summary.churned_count} Week-5 exit`}
        />
        <StatCard
          index="02"
          label="Committed MRR"
          value={formatExactINR(summary.initial_committed_mrr_inr)}
          footnote="2 Growth (₹2,199) + 1 Studio (₹3,999)"
        />
        <StatCard
          index="03"
          label="Mean Usability (SUS)"
          value={`${summary.mean_sus_score} / 100`}
          delta={summary.mean_sus_score >= 68 ? "Above 68 Std" : "Below Std"}
          deltaTone="positive"
          footnote="Range 54.5 (Paper Parlour) to 84.0 (Studio)"
        />
        <StatCard
          index="04"
          label="Weekly Active Owner"
          value={`${summary.mean_wao_sessions_per_week}x / wk`}
          footnote="Average owner dashboard sessions per week"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 border-[1.5px] border-[#161616] rounded-[6px] overflow-hidden bg-white">
        <div className="lg:col-span-4 p-5 sm:p-8 bg-[#F5F2FC] border-b-[1.5px] lg:border-b-0 lg:border-r-[1.5px] border-[#161616]">
          <div className="lg:sticky lg:top-24 space-y-5">
            <div className="font-display text-[11px] uppercase tracking-[0.09em] text-[#5B21B6] font-medium">
              Cohort Findings
            </div>
            <h2 className="font-display text-[21px] font-normal tracking-tight text-[#161616] leading-snug">
              3–6 chair digital-billing studios convert cleanly; paper-register parlours churn.
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[#161616]">{summary.icp_finding}</p>
            <div className="pt-4 border-t border-[#161616]/25 space-y-2.5 text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-[#161616]">Median Onboarding</span>
                <span className="num font-medium text-[#161616]">26 minutes</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#161616]">Converted Studios SUS</span>
                <span className="num font-medium text-[#0D5C46]">79.0 – 84.0</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#161616]">Exit Studio (Week 5)</span>
                <span className="num font-medium text-[#991B1B]">54.5 SUS · Paper POS</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 divide-y-[1.5px] divide-[#161616]">
          {salons.map((s, idx) => {
            const track = getStageStatus(s.pilot_status);
            const isPaid = s.pilot_status === "converted_paid";
            const isExit = s.pilot_status === "churned_week_5";
            const trackBg = isPaid
              ? "bg-[#EAF6F0]"
              : isExit
                ? "bg-[#FDEFEF]"
                : "bg-[#F3EEFE]";
            const lineColor = isPaid
              ? "bg-[#0D5C46]/35"
              : isExit
                ? "bg-[#991B1B]/35"
                : "bg-[#5B21B6]/35";

            return (
              <div key={s.tenant_id} className="p-5 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="num text-[11px] px-2 py-0.5 rounded-[2px] border border-[#161616] bg-[#F5F2FC] text-[#161616] font-medium">
                        0{idx + 1}
                      </span>
                      <h3 className="font-display text-[18px] font-normal text-[#161616]">
                        {s.name}
                      </h3>
                      <span
                        className={`num text-[10px] uppercase tracking-[0.06em] font-medium px-2 py-0.5 rounded-[2px] border ${
                          isPaid
                            ? "bg-[#E6F4EE] text-[#0D5C46] border-[#0D5C46]"
                            : isExit
                              ? "bg-[#FDECEC] text-[#991B1B] border-[#991B1B]"
                              : "bg-[#F3EEFE] text-[#5B21B6] border-[#5B21B6]"
                        }`}
                      >
                        {isPaid
                          ? `Converted · ${s.converted_plan}`
                          : isExit
                            ? "Exited Week 5"
                            : "Evaluating"}
                      </span>
                    </div>
                    <div className="num text-[12px] text-[#161616] sm:pl-10">
                      {s.city} ({s.city_tier}) · {s.chairs} chairs · Prev: {s.previous_tool} ·
                      Onboarded {s.onboarding_minutes}m · SUS {s.sus_score}
                    </div>
                  </div>

                  <button
                    onClick={() => onOpenTenant(s.tenant_id)}
                    className="group inline-flex items-center gap-2.5 rounded-full border-[1.5px] border-[#161616] bg-white text-[#161616] pl-3.5 pr-1.5 py-1.5 text-[11px] font-display font-medium hover:bg-[#5B21B6] hover:text-white hover:border-[#5B21B6] transition-colors cursor-pointer"
                  >
                    <span>Open Studio</span>
                    <span className="w-6 h-6 rounded-full bg-[#161616] text-white group-hover:bg-white group-hover:text-[#5B21B6] flex items-center justify-center transition-all duration-300 group-hover:rotate-[-45deg]">
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                </div>

                <div
                  className={`${trackBg} border border-[#161616] rounded-[6px] px-4 py-5 relative isolate`}
                >
                  <div
                    className={`hidden sm:block absolute top-[42px] left-[12%] right-[12%] h-[1.5px] ${lineColor} -z-10`}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {STAGES.map((label, sIdx) => {
                      const state = track[sIdx];
                      const accent = isPaid
                        ? "border-t-[#0D5C46] text-[#0D5C46]"
                        : isExit && state === "exit"
                          ? "border-t-[#991B1B] text-[#991B1B]"
                          : "border-t-[#5B21B6] text-[#5B21B6]";
                      return (
                        <div key={label} className="flex flex-col items-center text-center gap-2">
                          <div
                            className={`w-[54px] h-[44px] rounded-b-[4px] border-t-[3px] flex items-center justify-center ${accent} ${
                              state === "done"
                                ? "bg-white border-x border-b border-[#161616]/25"
                                : state === "exit"
                                  ? "bg-white/75 border border-[#991B1B]/35"
                                  : "bg-[#EDE9FE] border border-[#5B21B6]/35"
                            }`}
                          >
                            {state === "done" && <Check className="w-5 h-5" />}
                            {state === "exit" && <X className="w-4 h-4" />}
                          </div>
                          <span className="text-[11px] leading-tight text-[#161616] whitespace-pre-line font-normal">
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 num text-[12px] pt-1">
                  <div className="px-3 py-2 rounded-[4px] bg-[#F5F2FC] border border-[#161616]">
                    <span className="text-[10px] font-display uppercase text-[#161616] block">
                      Adj. Rev Lift
                    </span>
                    <span className="font-medium text-[#0D5C46]">
                      {formatSigned(s.rev_lift_pct, "%")}
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-[4px] bg-[#F5F2FC] border border-[#161616]">
                    <span className="text-[10px] font-display uppercase text-[#161616] block">
                      Off-Peak Util
                    </span>
                    <span className="font-medium text-[#161616]">
                      {s.offpeak_util_baseline_pct}% → {s.offpeak_util_pilot_pct}%
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-[4px] bg-[#F5F2FC] border border-[#161616]">
                    <span className="text-[10px] font-display uppercase text-[#161616] block">
                      1st-Rebook Drop
                    </span>
                    <span className="font-medium text-[#161616]">
                      {formatSigned(s.first_rebook_cancel_delta_pp, " pp")}
                    </span>
                  </div>
                </div>

                <ul className="space-y-1 text-[13px] text-[#161616] list-disc pl-5">
                  {s.owner_feedback.map((note, fIdx) => (
                    <li key={fIdx}>{note}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}