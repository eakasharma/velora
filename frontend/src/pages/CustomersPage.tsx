import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, formatExactINR, formatINR } from "../api/client";

interface SegmentRow {
  segment: string;
  client_count: number;
  client_share_pct: number;
  avg_visits: number;
  avg_p_alive: number;
  avg_ticket_inr: number;
  avg_12m_clv_inr: number;
  total_12m_clv_inr: number;
  max_discount_pct: number;
  preferred_channel: string;
  offer_playbook: string;
}

interface ClientRow {
  client_id: string;
  segment: string;
  total_visits: number;
  recency_days: number;
  overdue_days: number;
  p_alive: number;
  avg_ticket_inr: number;
  cm_pach_inr: number;
  expected_12m_clv_inr: number;
  clv_low_inr: number;
  clv_high_inr: number;
  last_visit: string;
  last_service: string;
  preferred_stylist: string;
}

interface ClientDetail {
  client_id: string;
  segment: string;
  total_visits: number;
  recency_days: number;
  p_alive: number;
  expected_12m_clv_inr: number;
  clv_interval_inr: [number, number];
  preferred_stylist: string;
  policy: {
    max_discount_pct: number;
    preferred_channel: string;
    offer_playbook: string;
  };
  visit_history: Array<{
    invoice_id: string;
    transaction_ts: string;
    service_name: string;
    stylist_id: string;
    booking_status: string;
    net_billed_inr: number;
    csat_score: number | null;
  }>;
}

export function CustomersPage({ tenantId }: { tenantId: string }) {
  const [data, setData] = useState<{
    total_active_clients: number;
    total_projected_12m_clv_inr: number;
    segments: SegmentRow[];
    clients: ClientRow[];
  } | null>(null);
  const [selectedSeg, setSelectedSeg] = useState<string>("");
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState<ClientDetail | null>(null);

  useEffect(() => {
    let active = true;
    const qs = selectedSeg ? `?segment=${encodeURIComponent(selectedSeg)}&limit=100` : "?limit=100";
    apiGet<typeof data>(`/api/tenants/${tenantId}/customers${qs}`).then((r) => active && setData(r));
    return () => {
      active = false;
    };
  }, [tenantId, selectedSeg]);

  async function openClient(clientId: string) {
    const detail = await apiGet<ClientDetail>(`/api/tenants/${tenantId}/customers/${clientId}`);
    setDrawer(detail);
  }

  if (!data) return <div className="text-sm text-[#6B6B66] py-8">Computing CLV segments...</div>;

  const filteredClients = data.clients.filter(
    (c) =>
      c.client_id.toLowerCase().includes(query.toLowerCase()) ||
      c.last_service.toLowerCase().includes(query.toLowerCase()) ||
      c.preferred_stylist.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#0F6E66]">
            Probabilistic CLV & Behavioral Clustering
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#141413] mt-0.5">
            Customer Analytics & Segmentation
          </h1>
        </div>
        <div className="num text-[13px] text-[#52524E]">
          {data.total_active_clients} active clients · 12m Projected CM CLV{" "}
          <span className="font-semibold text-[#141413]">
            {formatINR(data.total_projected_12m_clv_inr)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
        {data.segments.map((s) => {
          const active = selectedSeg === s.segment;
          return (
            <button
              key={s.segment}
              onClick={() => setSelectedSeg(active ? "" : s.segment)}
              className={`card p-4 text-left transition-colors ${
                active ? "border-[#0F6E66] ring-1 ring-[#0F6E66]" : "hover:border-[#C9C7BE]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#141413]">{s.segment}</span>
                <span className="num text-[11px] text-[#6B6B66]">{s.client_share_pct}%</span>
              </div>
              <div className="num text-[20px] font-semibold text-[#141413] mt-2">
                {s.client_count}
              </div>
              <div className="mt-2 pt-2 border-t border-[#F1F0EC] space-y-1 text-[11px] text-[#6B6B66]">
                <div className="flex justify-between">
                  <span>Avg 12m CLV</span>
                  <span className="num font-medium text-[#141413]">
                    {formatExactINR(s.avg_12m_clv_inr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Avg P(alive)</span>
                  <span className="num">{Math.round(s.avg_p_alive * 100)}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount Cap</span>
                  <span className="num text-[#0F6E66] font-medium">Max {s.max_discount_pct}%</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6E5E0] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[14px] font-semibold text-[#141413]">
            Client Directory {selectedSeg ? `· ${selectedSeg}` : "· All Segments"}
            <span className="text-[12px] font-normal text-[#6B6B66] ml-2">
              Click any row for visit timeline & policy
            </span>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6B6B66] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, service, stylist..."
              className="pl-8 pr-3 py-1.5 rounded-md border border-[#E6E5E0] text-[12px] bg-[#FAFAF8] focus:bg-white focus:outline-none focus:border-[#0F6E66]"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#E6E5E0] bg-[#FAFAF8] text-[11px] uppercase tracking-[0.04em] text-[#6B6B66]">
                <th className="py-2.5 px-4 font-medium">Client Token</th>
                <th className="py-2.5 px-3 font-medium">Segment</th>
                <th className="py-2.5 px-3 font-medium text-right">Visits</th>
                <th className="py-2.5 px-3 font-medium text-right">Recency</th>
                <th className="py-2.5 px-3 font-medium">P(Alive)</th>
                <th className="py-2.5 px-3 font-medium text-right">12m CLV (95% Band)</th>
                <th className="py-2.5 px-4 font-medium">Last Service</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F0EC]">
              {filteredClients.map((c) => (
                <tr
                  key={c.client_id}
                  onClick={() => openClient(c.client_id)}
                  className="hover:bg-[#FAFAF8] cursor-pointer"
                >
                  <td className="py-2.5 px-4 num font-medium text-[#0F6E66]">{c.client_id}</td>
                  <td className="py-2.5 px-3 text-[#141413]">{c.segment}</td>
                  <td className="py-2.5 px-3 text-right num">{c.total_visits}</td>
                  <td className="py-2.5 px-3 text-right num text-[#6B6B66]">{c.recency_days}d</td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 rounded-full bg-[#ECEBE6] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0F6E66]"
                          style={{ width: `${Math.round(c.p_alive * 100)}%` }}
                        />
                      </div>
                      <span className="num text-[11px] text-[#52524E]">
                        {Math.round(c.p_alive * 100)}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right num">
                    <span className="font-semibold text-[#141413]">
                      {formatExactINR(c.expected_12m_clv_inr)}
                    </span>
                    <span className="text-[11px] text-[#6B6B66] ml-1.5">
                      [{formatExactINR(c.clv_low_inr)}–{formatExactINR(c.clv_high_inr)}]
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-[#52524E]">{c.last_service}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 bg-black/30 flex justify-end">
          <div className="w-full max-w-md bg-white h-full border-l border-[#E6E5E0] p-6 overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between pb-4 border-b border-[#E6E5E0]">
              <div>
                <div className="num text-[12px] text-[#0F6E66] font-medium">{drawer.client_id}</div>
                <h2 className="text-[18px] font-semibold text-[#141413] mt-0.5">{drawer.segment}</h2>
              </div>
              <button
                onClick={() => setDrawer(null)}
                className="p-1.5 rounded-md text-[#6B6B66] hover:bg-[#F4F3EF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 my-4">
              <div className="p-3 rounded-lg bg-[#FAFAF8] border border-[#E6E5E0]">
                <div className="text-[11px] text-[#6B6B66]">Projected 12m CLV</div>
                <div className="num text-[18px] font-semibold text-[#141413] mt-0.5">
                  {formatExactINR(drawer.expected_12m_clv_inr)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#FAFAF8] border border-[#E6E5E0]">
                <div className="text-[11px] text-[#6B6B66]">Active Probability</div>
                <div className="num text-[18px] font-semibold text-[#0F6E66] mt-0.5">
                  {Math.round(drawer.p_alive * 100)}%
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#EDF7F5] border border-[#CBE7E2] text-[12px] space-y-1">
              <div className="font-semibold text-[#0F6E66]">
                Commercial Playbook (Max {drawer.policy.max_discount_pct}% Discount Cap)
              </div>
              <div className="text-[#141413]">{drawer.policy.offer_playbook}</div>
              <div className="text-[#52524E]">
                Preferred Channel: {drawer.policy.preferred_channel} · Stylist {drawer.preferred_stylist}
              </div>
            </div>

            <h3 className="text-[13px] font-semibold text-[#141413] mt-6 mb-2.5">
              Appointment History ({drawer.visit_history.length} line items)
            </h3>
            <div className="space-y-2">
              {drawer.visit_history.map((v, i) => (
                <div
                  key={i}
                  className="p-3 rounded-md border border-[#E6E5E0] text-[12px] flex items-center justify-between"
                >
                  <div>
                    <div className="font-medium text-[#141413]">{v.service_name}</div>
                    <div className="num text-[11px] text-[#6B6B66]">
                      {v.transaction_ts} · {v.stylist_id} · {v.booking_status}
                    </div>
                  </div>
                  <div className="num font-semibold text-[#141413]">
                    {formatExactINR(v.net_billed_inr)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}