import { Check, Copy, MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, formatExactINR, formatINR } from "../api/client";
import { StatCard } from "../components/StatCard";

interface CampaignItem {
  campaign_id: string;
  title: string;
  template_category: "utility" | "marketing";
  rate_per_msg_inr_pre_gst: number;
  rate_per_msg_inr_incl_gst: number;
  target_segment: string;
  audience_size: number;
  total_messages: number;
  estimated_wa_cost_inr: number;
  expected_conversion_pct: number;
  expected_bookings: number;
  expected_incremental_cm_inr: number;
  net_profit_after_wa_inr: number;
  roi_multiple: number;
  english_template: string;
  hinglish_template: string;
  guardrail_note: string;
}

interface CampaignData {
  meta_india_rate_card_oct_2026: {
    utility_pre_gst_inr: number;
    utility_incl_gst_inr: number;
    marketing_pre_gst_inr: number;
    marketing_incl_gst_inr: number;
    arbitrage_multiple: number;
  };
  cost_comparison: {
    total_client_base: number;
    blanket_marketing_broadcast_inr: number;
    velora_routed_campaign_cost_inr: number;
    monthly_wa_savings_inr: number;
    savings_pct: number;
  };
  campaigns: CampaignItem[];
}

export function CampaignsPage({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<CampaignData | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [lang, setLang] = useState<"english" | "hinglish">("hinglish");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    apiGet<CampaignData>(`/api/tenants/${tenantId}/campaigns`).then((r) => {
      if (!active) return;
      setData(r);
      setSelectedId(r.campaigns[0]?.campaign_id ?? "");
    });
    return () => {
      active = false;
    };
  }, [tenantId]);

  if (!data) return <div className="text-sm text-[#6B6B66] py-8">Loading campaign optimizer...</div>;

  const rates = data.meta_india_rate_card_oct_2026;
  const cost = data.cost_comparison;
  const activeCamp = data.campaigns.find((c) => c.campaign_id === selectedId) ?? data.campaigns[0];
  const activeCopy = lang === "english" ? activeCamp.english_template : activeCamp.hinglish_template;

  function copyTemplate() {
    navigator.clipboard.writeText(activeCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#0F6E66]">
          Meta India Oct 2026 Rate Arbitrage · Utility vs. Marketing Router
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#141413] mt-0.5">
          Campaign Studio & WhatsApp Cost Optimizer
        </h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Velora Routed Cost / Mo"
          value={formatExactINR(cost.velora_routed_campaign_cost_inr)}
          delta={`-${cost.savings_pct}%`}
          deltaTone="positive"
          footnote={`vs. ${formatExactINR(cost.blanket_marketing_broadcast_inr)} blanket broadcast`}
        />
        <StatCard
          label="Monthly WA Savings"
          value={formatExactINR(cost.monthly_wa_savings_inr)}
          footnote={`Across ${cost.total_client_base} active salon clients`}
        />
        <StatCard
          label="Utility Template Rate"
          value={`₹${rates.utility_pre_gst_inr}`}
          delta={`${rates.arbitrage_multiple}x cheaper`}
          deltaTone="positive"
          footnote={`₹${rates.utility_incl_gst_inr} incl. 18% GST · Zero promo copy`}
        />
        <StatCard
          label="Marketing Template Rate"
          value={`₹${rates.marketing_pre_gst_inr}`}
          footnote={`₹${rates.marketing_incl_gst_inr} incl. 18% GST · CLV-gated only`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-3">
          {data.campaigns.map((c) => {
            const isSelected = c.campaign_id === activeCamp.campaign_id;
            return (
              <button
                key={c.campaign_id}
                onClick={() => setSelectedId(c.campaign_id)}
                className={`card w-full p-4 text-left transition-colors ${
                  isSelected ? "border-[#0F6E66] ring-1 ring-[#0F6E66]" : "hover:border-[#C9C7BE]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#141413]">{c.title}</span>
                      <span
                        className={`num text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                          c.template_category === "utility"
                            ? "bg-[#EDF7F5] text-[#0F6E66]"
                            : "bg-[#FFFBEB] text-[#B45309]"
                        }`}
                      >
                        {c.template_category} · ₹{c.rate_per_msg_inr_pre_gst}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#6B6B66] mt-0.5">
                      Segment: {c.target_segment} ({c.audience_size} clients · {c.total_messages} msgs)
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-[15px] font-semibold text-[#0F6E66]">
                      {formatINR(c.net_profit_after_wa_inr)} net CM
                    </div>
                    <div className="num text-[11px] text-[#6B6B66]">
                      Cost {formatExactINR(c.estimated_wa_cost_inr)} · {c.roi_multiple}x ROI
                    </div>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-[#F1F0EC] flex flex-wrap justify-between gap-2 text-[11px] text-[#52524E]">
                  <span>Est. Conversion: {c.expected_conversion_pct}% ({c.expected_bookings} bookings)</span>
                  <span className="text-[#6B6B66]">{c.guardrail_note}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#141413]">
                <MessageSquare className="w-4 h-4 text-[#0F6E66]" />
                Template Preview
              </div>
              <div className="flex rounded-md bg-[#F4F3EF] p-0.5 text-[11px]">
                {(["hinglish", "english"] as const).map((l) => (
                  <button
                    key={l}
                    onClick={() => setLang(l)}
                    className={`px-2.5 py-1 rounded capitalize font-medium ${
                      lang === l ? "bg-white text-[#141413]" : "text-[#6B6B66]"
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#ECE5DD] p-4 border border-[#E6E5E0]">
              <div className="rounded-lg bg-white p-3.5 text-[13px] leading-relaxed text-[#141413] shadow-xs">
                <div className="text-[11px] font-semibold text-[#0F6E66] mb-1">
                  {activeCamp.title}
                </div>
                <p>{activeCopy}</p>
                <div className="num text-[10px] text-[#8A8982] text-right mt-2">
                  Meta {activeCamp.template_category.toUpperCase()} · ₹{activeCamp.rate_per_msg_inr_incl_gst}/msg incl. GST
                </div>
              </div>
            </div>

            <div className="text-[12px] text-[#52524E] space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#6B6B66]">Audience Size</span>
                <span className="num font-medium">{activeCamp.audience_size} clients</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B6B66]">Estimated WA Spend</span>
                <span className="num font-medium">{formatExactINR(activeCamp.estimated_wa_cost_inr)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B6B66]">Expected Incremental CM</span>
                <span className="num font-semibold text-[#0F6E66]">
                  {formatExactINR(activeCamp.expected_incremental_cm_inr)}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={copyTemplate}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-md bg-[#141413] text-white text-[13px] font-medium hover:bg-[#2B2B28]"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "Copied Meta Template Payload" : "Copy WhatsApp Template"}
          </button>
        </div>
      </div>
    </div>
  );
}