import { ArrowRight, ArrowUpRight, Pause, Play, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiGet, formatExactINR } from "../api/client";
import type { TopSection } from "../components/Navbar";

interface HeroLandingProps {
  onEnterWorkspace: (tenantId?: string) => void;
  onNavigate: (section: TopSection) => void;
  onOpenUpload: () => void;
}

interface PilotSummaryPayload {
  summary: {
    total_pilot_salons: number;
    converted_paid_count: number;
    mean_sus_score: number;
    initial_committed_mrr_inr: number;
  };
  salons: Array<{
    tenant_id: string;
    name: string;
    city: string;
    chairs: number;
    previous_tool: string;
    pilot_status: string;
    rev_lift_pct: number;
    offpeak_util_baseline_pct: number;
    offpeak_util_pilot_pct: number;
    offpeak_util_delta_pp: number;
    first_rebook_cancel_delta_pp: number;
    sus_score: number;
  }>;
}

interface DiscoverySummaryPayload {
  summary: {
    total_interviews: number;
    cities_covered: number;
    open_to_pilot_pct: number;
  };
  van_westendorp_saas_wtp: {
    acceptable_range_inr: [number, number];
  };
}

const STATEMENT_WORDS =
  "Built for independent Indian salons running 3 to 6 chairs. Plug in your existing billing export, uncover which hours lose rent, stop first-visit rebooks from cancelling, and cut WhatsApp spend by seven times.".split(
    " ",
  );

const FALLBACK_STUDIOS = [
  {
    tenant_id: "pilot-01-gurugram",
    name: "Pilot Studio 01 · Gurugram",
    city: "Gurugram",
    chairs: 5,
    previous_tool: "Zenoti",
    pilot_status: "converted_paid",
    rev_lift_pct: 19.4,
    offpeak_util_baseline_pct: 16.4,
    offpeak_util_pilot_pct: 30.4,
    offpeak_util_delta_pp: 14.0,
    first_rebook_cancel_delta_pp: -37.6,
    sus_score: 84.0,
  },
  {
    tenant_id: "pilot-02-pune",
    name: "Pilot Studio 02 · Pune",
    city: "Pune",
    chairs: 4,
    previous_tool: "MioSalon",
    pilot_status: "converted_paid",
    rev_lift_pct: 21.8,
    offpeak_util_baseline_pct: 18.2,
    offpeak_util_pilot_pct: 29.8,
    offpeak_util_delta_pp: 11.6,
    first_rebook_cancel_delta_pp: -32.4,
    sus_score: 81.5,
  },
  {
    tenant_id: "pilot-03-bengaluru",
    name: "Pilot Studio 03 · Bengaluru",
    city: "Bengaluru",
    chairs: 6,
    previous_tool: "Fresha",
    pilot_status: "converted_paid",
    rev_lift_pct: 18.2,
    offpeak_util_baseline_pct: 19.5,
    offpeak_util_pilot_pct: 31.1,
    offpeak_util_delta_pp: 11.6,
    first_rebook_cancel_delta_pp: -29.8,
    sus_score: 79.0,
  },
];

export function HeroLanding({
  onEnterWorkspace,
  onNavigate,
  onOpenUpload,
}: HeroLandingProps) {
  const [pilots, setPilots] = useState<PilotSummaryPayload | null>(null);
  const [discovery, setDiscovery] = useState<DiscoverySummaryPayload | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const watermarkRef = useRef<HTMLDivElement | null>(null);
  const stageCardRef = useRef<HTMLDivElement | null>(null);
  const statementRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [cardsVisible, setCardsVisible] = useState(false);
  const pillarsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiGet<PilotSummaryPayload>("/api/venture/pilots").then(setPilots);
    apiGet<DiscoverySummaryPayload>("/api/venture/discovery").then(setDiscovery);
  }, []);

  const showcaseStudios = pilots?.salons.slice(0, 3) ?? FALLBACK_STUDIOS;
  const activeStudio = showcaseStudios[activeIdx % showcaseStudios.length];

  // Auto-cycle live studio telemetry card every 5.5s
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % showcaseStudios.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [paused, showcaseStudios.length]);

  // Smooth rAF-lerped scroll motion for watermark parallax + manifesto word illumination
  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let running = false;
    let targetY = 0;
    let currentY = 0;
    let targetReveal = prefersReduced ? 1 : 0;
    let currentReveal = targetReveal;

    function measure() {
      targetY = Math.min(window.scrollY, 900);
      if (statementRef.current) {
        const rect = statementRef.current.getBoundingClientRect();
        const vh = window.innerHeight || 850;
        const start = vh * 0.9;
        const end = vh * 0.24;
        targetReveal = prefersReduced
          ? 1
          : Math.min(Math.max((start - rect.top) / Math.max(start - end, 1), 0), 1);
      }
    }

    function paint() {
      if (!prefersReduced) {
        if (watermarkRef.current) {
          const shift = -(currentY * 0.14);
          watermarkRef.current.style.transform = `translate3d(0, ${shift}px, 0)`;
        }
        if (stageCardRef.current && window.innerWidth >= 1024) {
          const lift = -(currentY * 0.045);
          stageCardRef.current.style.transform = `translate3d(0, ${lift}px, 0)`;
        } else if (stageCardRef.current) {
          stageCardRef.current.style.transform = "";
        }
      }

      const total = STATEMENT_WORDS.length;
      for (let i = 0; i < total; i += 1) {
        const el = wordRefs.current[i];
        if (!el) continue;
        const lit = currentReveal >= i / total;
        el.style.color = lit ? "#FFFFFF" : "rgba(237, 233, 254, 0.34)";
      }
    }

    function step() {
      currentY += (targetY - currentY) * 0.12;
      currentReveal += (targetReveal - currentReveal) * 0.14;
      paint();

      if (Math.abs(targetY - currentY) > 0.3 || Math.abs(targetReveal - currentReveal) > 0.001) {
        rafId = requestAnimationFrame(step);
      } else {
        currentY = targetY;
        currentReveal = targetReveal;
        paint();
        running = false;
      }
    }

    function onScroll() {
      measure();
      if (!running) {
        running = true;
        rafId = requestAnimationFrame(step);
      }
    }

    measure();
    currentY = targetY;
    currentReveal = targetReveal;
    paint();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Scroll-reveal for 3-column capability cards (both mobile & PC)
  useEffect(() => {
    const node = pillarsRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setCardsVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  const convertedCount = pilots?.summary.converted_paid_count ?? 3;
  const totalSalons = pilots?.summary.total_pilot_salons ?? 5;
  const interviewCount = discovery?.summary.total_interviews ?? 28;
  const wtpBand = discovery?.van_westendorp_saas_wtp.acceptable_range_inr ?? [1250, 2900];

  const tickerItems = [
    "POST-SEP 2025 GST 5% NO-ITC CHAIR-HOUR ECONOMICS",
    "META OCT 2026 UTILITY ROUTING · ₹0.115 VS ₹0.8631",
    `${interviewCount} PRIMARY SALON-OWNER INTERVIEWS ACROSS 5 CITIES`,
    `${convertedCount}/${totalSalons} PILOT STUDIOS CONVERTED TO PAID`,
    "ZERO POS MIGRATION · 3-MINUTE CSV OVERLAY",
    "PANCHANG MUHURAT DEMAND MODEL · BAYESIAN CLV",
  ];

  const utilBarWidth = Math.min(Math.round(activeStudio.offpeak_util_pilot_pct * 2.4), 100);
  const baseBarWidth = Math.min(Math.round(activeStudio.offpeak_util_baseline_pct * 2.4), 100);

  return (
    <div className="velora-purple-bg text-white overflow-x-clip">
      {/* Living silk-wave atmospheric layers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        <div
          className="velora-wave-a absolute -top-[18%] -left-[12%] w-[78vw] h-[72vh] rounded-full blur-[90px] opacity-65"
          style={{
            background:
              "radial-gradient(circle, rgba(167, 139, 250, 0.55) 0%, rgba(91, 33, 182, 0.15) 55%, rgba(0,0,0,0) 75%)",
          }}
        />
        <div
          className="velora-wave-b absolute top-[26%] -right-[14%] w-[74vw] h-[74vh] rounded-full blur-[100px] opacity-70"
          style={{
            background:
              "radial-gradient(circle, rgba(19, 8, 52, 0.85) 0%, rgba(76, 29, 149, 0.25) 55%, rgba(0,0,0,0) 78%)",
          }}
        />
      </div>

      {/* HERO STAGE */}
      <section className="relative z-10 min-h-[92vh] lg:min-h-screen flex flex-col justify-between pt-24 sm:pt-28 pb-10 sm:pb-14 px-4 sm:px-8 max-w-[1440px] mx-auto">
        {/* Oversized parallax display watermark */}
        <div
          ref={watermarkRef}
          className="pointer-events-none absolute inset-x-0 top-14 sm:top-10 overflow-hidden select-none opacity-[0.14] will-change-transform"
          aria-hidden="true"
        >
          <div className="w-[106%] -ml-[3%] aspect-[4.3/1] overflow-hidden">
            <img
              src="/brand/velora-wordmark.png"
              alt=""
              className="w-full h-full object-cover object-[50%_47%] scale-[1.12] invert mix-blend-screen"
            />
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center my-auto pt-4 sm:pt-6">
          {/* Left editorial headline & CTAs */}
          <div className="lg:col-span-7 space-y-6 sm:space-y-8">
            <div className="inline-flex flex-wrap items-center gap-3 text-[11px] font-display uppercase tracking-[0.1em] text-[#EDE9FE] border-b border-white/35 pb-2.5">
              <span>India Salon Commercial Intelligence</span>
              <span className="opacity-50">/</span>
              <span className="num">5 Pilot Studios · {interviewCount} Interviews</span>
            </div>

            <h1 className="font-display font-light text-[clamp(2.65rem,6.5vw,5.7rem)] leading-[0.98] tracking-[-0.03em] text-white">
              <span className="block overflow-hidden pb-1">
                <span className="block hero-line-rise" style={{ animationDelay: "40ms" }}>
                  Turn empty weekday
                </span>
              </span>
              <span className="block overflow-hidden pb-1">
                <span className="block hero-line-rise" style={{ animationDelay: "140ms" }}>
                  chairs into{" "}
                  <span className="font-serif-accent italic font-light text-[#DDD6FE]">
                    compounding
                  </span>
                </span>
              </span>
              <span className="block overflow-hidden pb-1">
                <span className="block hero-line-rise" style={{ animationDelay: "240ms" }}>
                  studio margin.
                </span>
              </span>
            </h1>

            <p
              className="hero-card-enter text-[15px] sm:text-[17px] leading-[1.55] text-white/95 max-w-xl font-light"
              style={{ animationDelay: "320ms" }}
            >
              Plug your existing salon POS export into Velora in three minutes. Uncover post-GST
              chair-hour leaks, cut first-rebook drop-off, and route WhatsApp reminders at 7.5×
              lower message cost.
            </p>

            <div
              className="hero-card-enter flex flex-wrap items-center gap-3 pt-1"
              style={{ animationDelay: "400ms" }}
            >
              <button
                onClick={() => onEnterWorkspace(activeStudio.tenant_id)}
                className="group inline-flex items-center gap-3.5 rounded-full bg-white text-[#161616] border-[1.5px] border-white pl-5 pr-2 py-2 text-[12px] font-display font-medium uppercase tracking-[0.07em] hover:bg-[#0C0C0C] hover:text-white hover:border-white transition-colors duration-300 cursor-pointer"
              >
                <span className="qiqi-roll">
                  <span>Open Live Platform</span>
                  <span aria-hidden="true">Open Live Platform</span>
                </span>
                <span className="w-8 h-8 rounded-full bg-[#5B21B6] text-white flex items-center justify-center transition-transform duration-300 group-hover:rotate-[-45deg]">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </button>

              <button
                onClick={onOpenUpload}
                className="group inline-flex items-center gap-2 rounded-full bg-[#160B36]/65 backdrop-blur-md text-white border-[1.5px] border-white/45 hover:border-white hover:bg-white hover:text-[#161616] px-5 py-3 text-[12px] font-display font-medium uppercase tracking-[0.07em] transition-colors duration-300 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import POS CSV</span>
              </button>
            </div>
          </div>

          {/* Right interactive animated live studio stage */}
          <div
            ref={stageCardRef}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className="lg:col-span-5 hero-card-enter will-change-transform"
            style={{ animationDelay: "260ms" }}
          >
            <div className="bg-[#0C0A16]/90 backdrop-blur-xl border-[1.5px] border-white/35 rounded-[6px] overflow-hidden shadow-2xl">
              {/* Studio switcher bar */}
              <div className="flex items-center justify-between border-b border-white/20 px-4 py-3 gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {showcaseStudios.map((studio, idx) => {
                    const isCurrent = idx === activeIdx % showcaseStudios.length;
                    return (
                      <button
                        key={studio.tenant_id}
                        onClick={() => setActiveIdx(idx)}
                        className={`px-2.5 py-1 rounded-[2px] text-[10px] font-display uppercase tracking-[0.07em] transition-colors shrink-0 cursor-pointer ${
                          isCurrent
                            ? "bg-[#7C3AED] text-white font-medium"
                            : "bg-white/10 text-white/85 hover:bg-white/20"
                        }`}
                      >
                        0{idx + 1} · {studio.city}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? "Resume cycle" : "Pause cycle"}
                  className="w-7 h-7 rounded-full border border-white/30 flex items-center justify-center text-white hover:bg-white hover:text-[#0C0C0C] transition-colors shrink-0 cursor-pointer"
                >
                  {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                </button>
              </div>

              {/* Animated cycle progress bar */}
              <div className="h-[2px] w-full bg-white/15 overflow-hidden">
                {!paused && (
                  <div
                    key={activeStudio.tenant_id}
                    className="h-full bg-[#C4B5FD] animate-bar-grow"
                  />
                )}
              </div>

              {/* Active studio animated data body */}
              <div key={activeStudio.tenant_id} className="p-5 sm:p-6 space-y-5 hero-card-enter">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-display uppercase tracking-[0.08em] text-[#DDD6FE]">
                      {activeStudio.city} · {activeStudio.chairs} Chairs · {activeStudio.previous_tool}
                    </div>
                    <div className="font-display text-[20px] font-normal text-white mt-0.5">
                      {activeStudio.name}
                    </div>
                  </div>
                  <span className="num text-[10px] uppercase tracking-[0.06em] px-2 py-1 rounded-[2px] border border-[#C4B5FD]/50 bg-[#7C3AED]/25 text-white shrink-0">
                    SUS {activeStudio.sus_score}
                  </span>
                </div>

                {/* Big KPI readout */}
                <div className="grid grid-cols-2 gap-3 border-y border-white/20 py-4">
                  <div>
                    <div className="text-[10px] font-display uppercase tracking-[0.07em] text-[#DDD6FE]">
                      Seasonally Adj. Lift
                    </div>
                    <div className="num text-[34px] sm:text-[40px] leading-none text-white mt-1.5">
                      +{activeStudio.rev_lift_pct}%
                    </div>
                  </div>
                  <div className="border-l border-white/20 pl-3.5">
                    <div className="text-[10px] font-display uppercase tracking-[0.07em] text-[#DDD6FE]">
                      1st-Rebook Drop
                    </div>
                    <div className="num text-[34px] sm:text-[40px] leading-none text-[#DDD6FE] mt-1.5">
                      {activeStudio.first_rebook_cancel_delta_pp}
                      <span className="text-[16px]">pp</span>
                    </div>
                  </div>
                </div>

                {/* Animated off-peak chair utilization comparison bars */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-display uppercase tracking-[0.06em]">
                    <span className="text-white">Midweek Off-Peak Fill</span>
                    <span className="num text-[#DDD6FE]">
                      +{activeStudio.offpeak_util_delta_pp} pp
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11px] num">
                    <div className="flex items-center gap-3">
                      <span className="w-16 text-white/80">Baseline</span>
                      <div className="flex-1 h-2 bg-white/15 rounded-[1px] overflow-hidden">
                        <div
                          className="h-full bg-white/55 transition-all duration-700"
                          style={{ width: `${baseBarWidth}%` }}
                        />
                      </div>
                      <span className="w-11 text-right text-white">
                        {activeStudio.offpeak_util_baseline_pct}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="w-16 text-[#DDD6FE]">Pilot</span>
                      <div className="flex-1 h-2 bg-white/15 rounded-[1px] overflow-hidden">
                        <div
                          className="h-full bg-[#A78BFA] transition-all duration-700"
                          style={{ width: `${utilBarWidth}%` }}
                        />
                      </div>
                      <span className="w-11 text-right text-[#DDD6FE]">
                        {activeStudio.offpeak_util_pilot_pct}%
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onEnterWorkspace(activeStudio.tenant_id)}
                  className="group w-full bg-[#7C3AED] hover:bg-white hover:text-[#161616] text-white border border-[#A78BFA]/50 px-4 py-3 rounded-[2px] font-display text-[11px] font-medium uppercase tracking-[0.09em] flex items-center justify-between transition-colors duration-200 cursor-pointer"
                >
                  <span className="qiqi-roll">
                    <span>Inspect {activeStudio.city} Workspace</span>
                    <span aria-hidden="true">Inspect {activeStudio.city} Workspace</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 4-column summary strip (responsive on mobile & desktop) */}
        <div className="relative z-10 mt-10 sm:mt-12 grid grid-cols-2 lg:grid-cols-4 border-[1.5px] border-white/30 bg-[#140A2E]/65 backdrop-blur-md divide-y sm:divide-y-0 sm:divide-x divide-white/25 rounded-[4px] overflow-hidden">
          {[
            { label: "Top Chair Yield", value: "₹2,890 / hr", sub: "Post-GST CM-PACH" },
            { label: "WhatsApp Arbitrage", value: "7.5× cheaper", sub: "₹0.115 Utility SOP" },
            {
              label: "Pilot Conversion",
              value: `${convertedCount} / ${totalSalons} Paid`,
              sub: `Mean SUS ${pilots?.summary.mean_sus_score ?? 73.7}`,
            },
            {
              label: "Owner WTP Band",
              value: `${formatExactINR(wtpBand[0])}–${formatExactINR(wtpBand[1])}`,
              sub: `n = ${interviewCount} Interviews`,
            },
          ].map((stat) => (
            <div key={stat.label} className="p-4 sm:p-5">
              <div className="text-[10px] font-display uppercase tracking-[0.08em] text-[#DDD6FE]">
                {stat.label}
              </div>
              <div className="num text-[18px] sm:text-[22px] font-normal text-white mt-1">
                {stat.value}
              </div>
              <div className="text-[11px] text-white/85 mt-0.5">{stat.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Continuous kinetic marquee */}
      <div className="relative z-10 bg-[#0C0C0C] text-white py-3.5 overflow-hidden border-y border-white/25">
        <div className="animate-velora-marquee">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center shrink-0">
              {tickerItems.map((item) => (
                <span
                  key={`${dup}-${item}`}
                  className="num text-[11px] uppercase tracking-[0.11em] text-white px-6 sm:px-8 flex items-center gap-6 sm:gap-8"
                >
                  <span>{item}</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA]" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Scroll-illuminated statement directly on purple silk canvas */}
      <section className="relative z-10 px-4 sm:px-10 pt-16 sm:pt-24 pb-16 sm:pb-24 max-w-[1440px] mx-auto">
        <div
          ref={statementRef}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-start"
        >
          <div className="lg:col-span-2 flex justify-start">
            <div className="w-[132px] sm:w-[152px] aspect-square overflow-hidden">
              <img
                src="/brand/velora-emblem.png"
                alt="Velora by Eaka Sharma"
                className="w-full h-full object-cover object-[50%_46%] scale-[1.35] invert mix-blend-screen select-none"
              />
            </div>
          </div>
          <p className="lg:col-span-10 font-display font-light text-[clamp(1.45rem,3.3vw,3.1rem)] leading-[1.16] tracking-[-0.02em]">
            {STATEMENT_WORDS.map((word, idx) => (
              <span
                key={idx}
                ref={(el) => {
                  wordRefs.current[idx] = el;
                }}
                className="inline-block mr-[0.26em] transition-colors duration-200"
                style={{ color: "rgba(237, 233, 254, 0.34)" }}
              >
                {word}
              </span>
            ))}
          </p>
        </div>

        {/* Floating architectural white sheet */}
        <div
          ref={pillarsRef}
          className="mt-16 sm:mt-20 bg-white text-[#161616] border-[1.5px] border-[#0C0C0C] rounded-[6px] overflow-hidden shadow-2xl"
        >
          <div className="px-5 sm:px-10 py-8 sm:py-12 border-b-[1.5px] border-[#161616]">
            <h2 className="font-display font-light text-[clamp(1.85rem,4.2vw,3.6rem)] leading-[1.06] tracking-[-0.025em] text-[#161616] max-w-4xl">
              We don&apos;t replace your POS.{" "}
              <span className="text-[#5B21B6] font-normal">We make it pay.</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y-[1.5px] md:divide-y-0 md:divide-x-[1.5px] divide-[#161616]">
            {[
              {
                num: "01",
                title: "Chair-Hour Margin",
                copy: "Ranks every treatment by net contribution per chair-hour after stylist commissions and 18% unrecoverable input GST.",
                stat: "9 SKUs · SAC 999721–23",
                action: () => onEnterWorkspace(),
                cta: "View Margins",
              },
              {
                num: "02",
                title: "Retention & WhatsApp",
                copy: "Scores every client's revisit likelihood, cuts first-rebook drop-off with Utility reminders, and caps promotional discounts.",
                stat: "7.5× Message Cost Cut",
                action: () => onEnterWorkspace(),
                cta: "Open Studio",
              },
              {
                num: "03",
                title: "Panchang Demand Model",
                copy: "Forecasts 14-day chair load around weekly closures, Karwa Chauth, Diwali, and wedding muhurat windows.",
                stat: "MASE Verified",
                action: () => onNavigate("pilots"),
                cta: "Inspect Pilots",
              },
            ].map((item, idx) => (
              <div
                key={item.num}
                className={`p-6 sm:p-8 flex flex-col justify-between gap-7 transition-all duration-700 ${
                  cardsVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
                }`}
                style={{ transitionDelay: `${idx * 110}ms` }}
              >
                <div>
                  <div className="flex items-center justify-between num text-[11px] uppercase tracking-[0.08em] text-[#5B21B6] font-medium">
                    <span>{item.num}</span>
                    <span>{item.stat}</span>
                  </div>
                  <h3 className="font-display font-normal text-[22px] sm:text-[25px] leading-tight text-[#161616] mt-4">
                    {item.title}
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#161616] mt-3">{item.copy}</p>
                </div>
                <button
                  onClick={item.action}
                  className="group w-fit inline-flex items-center gap-2 font-display font-medium uppercase text-[11px] tracking-[0.1em] text-[#5B21B6] border-b-[1.5px] border-[#5B21B6] pb-1 cursor-pointer"
                >
                  <span className="qiqi-roll">
                    <span>{item.cta}</span>
                    <span aria-hidden="true">{item.cta}</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Kinetic action rows */}
          <div className="border-t-[1.5px] border-[#161616] divide-y-[1.5px] divide-[#161616]">
            {[
              {
                index: "01",
                title: "Launch Multi-Salon Workspace",
                meta: "5 Pilot Studios · 7 Modules",
                action: () => onEnterWorkspace(),
              },
              {
                index: "02",
                title: "Review 60-Day Pilot Cohort",
                meta: "Conversion, Usability & Owner Notes",
                action: () => onNavigate("pilots"),
              },
              {
                index: "03",
                title: "Explore Field Research & SaaS Benchmark",
                meta: `${interviewCount} Owner Interviews · 8 Competitors`,
                action: () => onNavigate("discovery"),
              },
              {
                index: "04",
                title: "Import a Salon POS Export (.CSV)",
                meta: "Instant Validation & Margin Audit",
                action: onOpenUpload,
              },
            ].map((row) => (
              <button
                key={row.index}
                onClick={row.action}
                className="group w-full px-5 sm:px-10 py-5 flex flex-wrap items-center justify-between gap-4 text-left hover:bg-[#161616] hover:text-white transition-colors duration-200 cursor-pointer"
              >
                <div className="flex items-baseline gap-4 sm:gap-7">
                  <span className="num text-[12px] font-medium text-[#5B21B6] group-hover:text-[#C4B5FD]">
                    {row.index}
                  </span>
                  <span className="font-display font-normal text-[clamp(1.1rem,2.4vw,1.9rem)] leading-tight tracking-[-0.02em]">
                    {row.title}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="num text-[11px] uppercase tracking-[0.06em] hidden md:inline">
                    {row.meta}
                  </span>
                  <ArrowUpRight className="w-5 h-5 shrink-0" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}