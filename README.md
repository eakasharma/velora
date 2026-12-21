# Velora

[![Velora CI](https://github.com/eakasharma/velora/actions/workflows/ci.yml/badge.svg)](https://github.com/eakasharma/velora/actions/workflows/ci.yml)
[![Live Platform](https://img.shields.io/badge/Live-velora.eakasharma.me-5B21B6)](https://velora.eakasharma.me)
[![License: MIT](https://img.shields.io/badge/License-MIT-161616.svg)](LICENSE)

Multi-tenant commercial intelligence, post-GST unit economics, and Panchang demand forecasting platform for independent Indian salons (3–6 chairs).

- **Live Platform:** [https://velora.eakasharma.me](https://velora.eakasharma.me)
- **Venture Dossier:** [Read Live Web Dossier](https://velora.eakasharma.me/dossier.html) · [Download PDF (v1.0.0)](https://github.com/eakasharma/velora/releases/latest) · [Quarto Source](reports/velora_venture_dossier.qmd)
- **Verified Economic Audit Snapshot:** [`reports/verified_metrics.json`](reports/verified_metrics.json)

---

## Key Verified Metrics

| Dimension | Verified Result | Source |
| :--- | :--- | :--- |
| **Pilot Conversion** | `3 / 5` paid studios · Mean SUS `73.7` · `₹8,397/mo` committed MRR | `scripts/verify_economics.py` |
| **Owner Discovery** | `n = 28` interviews across `8` cities · `78.6%` open to pilot · WTP `₹1,250–₹2,350/mo` | `data/discovery/` |
| **WhatsApp Arbitrage** | `7.5×` lower unit cost (`₹0.115` Utility vs. `₹0.8631` Marketing) | `backend/app/engines/forecast_campaigns.py` |
| **SaaS Unit Economics** | `₹2,169/mo` blended ARPU · `82.2%` gross margin · `4.16×` LTV:CAC · `4.4`-mo payback | `backend/app/engines/venture.py` |

---

## What Velora Solves

Independent Indian salons operate on tight rent and stylist-commission margins without enterprise analytics. Velora overlays directly on existing POS exports (3-minute CSV import, zero POS migration) to surface four commercial levers:

- **Post-Sep 2025 GST 5% No-ITC Chair-Hour Margin (`CM-PACH`):** Ranks treatments by net contribution per chair-hour after stylist commissions and unrecoverable 18% input GST on rent and consumables (`SAC 999721–23`).
- **Retention & WhatsApp Arbitrage:** Segments clients via K-Means clustering, flags first-rebook cancellation risk, and routes Meta Oct 2026 Utility reminders at `₹0.115` instead of `₹0.8631` marketing templates (`7.5×` message cost reduction).
- **Panchang & Muhurat Demand Forecasting:** Ridge regression 14-day chair-load model accounting for weekly closures, Karwa Chauth, Diwali, and wedding muhurat windows.
- **Multi-Tenant Isolation & Live CSV Ingest:** Five preloaded pilot studio workspaces (Gurugram, Pune, Bengaluru, Jaipur, Lucknow) plus schema-validated (`Pandera`) live CSV uploads isolated in memory.

---

## Architecture & Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend API** | FastAPI, Pydantic v2, Python 3.13, Uvicorn |
| **Analytics & ML** | DuckDB (native Parquet reader), Pandas, NumPy, Pandera, Scikit-learn (`Ridge`, `KMeans`) |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Apache ECharts |
| **Reporting & Audit** | Quarto (self-contained Venture Dossier), automated economic invariant verification |
| **Deployment** | Vercel (static CDN + Python serverless `/api/*`), portable multi-stage `Dockerfile` |
| **Quality & CI** | Ruff, Pytest, TypeScript (`tsc -b`), Oxlint, GitHub Actions |

---

## Repository Structure

```text
velora/
├── api/index.py                          # Vercel serverless FastAPI entrypoint
├── backend/
│   ├── app/
│   │   ├── core/                         # Constants and multi-tenant Parquet loader
│   │   ├── engines/                      # Unit economics, clustering, forecasting, venture analytics
│   │   ├── routers/                      # Tenant, ingest, venture, and waitlist APIs
│   │   ├── main.py                       # FastAPI app and static asset mount
│   │   └── schemas.py                    # Pandera DataFrame validation schemas
│   └── tests/                            # API, tenant isolation, and Parquet integrity tests
├── data/
│   ├── discovery/                        # Primary salon-owner interview dataset (n = 28)
│   ├── market/                           # SaaS competitor benchmark dataset (8 platforms)
│   └── tenants/                          # 5 multi-city pilot studio bundles
├── frontend/                             # React + Vite + ECharts web application
├── reports/
│   ├── velora_venture_dossier.qmd        # Quarto Venture Dossier source
│   ├── velora_venture_dossier.html       # Self-contained rendered dossier
│   └── verified_metrics.json             # Machine-readable audit snapshot
├── scripts/
│   ├── verify_economics.py               # Automated GST, CM-PACH, and pilot invariant checker
│   └── generate_dossier.py               # Deterministic Quarto dossier generator
├── .github/workflows/ci.yml              # Automated backend, audit, and frontend CI pipeline
├── Dockerfile                            # Portable full-stack container build
├── pyproject.toml                        # Python package and tool configuration
└── vercel.json                           # Vercel routing and build config
```

---

## Local Development

### 1. Backend

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
uvicorn app.main:app --app-dir backend --reload
```

### 2. Frontend

```powershell
cd frontend
npm ci
npm run dev
```

### 3. Environment Variables (Optional Waitlist SMTP)

Copy `.env.example` to `.env` and fill in your SMTP credentials for cohort waitlist notifications:

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-16-char-app-password
WAITLIST_NOTIFY_TO=your-email@gmail.com
```

### 4. Verification Suite & Dossier Build

```powershell
# Backend lint, unit tests, and economic verification
ruff check backend scripts
ruff format --check backend scripts
pytest -v
python scripts/verify_economics.py

# Regenerate and render the Quarto Venture Dossier
python scripts/generate_dossier.py
quarto render reports/velora_venture_dossier.qmd

# Frontend typecheck, lint, and production build
cd frontend
npx tsc -b
npm run lint
npm run build
```

---

## License

MIT — see [LICENSE](LICENSE).