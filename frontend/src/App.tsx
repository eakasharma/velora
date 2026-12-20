import {
  Activity,
  BarChart3,
  CalendarClock,
  Compass,
  MessageSquare,
  TrendingUp,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, type TenantProfile } from "./api/client";
import { Footer } from "./components/Footer";
import { Navbar, type TopSection } from "./components/Navbar";
import { UploadModal } from "./components/UploadModal";
import { BookingsPage } from "./pages/BookingsPage";
import { BusinessModelPage } from "./pages/BusinessModelPage";
import { CampaignsPage } from "./pages/CampaignsPage";
import { CompetitorsPage } from "./pages/CompetitorsPage";
import { CustomersPage } from "./pages/CustomersPage";
import { DiscoveryPage } from "./pages/DiscoveryPage";
import { ForecastPage } from "./pages/ForecastPage";
import { HeroLanding } from "./pages/HeroLanding";
import { OverviewPage } from "./pages/OverviewPage";
import { PilotsPage } from "./pages/PilotsPage";
import { RetentionPage } from "./pages/RetentionPage";

type WorkspaceTab =
  | "overview"
  | "bookings"
  | "customers"
  | "retention"
  | "forecast"
  | "campaigns"
  | "competitors";

const WORKSPACE_TABS: Array<{ key: WorkspaceTab; label: string; icon: typeof BarChart3 }> = [
  { key: "overview", label: "Revenue & CM-PACH", icon: BarChart3 },
  { key: "bookings", label: "Booking Matrix", icon: CalendarClock },
  { key: "customers", label: "Customers & CLV", icon: Users },
  { key: "retention", label: "Retention Queue", icon: Activity },
  { key: "forecast", label: "Demand Forecast", icon: TrendingUp },
  { key: "campaigns", label: "Campaign Studio", icon: MessageSquare },
  { key: "competitors", label: "Catchment Parity", icon: Compass },
];

export default function App() {
  const [tenants, setTenants] = useState<TenantProfile[]>([]);
  const [tenantId, setTenantId] = useState("pilot-01-gurugram");
  const [section, setSection] = useState<TopSection>("home");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("overview");
  const [uploadOpen, setUploadOpen] = useState(false);

  async function refreshTenants(selectId?: string) {
    const res = await apiGet<{ tenants: TenantProfile[] }>("/api/tenants");
    setTenants(res.tenants);
    if (selectId) {
      setTenantId(selectId);
      setSection("workspace");
      setWorkspaceTab("overview");
    } else if (res.tenants.length > 0 && !res.tenants.some((t) => t.tenant_id === tenantId)) {
      setTenantId(res.tenants[0].tenant_id);
    }
  }

  useEffect(() => {
    refreshTenants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function navigateSection(next: TopSection) {
    setSection(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#281459] text-[#0C0C0C]">
      <Navbar
        section={section}
        onSelectSection={navigateSection}
        tenants={tenants}
        tenantId={tenantId}
        onSelectTenant={(id) => setTenantId(id)}
        onOpenUpload={() => setUploadOpen(true)}
      />

      <main className="flex-1">
        {section === "home" ? (
          <HeroLanding
            onEnterWorkspace={(id) => {
              if (id) setTenantId(id);
              setWorkspaceTab("overview");
              navigateSection("workspace");
            }}
            onNavigate={navigateSection}
            onOpenUpload={() => setUploadOpen(true)}
          />
        ) : (
          <div className="linus-frame min-h-[calc(100vh-80px)] pt-22 pb-16 px-3 sm:px-6 lg:px-8">
            <div className="max-w-[1380px] mx-auto space-y-4">
              {section === "workspace" && (
                <div className="bg-[#0B2534]/75 backdrop-blur-xl border border-white/12 rounded-[8px] p-1.5 flex items-center gap-1 overflow-x-auto">
                  {WORKSPACE_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = workspaceTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        onClick={() => setWorkspaceTab(tab.key)}
                        className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-[6px] text-[12px] font-medium transition-all cursor-pointer ${
                          active
                            ? "bg-white text-[#0E2E3F] shadow-xs"
                            : "text-white/75 hover:text-white hover:bg-white/10"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="linus-sheet p-5 sm:p-8 lg:p-10">
                {section === "workspace" && workspaceTab === "overview" && (
                  <OverviewPage tenantId={tenantId} />
                )}
                {section === "workspace" && workspaceTab === "bookings" && (
                  <BookingsPage tenantId={tenantId} />
                )}
                {section === "workspace" && workspaceTab === "customers" && (
                  <CustomersPage tenantId={tenantId} />
                )}
                {section === "workspace" && workspaceTab === "retention" && (
                  <RetentionPage tenantId={tenantId} />
                )}
                {section === "workspace" && workspaceTab === "forecast" && (
                  <ForecastPage tenantId={tenantId} />
                )}
                {section === "workspace" && workspaceTab === "campaigns" && (
                  <CampaignsPage tenantId={tenantId} />
                )}
                {section === "workspace" && workspaceTab === "competitors" && (
                  <CompetitorsPage tenantId={tenantId} />
                )}
                {section === "pilots" && (
                  <PilotsPage
                    onOpenTenant={(id) => {
                      setTenantId(id);
                      setWorkspaceTab("overview");
                      navigateSection("workspace");
                    }}
                  />
                )}
                {section === "discovery" && <DiscoveryPage />}
                {section === "business-model" && <BusinessModelPage />}
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer onSelectSection={navigateSection} onOpenUpload={() => setUploadOpen(true)} />

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={(newId) => refreshTenants(newId)}
      />
    </div>
  );
}