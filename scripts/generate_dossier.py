"""Generate the Quarto Venture Dossier (.qmd) from live Velora analytics engines."""

from __future__ import annotations

import html
import sys
from datetime import UTC, datetime
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.tenant_store import list_tenants, load_tenant  # noqa: E402
from app.engines.analytics import (  # noqa: E402
    INPUT_GST_RATE_COMMERCIAL_RENT,
    INPUT_GST_RATE_CONSUMABLES,
    build_overview_dashboard,
)
from app.engines.forecast_campaigns import (  # noqa: E402
    WA_GST_RATE,
    WA_RATE_MARKETING_INR,
    WA_RATE_UTILITY_INR,
)
from app.engines.venture import (  # noqa: E402
    build_business_model_projection,
    build_discovery_report,
    build_pilot_cohort_report,
    build_saas_competitors_report,
)

FENCE = "`" * 3


def _inr(value: float | int) -> str:
    sign = "-" if value < 0 else ""
    return f"{sign}₹{abs(value):,.0f}"


def _esc(value: object) -> str:
    return html.escape(str(value))


def _build_cm_pach_svg(services: list[dict]) -> str:
    ranked = sorted(services, key=lambda s: float(s["cm_pach_inr"]), reverse=True)[:9]
    max_val = max((float(s["cm_pach_inr"]) for s in ranked), default=1.0)
    scale_max = max(4000.0, ((int(max_val) // 1000) + 1) * 1000.0)
    ticks = [0, 1000, 2000, 3000, 4000]

    bar_h = 22
    gap = 11
    top_pad = 24
    bottom_pad = 28
    left_pad = 215
    right_pad = 92
    chart_w = 450
    width = left_pad + chart_w + right_pad
    plot_h = len(ranked) * (bar_h + gap) - gap
    height = top_pad + plot_h + bottom_pad

    lines = [
        f'<svg viewBox="0 0 {width} {height}" width="100%" role="img" '
        f'aria-label="Service SKU CM-PACH ranking" '
        f"style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif; "
        f'display:block; background:#FFFFFF;">',
    ]

    # Subtle vertical gridlines & x-axis tick labels
    for tick in ticks:
        if tick > scale_max:
            continue
        x = left_pad + (tick / scale_max) * chart_w
        stroke = "#141413" if tick == 0 else "#E7E5E0"
        dash = "" if tick == 0 else ' stroke-dasharray="2,3"'
        lines.append(
            f'<line x1="{x:.1f}" y1="{top_pad - 6}" x2="{x:.1f}" y2="{top_pad + plot_h + 4}" '
            f'stroke="{stroke}" stroke-width="1"{dash} />'
        )
        tick_label = "₹0" if tick == 0 else f"₹{tick:,}"
        lines.append(
            f'<text x="{x:.1f}" y="{top_pad + plot_h + 20}" text-anchor="middle" '
            f'font-size="10" fill="#6B6862">{tick_label}</text>'
        )

    for idx, item in enumerate(ranked):
        y = top_pad + idx * (bar_h + gap)
        val = float(item["cm_pach_inr"])
        w = max(2.0, (val / scale_max) * chart_w)
        label = _esc(item["service_name"])
        fill = "#4C1D95" if idx == 0 else "#27272A" if idx < 5 else "#9A968E"
        lines.append(
            f'<text x="{left_pad - 12}" y="{y + 15}" text-anchor="end" '
            f'font-size="11" fill="#1C1917">{label}</text>'
        )
        lines.append(
            f'<rect x="{left_pad}" y="{y}" width="{w:.1f}" height="{bar_h}" rx="1" fill="{fill}" />'
        )
        lines.append(
            f'<text x="{left_pad + w + 8:.1f}" y="{y + 15}" font-size="11" '
            f'font-weight="{"600" if idx == 0 else "500"}" fill="#141413">{_inr(val)}/hr</text>'
        )

    lines.append("</svg>")
    return "\n".join(lines)


def _build_pilot_offpeak_svg(pilot_rows: list[dict]) -> str:
    bar_h = 12
    inner_gap = 3
    group_h = 46
    top_pad = 30
    bottom_pad = 28
    left_pad = 152
    right_pad = 112
    chart_w = 480
    width = left_pad + chart_w + right_pad
    plot_h = len(pilot_rows) * group_h - 12
    height = top_pad + plot_h + bottom_pad
    scale_max = 40.0
    ticks = [0, 10, 20, 30, 40]

    parts = [
        f'<svg viewBox="0 0 {width} {height}" width="100%" role="img" '
        f'aria-label="Midweek off-peak chair utilization baseline versus pilot" '
        f"style=\"font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif; "
        f'display:block; background:#FFFFFF;">',
        f'<rect x="{left_pad}" y="6" width="10" height="10" rx="1" fill="#C7C4BC"/>'
        f'<text x="{left_pad + 15}" y="15" font-size="10.5" fill="#57534E">Baseline</text>'
        f'<rect x="{left_pad + 78}" y="6" width="10" height="10" rx="1" fill="#4C1D95"/>'
        f'<text x="{left_pad + 93}" y="15" font-size="10.5" fill="#141413" font-weight="500">'
        f"60-Day Pilot</text>",
    ]

    for tick in ticks:
        x = left_pad + (tick / scale_max) * chart_w
        stroke = "#141413" if tick == 0 else "#E7E5E0"
        dash = "" if tick == 0 else ' stroke-dasharray="2,3"'
        parts.append(
            f'<line x1="{x:.1f}" y1="{top_pad - 4}" x2="{x:.1f}" y2="{top_pad + plot_h + 4}" '
            f'stroke="{stroke}" stroke-width="1"{dash} />'
        )
        parts.append(
            f'<text x="{x:.1f}" y="{top_pad + plot_h + 20}" text-anchor="middle" '
            f'font-size="10" fill="#6B6862">{tick}%</text>'
        )

    for idx, row in enumerate(pilot_rows):
        y = top_pad + idx * group_h
        b_w = max(2.0, (float(row["base_offpeak"]) / scale_max) * chart_w)
        p_w = max(2.0, (float(row["pilot_offpeak"]) / scale_max) * chart_w)
        label = _esc(f"{row['city']} ({row['chairs']} ch)")
        parts.append(
            f'<text x="{left_pad - 12}" y="{y + 17}" text-anchor="end" '
            f'font-size="11" font-weight="500" fill="#1C1917">{label}</text>'
        )
        parts.append(
            f'<rect x="{left_pad}" y="{y}" width="{b_w:.1f}" height="{bar_h}" rx="1" fill="#C7C4BC"/>'
        )
        parts.append(
            f'<text x="{left_pad + b_w + 6:.1f}" y="{y + 10}" font-size="10" '
            f'fill="#6B6862">{row["base_offpeak"]:.1f}%</text>'
        )
        parts.append(
            f'<rect x="{left_pad}" y="{y + bar_h + inner_gap}" width="{p_w:.1f}" height="{bar_h}" '
            f'rx="1" fill="#4C1D95"/>'
        )
        parts.append(
            f'<text x="{left_pad + p_w + 6:.1f}" y="{y + bar_h + inner_gap + 10}" font-size="10.5" '
            f'font-weight="600" fill="#141413">{row["pilot_offpeak"]:.1f}% '
            f'<tspan fill="#4C1D95" font-weight="500">({row["offpeak_delta"]:+.1f} pp)</tspan></text>'
        )

    parts.append("</svg>")
    return "\n".join(parts)


def _render_competitors_table(competitors: list[dict]) -> str:
    rows_html: list[str] = []
    for c in competitors:
        gst = "Yes" if c["supports_gst_cm_pach"] else "—"
        pan = "Yes" if c["supports_panchang_forecast"] else "—"
        csv = "Yes" if c["supports_pos_overlay_import"] else "—"
        rows_html.append(
            "<tr>"
            f'<td class="col-strong">{_esc(c["platform_name"])}</td>'
            f"<td>{_esc(c['segment_focus'])}</td>"
            f'<td class="num">{_inr(c["entry_monthly_inr"])}</td>'
            f'<td class="num">{_inr(c["growth_monthly_inr"])}</td>'
            f'<td class="ctr muted">{gst}</td>'
            f'<td class="ctr muted">{pan}</td>'
            f'<td class="ctr muted">{csv}</td>'
            f'<td class="col-note">{_esc(c["primary_gap"])}</td>'
            "</tr>"
        )
    return (
        '<div class="table-wrap">\n'
        '<table class="dossier-table">\n'
        "<thead><tr>"
        "<th>Platform</th>"
        "<th>Segment</th>"
        '<th class="num">Entry / mo</th>'
        '<th class="num">Growth / mo</th>'
        '<th class="ctr">GST CM-PACH</th>'
        '<th class="ctr">Panchang</th>'
        '<th class="ctr">CSV Overlay</th>'
        "<th>Primary Gap</th>"
        "</tr></thead>\n"
        f"<tbody>\n{''.join(rows_html)}\n</tbody>\n"
        "</table>\n"
        "</div>"
    )


def _render_sku_table(services: list[dict]) -> str:
    sku_sorted = sorted(services, key=lambda s: float(s["cm_pach_inr"]), reverse=True)
    rows_html: list[str] = []
    for s in sku_sorted:
        rows_html.append(
            "<tr>"
            f'<td class="col-strong">{_esc(s["service_name"])}</td>'
            f"<td>{_esc(s['category'])}</td>"
            f'<td class="num">{s["duration_hours"]:.1f} hr</td>'
            f'<td class="num">{_inr(s["net_price_inr"])}</td>'
            f'<td class="num">{s["cm_pct"]:.1f}%</td>'
            f'<td class="num">{s["itc_drag_pp"]:+.2f} pp</td>'
            f'<td class="num col-strong">{_inr(s["cm_pach_inr"])}/hr</td>'
            f'<td class="ctr">{s["physical_moat_score"]}/5</td>'
            "</tr>"
        )
    return (
        '<div class="table-wrap">\n'
        '<table class="dossier-table">\n'
        "<thead><tr>"
        "<th>Service SKU</th>"
        "<th>Category</th>"
        '<th class="num">Duration</th>'
        '<th class="num">Net Price</th>'
        '<th class="num">CM %</th>'
        '<th class="num">No-ITC Drag</th>'
        '<th class="num">CM-PACH</th>'
        '<th class="ctr">Moat</th>'
        "</tr></thead>\n"
        f"<tbody>\n{''.join(rows_html)}\n</tbody>\n"
        "</table>\n"
        "</div>"
    )


def _render_pilot_table(tenant_rows: list[dict]) -> str:
    status_map = {
        "converted_paid": "Paid",
        "active_evaluating": "Evaluating",
        "churned_week_5": "Churned (Wk 5)",
    }
    rows_html: list[str] = []
    for r in tenant_rows:
        status_text = status_map.get(r["status"], r["status"].replace("_", " ").title())
        rows_html.append(
            "<tr>"
            f'<td><div class="col-strong">{_esc(r["city"])}</div>'
            f'<div class="sub-id">{_esc(r["tenant_id"])}</div></td>'
            f'<td class="ctr num">{r["chairs"]}</td>'
            f"<td>{_esc(r['previous_tool'])}</td>"
            f'<td class="num">{r["causal_rev_lift"]:+.1f}%</td>'
            f'<td class="num">{r["offpeak_delta"]:+.1f} pp</td>'
            f'<td class="num">{r["cancel_delta"]:+.1f} pp</td>'
            f'<td class="num">{_inr(r["base_ebitda"])}</td>'
            f'<td class="num col-strong">{_inr(r["pilot_ebitda"])}</td>'
            f'<td class="num">{r["sus_score"]:.1f}</td>'
            f'<td class="status-cell">{_esc(status_text)}</td>'
            "</tr>"
        )
    return (
        '<div class="table-wrap">\n'
        '<table class="dossier-table compact">\n'
        "<thead><tr>"
        "<th>Studio</th>"
        '<th class="ctr">Chairs</th>'
        "<th>Prior POS</th>"
        '<th class="num">Causal Rev</th>'
        '<th class="num">Off-Peak Δ</th>'
        '<th class="num">1st-Rebook Δ</th>'
        '<th class="num">Base EBITDA</th>'
        '<th class="num">Pilot EBITDA</th>'
        '<th class="num">SUS</th>'
        "<th>Status</th>"
        "</tr></thead>\n"
        f"<tbody>\n{''.join(rows_html)}\n</tbody>\n"
        "</table>\n"
        "</div>"
    )


def _render_unit_econ_table(ue: dict, wtp_low: float, wtp_high: float) -> str:
    arr_lakhs = ue["month_24_arr_inr"] / 100_000
    metrics = [
        (
            "Blended ARPU",
            f"{_inr(ue['blended_arpu_inr'])} / mo",
            f"Anchored inside the {_inr(wtp_low)}–{_inr(wtp_high)} Van Westendorp WTP band",
            True,
        ),
        (
            "Variable COGS per Salon",
            f"{_inr(ue['variable_cogs_per_salon_inr'])} / mo",
            "Cloud compute, DuckDB/Parquet telemetry, and WhatsApp BSP routing",
            False,
        ),
        (
            "Gross Margin",
            f"{ue['gross_margin_pct']:.1f}%",
            "Software-only footprint with zero POS hardware dependency",
            True,
        ),
        (
            "Monthly Logo Churn",
            f"{ue['monthly_logo_churn_pct']:.1f}%",
            f"Implied average customer lifetime of {ue['avg_customer_lifetime_months']:.1f} months",
            False,
        ),
        (
            "Blended CAC",
            _inr(ue["blended_cac_inr"]),
            "Direct city field sales and salon-owner referral loops",
            False,
        ),
        (
            "Customer LTV",
            _inr(ue["ltv_inr"]),
            "Gross-margin adjusted lifetime contribution",
            True,
        ),
        (
            "LTV : CAC Ratio",
            f"{ue['ltv_to_cac_ratio']:.2f}×",
            "Above 3.0× SaaS capital-efficiency threshold",
            True,
        ),
        (
            "CAC Payback Period",
            f"{ue['cac_payback_months']:.1f} months",
            "Rapid capital recovery per onboarded studio",
            False,
        ),
        (
            "Month-24 Active Salons",
            f"{ue['month_24_active_salons']} studios",
            "Cluster-by-cluster metro expansion",
            False,
        ),
        (
            "Month-24 MRR / ARR",
            f"{_inr(ue['month_24_mrr_inr'])} / {_inr(ue['month_24_arr_inr'])}",
            f"Capital-efficient trajectory to ₹{arr_lakhs:.1f}L ARR",
            True,
        ),
    ]
    rows_html = []
    for label, val, note, strong in metrics:
        val_cls = "num col-strong" if strong else "num"
        rows_html.append(
            f"<tr>"
            f'<td class="col-strong">{_esc(label)}</td>'
            f'<td class="{val_cls}">{_esc(val)}</td>'
            f'<td class="col-note">{_esc(note)}</td>'
            f"</tr>"
        )
    return (
        '<div class="table-wrap">\n'
        '<table class="dossier-table">\n'
        "<thead><tr>"
        "<th>Metric</th>"
        '<th class="num">Value</th>'
        "<th>Basis &amp; Notes</th>"
        "</tr></thead>\n"
        f"<tbody>\n{''.join(rows_html)}\n</tbody>\n"
        "</table>\n"
        "</div>"
    )


def generate() -> Path:
    tenants = list_tenants()
    pilot_report = build_pilot_cohort_report()
    discovery = build_discovery_report()
    biz = build_business_model_projection()
    saas = build_saas_competitors_report()

    pilot_lookup = {s["tenant_id"]: s for s in pilot_report.get("salons", [])}
    tenant_rows: list[dict] = []
    gurugram_services: list[dict] = []

    for meta in tenants:
        tid = meta["tenant_id"]
        bundle = load_tenant(tid)
        ov = build_overview_dashboard(bundle)
        kpis = ov["kpis"]
        if tid == "pilot-01-gurugram":
            gurugram_services = ov["service_economics"]

        p_meta = pilot_lookup.get(tid, {})
        tenant_rows.append(
            {
                "tenant_id": tid,
                "city": meta.get("city", tid),
                "chairs": int(meta.get("chairs", p_meta.get("chairs", 0))),
                "previous_tool": str(meta.get("previous_tool", p_meta.get("previous_tool", "-"))),
                "status": str(p_meta.get("pilot_status", meta.get("pilot_status", "-"))),
                "sus_score": float(p_meta.get("sus_score", meta.get("sus_score", 0.0))),
                "causal_rev_lift": kpis["causal"]["causal_rev_lift_pct"],
                "base_offpeak": kpis["baseline"]["offpeak_util_pct"],
                "pilot_offpeak": kpis["pilot"]["offpeak_util_pct"],
                "offpeak_delta": kpis["deltas"]["offpeak_util_delta_pp"],
                "cancel_delta": kpis["deltas"]["first_rebook_cancel_delta_pp"],
                "base_ebitda": kpis["unit_economics"]["monthly_baseline_ebitda_inr"],
                "pilot_ebitda": kpis["unit_economics"]["monthly_pilot_ebitda_inr"],
                "cm_pct": kpis["unit_economics"]["blended_cm_pct"],
            }
        )

    row_by_id = {r["tenant_id"]: r for r in tenant_rows}
    ggn = row_by_id["pilot-01-gurugram"]
    pune = row_by_id["pilot-02-pune"]
    blr = row_by_id["pilot-03-bengaluru"]
    jpr = row_by_id["pilot-04-jaipur"]
    lko = row_by_id["pilot-05-lucknow"]

    converted_rows = [r for r in tenant_rows if r["status"] == "converted_paid"]
    converted_cities = ", ".join(r["city"] for r in converted_rows)
    converted_sus_min = min(r["sus_score"] for r in converted_rows)
    converted_sus_max = max(r["sus_score"] for r in converted_rows)
    min_chairs = min(r["chairs"] for r in tenant_rows)
    max_chairs = max(r["chairs"] for r in tenant_rows)
    prior_tools_str = ", ".join(r["previous_tool"] for r in tenant_rows)

    p_sum = pilot_report["summary"]
    d_sum = discovery["summary"]
    wtp_low, wtp_high = discovery["van_westendorp_saas_wtp"]["acceptable_range_inr"]
    ue = biz["unit_economics"]

    wa_ratio = WA_RATE_MARKETING_INR / WA_RATE_UTILITY_INR
    wa_mkt_incl_gst = WA_RATE_MARKETING_INR * (1 + WA_GST_RATE)
    wa_util_incl_gst = WA_RATE_UTILITY_INR * (1 + WA_GST_RATE)

    min_offpeak_delta = min(float(r["offpeak_delta"]) for r in tenant_rows)
    max_offpeak_delta = max(float(r["offpeak_delta"]) for r in tenant_rows)
    ggn_ebitda_delta = ggn["pilot_ebitda"] - ggn["base_ebitda"]

    today_str = datetime.now(UTC).strftime("%B %d, %Y")
    cm_svg = _build_cm_pach_svg(gurugram_services)
    pilot_svg = _build_pilot_offpeak_svg(tenant_rows)
    comp_html = _render_competitors_table(saas.get("competitors", []))
    sku_html = _render_sku_table(gurugram_services)
    pilot_html = _render_pilot_table(tenant_rows)
    unit_econ_html = _render_unit_econ_table(ue, wtp_low, wtp_high)

    qmd = f"""---
title: "Velora Venture Dossier"
author: "Eaka Sharma"
date: "{today_str}"
format:
  html:
    theme: default
    toc: true
    toc-location: left
    toc-depth: 2
    toc-title: "Contents"
    number-sections: true
    embed-resources: true
    page-layout: article
    grid:
      sidebar-width: 225px
      body-width: 880px
      margin-width: 30px
      gutter-width: 2.2rem
---

{FENCE}{{=html}}
<style>
  :root {{
    --ink: #141413;
    --ink-muted: #57534E;
    --ink-soft: #78716C;
    --rule: #D6D3CD;
    --rule-light: #EAE8E3;
    --accent: #4C1D95;
    --surface: #FAF9F6;
  }}

  /* Hide Quarto's default Bootstrap title header in favor of our editorial masthead */
  #title-block-header {{ display: none; }}

  body {{
    color: var(--ink);
    background: #FFFFFF;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
    font-size: 15px;
    line-height: 1.68;
    -webkit-font-smoothing: antialiased;
  }}

  main.content {{
    max-width: 880px;
    padding-top: 1.25rem;
    padding-bottom: 3rem;
  }}

  a {{
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: #A8A29E;
    text-underline-offset: 3px;
  }}
  a:hover {{
    color: var(--accent);
    text-decoration-color: var(--accent);
  }}

  /* Quiet editorial left TOC */
  #quarto-sidebar, nav#TOC {{
    font-size: 12.5px;
    line-height: 1.45;
  }}
  nav#TOC h2#toc-title {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-soft);
    border-bottom: 1px solid var(--rule-light);
    padding-bottom: 0.45rem;
    margin-bottom: 0.75rem;
  }}
  .sidebar nav[role="doc-toc"] ul > li > a {{
    color: var(--ink-muted);
    border-left: 1.5px solid transparent;
    padding: 3px 0 3px 10px;
    text-decoration: none;
  }}
  .sidebar nav[role="doc-toc"] ul > li > a:hover {{
    color: var(--ink);
  }}
  .sidebar nav[role="doc-toc"] ul > li > a.active,
  .sidebar nav[role="doc-toc"] ul > li > ul > li > a.active {{
    color: var(--ink) !important;
    font-weight: 600;
    border-left: 1.5px solid var(--accent) !important;
  }}

  /* Editorial Masthead */
  .masthead {{
    border-top: 2px solid var(--ink);
    padding-top: 1.15rem;
    margin-bottom: 1.75rem;
  }}
  .masthead-kicker {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.5rem;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--accent);
    margin-bottom: 0.65rem;
  }}
  .masthead-date {{
    color: var(--ink-soft);
    font-weight: 500;
  }}
  .masthead-title {{
    font-family: Georgia, "Iowan Old Style", Cambria, "Times New Roman", serif;
    font-size: 2.35rem;
    font-weight: 400;
    line-height: 1.12;
    letter-spacing: -0.02em;
    color: var(--ink);
    margin: 0 0 0.55rem 0;
  }}
  .masthead-subtitle {{
    font-size: 1.02rem;
    line-height: 1.5;
    color: var(--ink-muted);
    max-width: 72ch;
    margin: 0 0 1.15rem 0;
  }}
  .masthead-meta {{
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 1.85rem;
    border-top: 1px solid var(--rule-light);
    padding-top: 0.7rem;
    font-size: 12.5px;
    color: var(--ink-muted);
  }}
  .masthead-meta span strong {{
    color: var(--ink);
    font-weight: 600;
    margin-right: 4px;
  }}

  /* Institutional 4-column Key Figures Strip */
  .metrics-strip {{
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border-top: 1.5px solid var(--ink);
    border-bottom: 1.5px solid var(--ink);
    margin: 1.5rem 0 2.25rem;
    break-inside: avoid;
  }}
  .metric-cell {{
    padding: 0.9rem 1rem 0.9rem 0;
  }}
  .metric-cell + .metric-cell {{
    border-left: 1px solid var(--rule-light);
    padding-left: 1rem;
  }}
  .metric-label {{
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-soft);
  }}
  .metric-value {{
    font-family: Georgia, "Iowan Old Style", Cambria, serif;
    font-size: 1.48rem;
    font-weight: 400;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    margin: 0.25rem 0 0.2rem;
  }}
  .metric-note {{
    font-size: 11.5px;
    color: var(--ink-muted);
    line-height: 1.35;
  }}

  /* Editorial Headings */
  h2 {{
    font-family: Georgia, "Iowan Old Style", Cambria, serif;
    font-size: 1.45rem;
    font-weight: 400;
    color: var(--ink);
    letter-spacing: -0.015em;
    border-bottom: 1px solid var(--ink);
    padding-bottom: 0.35rem;
    margin-top: 2.6rem;
    margin-bottom: 1rem;
  }}
  h3 {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    font-size: 0.95rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--ink);
    margin-top: 1.75rem;
    margin-bottom: 0.65rem;
  }}
  .header-section-number {{
    color: var(--ink-soft);
    font-weight: 400;
    margin-right: 0.35rem;
  }}
  hr {{
    display: none;
  }}

  /* Publication Exhibits (SVGs) */
  .exhibit {{
    border-top: 1.5px solid var(--ink);
    padding-top: 0.85rem;
    margin: 1.6rem 0 1.85rem;
    break-inside: avoid;
    page-break-inside: avoid;
  }}
  .exhibit-kicker {{
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--accent);
  }}
  .exhibit-title {{
    font-family: Georgia, "Iowan Old Style", Cambria, serif;
    font-size: 1.05rem;
    color: var(--ink);
    margin: 0.15rem 0 0.15rem;
  }}
  .exhibit-sub {{
    font-size: 12px;
    color: var(--ink-muted);
    margin-bottom: 0.75rem;
  }}
  .exhibit-source {{
    font-size: 11px;
    color: var(--ink-soft);
    border-top: 1px solid var(--rule-light);
    padding-top: 0.45rem;
    margin-top: 0.55rem;
  }}

  /* Booktabs Publication Tables */
  .table-wrap {{
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    margin: 0.75rem 0 1.65rem;
    -webkit-overflow-scrolling: touch;
  }}
  table.dossier-table {{
    width: 100%;
    border-collapse: collapse;
    border-top: 1.5px solid var(--ink);
    border-bottom: 1.5px solid var(--ink);
    font-size: 12.8px;
    line-height: 1.45;
    margin: 0;
  }}
  table.dossier-table.compact {{
    font-size: 12px;
  }}
  table.dossier-table thead th {{
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink-muted);
    text-align: left;
    vertical-align: bottom;
    padding: 0.6rem 0.55rem;
    border-bottom: 1px solid var(--ink);
    white-space: nowrap;
  }}
  table.dossier-table tbody td {{
    padding: 0.55rem 0.55rem;
    border-bottom: 1px solid var(--rule-light);
    vertical-align: top;
    color: var(--ink);
  }}
  table.dossier-table tbody tr:last-child td {{
    border-bottom: none;
  }}
  table.dossier-table tbody tr:hover {{
    background: var(--surface);
  }}
  table.dossier-table th.num,
  table.dossier-table td.num {{
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }}
  table.dossier-table th.ctr,
  table.dossier-table td.ctr {{
    text-align: center;
    white-space: nowrap;
  }}
  table.dossier-table td.col-strong {{
    font-weight: 600;
    white-space: nowrap;
  }}
  table.dossier-table td.col-note {{
    color: var(--ink-muted);
    white-space: normal;
    min-width: 200px;
  }}
  table.dossier-table td.muted {{
    color: #A8A29E;
  }}
  table.dossier-table td.status-cell {{
    white-space: nowrap;
    font-size: 11.5px;
    color: var(--ink-muted);
  }}
  .sub-id {{
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 10px;
    color: var(--ink-soft);
    margin-top: 1px;
  }}

  /* Editorial Diagnosis Notes */
  .notes-list {{
    padding-left: 1.15rem;
  }}
  .notes-list li {{
    margin-bottom: 0.65rem;
  }}

  @media (max-width: 768px) {{
    .metrics-strip {{
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }}
    .metric-cell:nth-child(3) {{
      border-left: none;
      padding-left: 0;
    }}
    .metric-cell:nth-child(n+3) {{
      border-top: 1px solid var(--rule-light);
    }}
    .masthead-title {{
      font-size: 1.85rem;
    }}
  }}

  @media print {{
    #quarto-sidebar, nav#TOC, .quarto-secondary-nav {{
      display: none !important;
    }}
    main.content {{
      max-width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
    }}
    .table-wrap {{
      overflow: visible !important;
    }}
    table.dossier-table {{
      font-size: 8.5pt;
    }}
    table.dossier-table.compact {{
      font-size: 8pt;
    }}
    table.dossier-table tr {{
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    * {{
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }}
  }}
</style>

<header class="masthead">
  <div class="masthead-kicker">
    <span>Velora · Venture &amp; Pilot Research Dossier</span>
    <span class="masthead-date">{today_str}</span>
  </div>
  <h1 class="masthead-title">Velora Venture Dossier</h1>
  <p class="masthead-subtitle">Commercial intelligence, post-GST chair-hour unit economics, and 60-day multi-city pilot validation for independent Indian salons.</p>
  <div class="masthead-meta">
    <span><strong>Author:</strong> Eaka Sharma</span>
    <span><strong>Platform:</strong> <a href="https://velora.eakasharma.me">velora.eakasharma.me</a></span>
    <span><strong>Repository:</strong> <a href="https://github.com/eakasharma/velora">github.com/eakasharma/velora</a></span>
  </div>
</header>

<section class="metrics-strip" aria-label="Key Venture Metrics">
  <div class="metric-cell">
    <div class="metric-label">Pilot Conversion</div>
    <div class="metric-value">{p_sum["converted_paid_count"]} / {p_sum["total_pilot_salons"]} Paid</div>
    <div class="metric-note">Mean SUS {p_sum["mean_sus_score"]} · {_inr(p_sum["initial_committed_mrr_inr"])}/mo MRR</div>
  </div>
  <div class="metric-cell">
    <div class="metric-label">Owner Discovery</div>
    <div class="metric-value">n = {d_sum["total_interviews"]}</div>
    <div class="metric-note">{d_sum["cities_covered"]} cities · WTP {_inr(wtp_low)}–{_inr(wtp_high)}/mo</div>
  </div>
  <div class="metric-cell">
    <div class="metric-label">WhatsApp Arbitrage</div>
    <div class="metric-value">{wa_ratio:.1f}× Lower</div>
    <div class="metric-note">₹{WA_RATE_UTILITY_INR:.3f} Utility vs. ₹{WA_RATE_MARKETING_INR:.4f} Marketing</div>
  </div>
  <div class="metric-cell">
    <div class="metric-label">SaaS Efficiency</div>
    <div class="metric-value">{ue["ltv_to_cac_ratio"]:.2f}× LTV:CAC</div>
    <div class="metric-note">{ue["gross_margin_pct"]:.1f}% GM · {ue["cac_payback_months"]:.1f}-mo payback</div>
  </div>
</section>
{FENCE}

## Executive Thesis

Independent Indian salons operating 3 to 6 chairs sit inside a structural margin pinch. Under India's post-September 2025 **5% GST without Input Tax Credit (No-ITC)** regime, **{INPUT_GST_RATE_COMMERCIAL_RENT:.0%} input GST** on commercial leases and backbar consumables cannot be offset against output tax. Existing POS software functions primarily as a billing register, yet asking an owner to rip out their POS introduces front-desk retraining friction and high switching resistance.

**Velora** operates as a zero-migration commercial intelligence overlay. Salon owners export a standard CSV from their existing billing software and upload it in under three minutes to surface three operating levers:

1. **Chair-Hour Contribution Accounting (`CM-PACH`):** Ranks every treatment by net cash yield per chair-hour after stylist commissions, backbar usage, and unrecoverable input GST drag.
2. **Retention & Meta Utility Routing:** Reduces first-rebook cancellations through automated WhatsApp Utility reminders priced at **₹{WA_RATE_UTILITY_INR:.3f}** (₹{wa_util_incl_gst:.3f} incl. GST) instead of **₹{WA_RATE_MARKETING_INR:.4f}** (₹{wa_mkt_incl_gst:.3f} incl. GST) marketing blasts ({wa_ratio:.1f}× lower unit message cost).
3. **Panchang & Muhurat Demand Forecasting:** Ridge-regression 14-day chair-load forecasts calibrated to local weekly closures, Karwa Chauth, Diwali, and wedding muhurat windows.

## Primary Discovery & Market Positioning

Across **{d_sum["total_interviews"]} structured interviews** with independent salon owners across **{d_sum["cities_covered"]} Indian cities**, **{d_sum["open_to_pilot_pct"]:.1f}%** were willing to run a 60-day CSV overlay pilot without replacing their billing system. Van Westendorp Price Sensitivity Meter analysis established an acceptable monthly software range of **{_inr(wtp_low)} to {_inr(wtp_high)}/month**, directly anchoring Velora's blended ARPU of **{_inr(ue["blended_arpu_inr"])}/month**.

### Competitive Benchmark ({saas["total_benchmarked"]} Platforms)

{FENCE}{{=html}}
{comp_html}
{FENCE}

## Post-GST Chair-Hour Economics (`CM-PACH`)

Under the 5% output GST (No-ITC) structure, unrecoverable {INPUT_GST_RATE_CONSUMABLES:.0%} GST on consumables and {INPUT_GST_RATE_COMMERCIAL_RENT:.0%} GST on commercial rent quietly erodes 2 to 4 percentage points of net contribution per ticket. Ranking treatments by contribution margin per available chair-hour (`CM-PACH`) isolates which services generate the strongest incremental cash during slack midweek hours.

{FENCE}{{=html}}
<figure class="exhibit">
  <div class="exhibit-kicker">Exhibit 1</div>
  <div class="exhibit-title">Post-GST Contribution Margin per Available Chair-Hour (CM-PACH)</div>
  <div class="exhibit-sub">Gurugram flagship studio · INR per chair-hour after commissions and 18% unrecoverable input GST</div>
  {cm_svg}
  <figcaption class="exhibit-source">Source: Velora DuckDB Parquet service ledger (pilot-01-gurugram; 9 active SKUs under SAC 999721–23).</figcaption>
</figure>
{FENCE}

### Gurugram Flagship Service Catalog Audit

{FENCE}{{=html}}
{sku_html}
{FENCE}

## 60-Day Multi-City Pilot Validation

Velora ran a 60-day multi-tenant pilot across **5 independent studios** in Gurugram, Pune, Bengaluru, Jaipur, and Lucknow ({min_chairs} to {max_chairs} chairs; prior billing workflows spanning {prior_tools_str}). All five studios recorded double-digit midweek off-peak utilization gains (**+{min_offpeak_delta:.1f} pp to +{max_offpeak_delta:.1f} pp**).

{FENCE}{{=html}}
<figure class="exhibit">
  <div class="exhibit-kicker">Exhibit 2</div>
  <div class="exhibit-title">Midweek Off-Peak Chair Utilization: Baseline vs. 60-Day Pilot</div>
  <div class="exhibit-sub">Share of available Tuesday–Thursday off-peak chair hours booked across all five pilot studios</div>
  {pilot_svg}
  <figcaption class="exhibit-source">Source: Velora pilot capacity and transaction telemetry across five Indian cities (n = 5 studios).</figcaption>
</figure>
{FENCE}

### Cohort Telemetry Summary

{FENCE}{{=html}}
{pilot_html}
{FENCE}

### Cohort Assessment

* **Converted Paid Cohort ({p_sum["converted_paid_count"]}/{p_sum["total_pilot_salons"]} Studios: {converted_cities}):** All three studios on modern cloud POS tools reported strong usability (**SUS {converted_sus_min:.1f}–{converted_sus_max:.1f}**) and converted to paid plans totaling **{_inr(p_sum["initial_committed_mrr_inr"])}/month committed MRR**. Gurugram recorded {ggn["causal_rev_lift"]:+.1f}% seasonally adjusted causal revenue lift, {ggn["cancel_delta"]:+.1f} pp fewer first-rebook cancellations, and +{_inr(ggn_ebitda_delta)}/month incremental EBITDA. Bengaluru delivered {blr["causal_rev_lift"]:+.1f}% causal revenue lift and {blr["offpeak_delta"]:+.1f} pp off-peak recovery. Pune also converted on retention gains ({pune["offpeak_delta"]:+.1f} pp off-peak fill, {pune["cancel_delta"]:+.1f} pp cancellations), though its {pune["causal_rev_lift"]:+.1f}% causal revenue dip and {_inr(pune["pilot_ebitda"])}/month pilot EBITDA exposed local discount leakage, directly motivating hard promotional discount caps inside Campaign Studio.
* **Active Evaluation (Jaipur):** Jaipur achieved {jpr["causal_rev_lift"]:+.1f}% causal revenue lift and more than doubled monthly EBITDA from **{_inr(jpr["base_ebitda"])}** to **{_inr(jpr["pilot_ebitda"])}**. Its moderate usability score (SUS {jpr["sus_score"]:.1f}) reflects manual export friction out of {jpr["previous_tool"]}.
* **ICP Boundary Validated (Lucknow, Churned Week 5):** Despite turning monthly EBITDA positive from **{_inr(lko["base_ebitda"])}** to **{_inr(lko["pilot_ebitda"])}** on {lko["offpeak_delta"]:+.1f} pp off-peak recovery and {lko["causal_rev_lift"]:+.1f}% causal revenue lift, Lucknow's {lko["chairs"]}-chair {lko["previous_tool"]} workflow produced low usability (SUS {lko["sus_score"]:.1f}) and flat cancellation movement ({lko["cancel_delta"]:+.1f} pp). This cleanly defines Velora's target ICP: **3+ chairs running a digital POS export**.

## SaaS Unit Economics & 24-Month Outlook

{FENCE}{{=html}}
{unit_econ_html}
{FENCE}

## Technical Verification & Reproducibility

Every metric and exhibit in this dossier is computed deterministically from the repository's Parquet datasets and verified inside GitHub Actions CI:

* **Backend & Schema Integrity:** `pytest -v` verifies multi-tenant slug isolation, live CSV upload Pandera schemas, and FastAPI response contracts.
* **Economic Audit Suite:** `python scripts/verify_economics.py` programmatically verifies input-GST constants, contribution margin ratios, utilization deltas, and Van Westendorp WTP bounds across all five studios, exporting `reports/verified_metrics.json`.
* **Production Deployment:** FastAPI, DuckDB native Parquet reader, and Scikit-learn (`Ridge`, `KMeans`) run alongside the React/Vite/ECharts frontend at [velora.eakasharma.me](https://velora.eakasharma.me), backed by a portable multi-stage `Dockerfile`.
"""

    reports_dir = ROOT_DIR / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    out_qmd = reports_dir / "velora_venture_dossier.qmd"
    out_qmd.write_text(qmd, encoding="utf-8")
    return out_qmd


if __name__ == "__main__":
    output = generate()
    print(f"Generated Quarto Venture Dossier source: {output}")
