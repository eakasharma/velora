export interface TenantProfile {
  tenant_id: string;
  name: string;
  city: string;
  locality: string;
  city_tier: string;
  format: string;
  chairs: number;
  weekly_off: string;
  gst_registered: boolean;
  monthly_fixed_cost_inr: number;
  pilot_start: string;
  pilot_end: string;
  pilot_status: string;
  converted_plan: string | null;
  pilot_weeks_active: number;
  wao_sessions_per_week: number;
  sus_score: number;
  onboarding_minutes: number;
  previous_tool: string;
  owner_feedback: string[];
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export function formatINR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

export function formatExactINR(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}₹${Math.abs(Math.round(value)).toLocaleString("en-IN")}`;
}

export function formatSigned(value: number, suffix = ""): string {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value}${suffix}`;
}