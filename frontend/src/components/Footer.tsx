import { ArrowRight, ArrowUpRight, Check, Loader2 } from "lucide-react";
import { useState, type SyntheticEvent } from "react";
import type { TopSection } from "./Navbar";

interface FooterProps {
  onSelectSection: (s: TopSection) => void;
  onOpenUpload: () => void;
}

type SubmitState = "idle" | "submitting" | "success" | "error";

interface WaitlistResponse {
  status?: string;
  message?: string;
  detail?: string | Array<{ msg?: string }>;
}

export function Footer({ onSelectSection, onOpenUpload }: FooterProps) {
  const [email, setEmail] = useState("");
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [feedback, setFeedback] = useState("");

  async function handleWaitlist(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || submitState === "submitting") return;

    setSubmitState("submitting");
    setFeedback("");

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, source: "footer" }),
      });

      const data = (await res.json().catch(() => ({}))) as WaitlistResponse;
      if (!res.ok) {
        const detailMsg = Array.isArray(data.detail)
          ? data.detail[0]?.msg
          : typeof data.detail === "string"
            ? data.detail
            : undefined;
        setSubmitState("error");
        setFeedback(
          detailMsg ??
            (res.status === 422
              ? "Please enter a valid email address."
              : `Server error (HTTP ${res.status}). Please try again.`),
        );
        return;
      }

      setSubmitState("success");
      setFeedback(data.message ?? "Request received. We will reach out with onboarding details.");
      setEmail("");
    } catch {
      setSubmitState("error");
      setFeedback("Unable to reach server. Please try again.");
    }
  }

  const navRows: Array<{ label: string; action: () => void }> = [
    { label: "Home", action: () => onSelectSection("home") },
    { label: "Platform Workspace", action: () => onSelectSection("workspace") },
    { label: "Pilot Cohort", action: () => onSelectSection("pilots") },
    { label: "Field Research", action: () => onSelectSection("discovery") },
    { label: "Unit Economics", action: () => onSelectSection("business-model") },
    { label: "Import POS Export", action: onOpenUpload },
  ];

  const companyRows: Array<{ label: string; action: () => void }> = [
    { label: "Pricing & Plans", action: () => onSelectSection("business-model") },
    { label: "Market Benchmark", action: () => onSelectSection("discovery") },
    { label: "Pilot Outcomes", action: () => onSelectSection("pilots") },
    { label: "Contact Support", action: () => (window.location.href = "mailto:helpdesk.velora@gmail.com") },
  ];

  return (
    <footer className="bg-[#0C0C0C] text-white border-t border-dashed border-white/30">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 pt-14 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          <div className="flex flex-col justify-between gap-12">
            <div>
              <h3 className="text-[11px] font-display uppercase tracking-[0.1em] text-white border-b border-dashed border-white/30 pb-3 mb-5">
                Navigate
              </h3>
              <ul className="flex flex-col">
                {navRows.map((row) => (
                  <li
                    key={row.label}
                    className="-mt-px border border-dashed border-white/30 transition-colors duration-200 hover:border-white hover:z-10 relative"
                  >
                    <button
                      onClick={() => {
                        row.action();
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="group w-full px-4 py-3.5 flex items-center justify-between text-left text-[11px] font-display uppercase tracking-[0.08em] text-white cursor-pointer"
                    >
                      <span className="qiqi-roll">
                        <span>{row.label}</span>
                        <span aria-hidden="true">{row.label}</span>
                      </span>
                      <ArrowUpRight className="w-4 h-4 opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-300" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-display uppercase tracking-[0.1em] text-white border-b border-dashed border-white/30 pb-3 mb-5">
                Request Cohort Access
              </h3>
              <form onSubmit={handleWaitlist} className="relative flex items-center">
                <input
                  type="email"
                  required
                  disabled={submitState === "submitting"}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (submitState !== "idle") {
                      setSubmitState("idle");
                      setFeedback("");
                    }
                  }}
                  placeholder="ENTER YOUR EMAIL"
                  className="w-full bg-transparent border-b border-white/40 focus:border-white py-3 pr-12 text-[12px] tracking-[0.06em] text-white placeholder:text-white/60 focus:outline-none transition-colors disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={submitState === "submitting"}
                  aria-label="Submit email"
                  className="absolute right-0 top-1/2 -translate-y-1/2 p-2 text-white cursor-pointer disabled:opacity-50"
                >
                  {submitState === "submitting" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : submitState === "success" ? (
                    <Check className="w-4 h-4 text-[#C4B5FD]" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                </button>
              </form>
              {feedback && (
                <p
                  className={`text-[11.5px] mt-2 ${
                    submitState === "error" ? "text-[#FCA5A5]" : "text-[#DDD6FE]"
                  }`}
                >
                  {feedback}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-12">
            <div>
              <h3 className="text-[11px] font-display uppercase tracking-[0.1em] text-white border-b border-dashed border-white/30 pb-3 mb-5">
                Company
              </h3>
              <ul className="flex flex-col">
                {companyRows.map((row) => (
                  <li
                    key={row.label}
                    className="-mt-px border border-dashed border-white/30 transition-colors duration-200 hover:border-white hover:z-10 relative"
                  >
                    <button
                      onClick={() => {
                        row.action();
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="group w-full px-4 py-3.5 flex items-center justify-between text-left text-[11px] font-display uppercase tracking-[0.08em] text-white cursor-pointer"
                    >
                      <span className="qiqi-roll">
                        <span>{row.label}</span>
                        <span aria-hidden="true">{row.label}</span>
                      </span>
                      <ArrowUpRight className="w-4 h-4 opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-300" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2">
              <div className="border-b border-dashed border-white/30 pb-6 flex justify-start">
                <div className="w-[210px] sm:w-[250px] aspect-square overflow-hidden">
                  <img
                    src="/brand/velora-emblem.png"
                    alt="Velora by Eaka Sharma"
                    className="w-full h-full object-cover object-[50%_46%] scale-[1.35] invert mix-blend-screen select-none"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-[10px] font-display uppercase tracking-[0.08em] text-white/80">
                <span>© 2026 Velora</span>
                <span>Gurugram · Pune · Bengaluru · Jaipur · Lucknow</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}