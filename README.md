# Velora

Multi-tenant commercial intelligence, post-GST unit economics, and Panchang demand forecasting platform for independent Indian salons (3–6 chairs).

**Live Platform:** [https://velora.eakasharma.me](https://velora.eakasharma.me)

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
| **Deployment** | Vercel (static CDN + Python serverless `/api/*`), portable multi-stage `Dockerfile` |
| **Quality & CI** | Ruff, Pytest, TypeScript (`tsc -b`), Oxlint, GitHub Actions |

---

## Repository Structure

```text
velora/
├── api/index.py                  # Vercel serverless FastAPI entrypoint
├── backend/
│   ├── app/
│   │   ├── core/                 # Constants and multi-tenant Parquet loader
│   │   ├── engines/              # Unit economics, clustering, forecasting, venture analytics
│   │   ├── routers/              # Tenant, ingest, venture, and waitlist APIs
│   │   ├── main.py               # FastAPI app and static asset mount
│   │   └── schemas.py            # Pandera DataFrame validation schemas
│   └── tests/                    # API, tenant isolation, and Parquet integrity tests
├── data/
│   ├── discovery/                # Primary salon-owner interview dataset (n = 28)
│   ├── market/                   # SaaS competitor benchmark dataset
│   └── tenants/                  # 5 multi-city pilot studio bundles
├── frontend/                     # React + Vite + ECharts web application
├── .github/workflows/ci.yml      # Automated backend + frontend CI pipeline
├── Dockerfile                    # Portable full-stack container build
├── pyproject.toml                # Python package and tool configuration
└── vercel.json                   # Vercel routing and build config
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

### 4. Verification Suite

```powershell
ruff check backend
ruff format --check backend
pytest -v

cd frontend
npx tsc -b
npm run lint
npm run build
```

---

## License

MIT — see [LICENSE](LICENSE).