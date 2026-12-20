import { ArrowUpRight, Check, ChevronDown, Menu, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { TenantProfile } from "../api/client";

export type TopSection = "home" | "workspace" | "pilots" | "discovery" | "business-model";

interface NavbarProps {
  section: TopSection;
  onSelectSection: (s: TopSection) => void;
  tenants: TenantProfile[];
  tenantId: string;
  onSelectTenant: (id: string) => void;
  onOpenUpload: () => void;
}

const TOP_LINKS: Array<{ key: TopSection; label: string }> = [
  { key: "home", label: "Home" },
  { key: "workspace", label: "Platform" },
  { key: "pilots", label: "Pilots" },
  { key: "discovery", label: "Research" },
  { key: "business-model", label: "Economics" },
];

export function Navbar({
  section,
  onSelectSection,
  tenants,
  tenantId,
  onSelectTenant,
  onOpenUpload,
}: NavbarProps) {
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  const activeTenant = tenants.find((t) => t.tenant_id === tenantId);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setStudioMenuOpen(false);
      }
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileMenuOpen(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, []);

  return (
    <header className="fixed top-0 left-0 right-0 z-40 pointer-events-none">
      <div
        className={`mx-auto max-w-[1440px] px-4 sm:px-7 flex items-center justify-between gap-3 transition-all duration-300 ${
          scrolled ? "py-2.5" : "py-4"
        }`}
      >
        <button
          onClick={() => {
            onSelectSection("home");
            setMobileMenuOpen(false);
          }}
          className="pointer-events-auto flex items-center px-3 py-1.5 rounded-[2px] border-[1.5px] bg-[#0C0C0C] text-white border-white/30 hover:border-white transition-colors duration-300 cursor-pointer"
          aria-label="Velora Home"
        >
          <span className="block w-[92px] sm:w-[104px] h-[22px] overflow-hidden">
            <img
              src="/brand/velora-wordmark.png"
              alt="Velora"
              className="w-full h-full object-cover object-[50%_47%] scale-[1.12] invert mix-blend-screen select-none"
            />
          </span>
        </button>

        <div className="pointer-events-auto flex items-center gap-2">
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center bg-[#0C0C0C] text-white rounded-[2px] p-0.5 border border-[#2C2C2C]"
          >
            {TOP_LINKS.map((item) => {
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  data-active={active}
                  onClick={() => onSelectSection(item.key)}
                  className="qiqi-nav-item group px-3.5 py-2 text-[10px] font-display uppercase tracking-[0.09em] font-medium cursor-pointer"
                >
                  <span className="qiqi-roll">
                    <span>{item.label}</span>
                    <span aria-hidden="true">{item.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          <div ref={popRef} className="relative">
            <button
              onClick={() => {
                setStudioMenuOpen((v) => !v);
                setMobileMenuOpen(false);
              }}
              className="group flex items-center gap-2 bg-[#0C0C0C] text-white border border-[#2C2C2C] rounded-[2px] px-3 py-2 text-[10px] font-display uppercase tracking-[0.07em] hover:border-white transition-colors cursor-pointer"
            >
              <span className="max-w-[130px] sm:max-w-[170px] truncate font-medium">
                {activeTenant
                  ? `${activeTenant.name.split("·")[0].trim()} — ${activeTenant.city}`
                  : "Select Studio"}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-300 ${
                  studioMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {studioMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-[290px] sm:w-[310px] bg-[#0C0C0C] text-white border border-white/30 rounded-[2px] shadow-2xl overflow-hidden z-50">
                <div className="px-3.5 py-2.5 border-b border-white/20 flex items-center justify-between text-[10px] font-display uppercase tracking-[0.08em] text-white/80">
                  <span>Pilot Workspaces</span>
                  <span className="num">{tenants.length} Studios</span>
                </div>
                <div className="divide-y divide-white/15 max-h-[320px] overflow-y-auto">
                  {tenants.map((t) => {
                    const selected = t.tenant_id === tenantId;
                    return (
                      <button
                        key={t.tenant_id}
                        onClick={() => {
                          onSelectTenant(t.tenant_id);
                          setStudioMenuOpen(false);
                          if (section === "home") onSelectSection("workspace");
                        }}
                        className={`w-full text-left px-3.5 py-2.5 flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                          selected ? "bg-white/12" : "hover:bg-white/6"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-normal text-white truncate">
                            {t.name}
                          </div>
                          <div className="num text-[10px] text-white/75 mt-0.5">
                            {t.city} · {t.chairs} chairs · {t.previous_tool}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                          <span className="num text-[9px] uppercase tracking-[0.06em] px-1.5 py-0.5 border border-white/30 text-white">
                            {t.pilot_status === "converted_paid"
                              ? "Paid"
                              : t.pilot_status === "churned_week_5"
                                ? "Exited"
                                : "Active"}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-white" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => {
                    setStudioMenuOpen(false);
                    onOpenUpload();
                  }}
                  className="w-full px-3.5 py-2.5 border-t border-white/20 flex items-center justify-between text-[10px] font-display uppercase tracking-[0.09em] text-white hover:bg-white hover:text-[#0C0C0C] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Upload className="w-3.5 h-3.5" />
                    Import POS CSV
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <button
            onClick={onOpenUpload}
            className="hidden sm:inline-flex items-center gap-1.5 bg-white text-[#0C0C0C] border-[1.5px] border-[#0C0C0C] rounded-[2px] px-3 py-2 text-[10px] font-display uppercase tracking-[0.09em] font-medium hover:bg-[#0C0C0C] hover:text-white transition-colors duration-300 cursor-pointer"
          >
            <Upload className="w-3 h-3" />
            <span className="qiqi-roll">
              <span>Import CSV</span>
              <span aria-hidden="true">Import CSV</span>
            </span>
          </button>

          <button
            onClick={() => {
              setMobileMenuOpen((v) => !v);
              setStudioMenuOpen(false);
            }}
            aria-label="Toggle Menu"
            className="lg:hidden inline-flex items-center justify-center bg-[#0C0C0C] text-white border border-[#2C2C2C] rounded-[2px] p-2 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden pointer-events-auto mx-4 mt-1 bg-[#0C0C0C] text-white border border-white/25 rounded-[2px] shadow-2xl overflow-hidden">
          <nav className="flex flex-col divide-y divide-white/15">
            {TOP_LINKS.map((item) => {
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    onSelectSection(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`px-5 py-3.5 text-left font-display text-[12px] uppercase tracking-[0.09em] flex items-center justify-between cursor-pointer ${
                    active ? "bg-white text-[#0C0C0C] font-medium" : "text-white hover:bg-white/10"
                  }`}
                >
                  <span>{item.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              );
            })}
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenUpload();
              }}
              className="px-5 py-3.5 text-left font-display text-[12px] uppercase tracking-[0.09em] bg-[#5B21B6] text-white flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Upload className="w-3.5 h-3.5" />
                Import POS CSV
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}