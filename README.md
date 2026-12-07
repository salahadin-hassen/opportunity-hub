# Opportunity Hub

**Find out which scholarships, fellowships and programmes you actually qualify for, and why.**

Opportunity Hub reads each programme's official eligibility rules, turns them into structured checks, and
evaluates them against a student's profile. Every verdict shows its working: which rule was met, which was
not, which fact is missing, and the official wording each rule came from.

[![CI](https://github.com/salahadin-hassen/opportunity-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/salahadin-hassen/opportunity-hub/actions/workflows/ci.yml)
![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-3776AB)
![React 19](https://img.shields.io/badge/react-19-149ECA)
![PostgreSQL 16](https://img.shields.io/badge/postgres-16-4169E1)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

### [Live demo → opportunities.sahelyon.com](https://opportunities.sahelyon.com)

> The API runs on a free hosting tier and sleeps after 15 idle minutes. The first request after a pause can
> take about a minute while it wakes up; after that it responds normally.

![Opportunity Hub landing page](artifacts/build-in-public/01-product-overview.png)

---

## Contents

- [Why it exists](#why-it-exists)
- [Screenshots](#screenshots)
- [Features](#features)
- [How the eligibility engine works](#how-the-eligibility-engine-works)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [License](#license)

## Why it exists

Students spend hours reading eligibility pages only to find a rule that rules them out in the last
paragraph. Opportunity Hub does that reading once, carefully, and keeps it honest:

- **Real programmes only.** Every listed opportunity is a real programme. Each rule quotes the official page
  word for word, with its source URL and the date it was retrieved.
- **Deterministic verdicts.** The engine is plain, tested code, not a language model guessing. The same
  profile and rules always produce the same answer.
- **Explainable.** A verdict is never just a label. You see each rule, your value next to the required one,
  and the quote behind it.
- **Honest about gaps.** If your profile is missing a fact a rule needs, the verdict says so instead of
  guessing, and tells you which fact would settle it.

A verdict is guidance, not an admission decision. The official page always has the final word.

## Screenshots

All screenshots are of the real app with the seeded demo data and a fictional demo profile. Verdicts come
from the actual engine; nothing was staged or retouched. Capture details are in
[`artifacts/build-in-public/SCREENSHOT_NOTES.md`](artifacts/build-in-public/SCREENSHOT_NOTES.md).

| Discover | Opportunity detail |
| --- | --- |
| ![Discover page with filters, deadlines and verdicts](artifacts/build-in-public/02-opportunity-discovery.png) | ![Opportunity detail with sourced rules](artifacts/build-in-public/03-opportunity-details.png) |
| Search, filter by type and verdict, sort by closing date. | Deadline, provider, language, and every rule with its official wording. |

| Explainable evaluation | Student profile |
| --- | --- |
| ![Rule-by-rule evaluation with one missing fact](artifacts/build-in-public/04-eligibility-evaluation.png) | ![Profile showing which facts the engine uses](artifacts/build-in-public/05-student-profile.png) |
| One rule met, one fact missing, so the verdict is "Potential match". | Shows which facts are used in eligibility and which are only stored. |

| Fill the gaps | Mobile |
| --- | --- |
| ![Adding a date of birth changes a verdict](artifacts/build-in-public/07-verdict-change.png) | <img src="artifacts/build-in-public/06-mobile-experience.png" alt="Mobile eligibility summary" width="260"> |
| Adding one missing fact re-runs the engine; here it turns a "Potential match" into "Eligible". | The full responsive layout at 390 × 844, with bottom tab navigation. |

## Features

**For students**

- Account registration and sign-in, with server-side sessions, logout and a list of active sessions you can
  revoke.
- Three-step onboarding: citizenship and residence, education (with GPA and its scale), skills and languages.
- **Discover**: browse open opportunities across 13 types (scholarships, internships, fellowships, research
  programmes, summer schools, hackathons, grants and more), filter by type and verdict, sort by deadline.
- **Eligibility**: check every listed opportunity at once and see the result grouped by verdict.
- **Fill the gaps**: the app ranks the missing facts by how many verdicts they would settle; adding one
  re-runs the check and shows exactly which verdicts changed.
- Save opportunities and track applications: status, outcome, target date, notes and a per-requirement checklist.
- Account deletion with a 30-day recovery window, then a permanent purge.
- Light and dark themes; responsive down to phone size.

**For curators and admins**

- Role-based access (student, curator, admin). Roles change only through an audited CLI command, never over
  HTTP.
- Curator routes for creating opportunities and managing acquisition sources: terms review, status,
  publication mode and change history.
- An audit log of privileged actions.

**Security**

- Argon2id password hashing with a per-process concurrency cap so a registration flood cannot starve
  sign-in.
- Database-backed credential rate limiting (per account, and per client address once the proxy is
  verified), failing closed.
- CSRF origin enforcement, strict CORS and host allow-lists in production, and hardened static-site headers
  (HSTS, `X-Frame-Options: DENY`, `nosniff`).
- Password reset and email verification through signed, rotatable token keys and a transactional email
  outbox.

> **Current production status:** email delivery is switched off in production until an SMTP provider is
> configured, so password reset answers `503` there. Everything else in the list above is live.

## How the eligibility engine works

Each opportunity has a list of **requirements**. Each requirement has a kind, the profile field it reads,
its parameters, and the official quote it was derived from. The engine evaluates every requirement to one of
four outcomes, then rolls them up into a verdict:

| Requirement kind | Example rule |
| --- | --- |
| `numeric_threshold` | GPA ≥ 3.0 on a 4.0 scale |
| `set_membership` | Citizenship in (or not in) a list of countries |
| `equality` | Degree level is "bachelor" |
| `boolean_flag` | Currently enrolled |
| `date_gate` | Born on or after 1 January 2000 |
| `skill_set` | Has the required skills from the catalogue |
| `any_of` | At least one of several conditions |
| `unparsed` | A rule kept as text for a human to read |

```text
Requirement outcomes:  met · not_met · unknown (fact missing) · needs_review

Verdict, first match wins:
  any mandatory rule not_met   →  Not eligible
  any rule needs_review        →  Needs review
  any rule unknown             →  Potential match
  otherwise                    →  Eligible
```

The engine never converts between scales or guesses: a GPA on a different scale from the rule's, or a rule
with no scale, gives `needs_review`, and a missing GPA stays `unknown`.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        SPA["React 19 SPA<br/>Vite · TanStack Query · Tailwind v4"]
    end

    subgraph API["FastAPI service"]
        R["Routers<br/>auth · profiles · opportunities<br/>matches · tracking · curate"]
        S["Services<br/>sessions · profiles · tracking<br/>account deletion · audit"]
        E["Eligibility engine<br/>deterministic evaluators"]
        I["Opportunity intelligence<br/>source registry · connectors"]
        R --> S --> E
        R --> I
    end

    DB[("PostgreSQL 16<br/>SQLAlchemy 2 · Alembic")]

    subgraph Jobs["Scheduled jobs (CLI)"]
        W["Email outbox worker"]
        P["Deleted-account purge"]
    end

    SPA -- "JSON over HTTPS<br/>typed from OpenAPI" --> R
    S --> DB
    E --> DB
    I --> DB
    W --> DB
    P --> DB
    W -- SMTP --> M["Mail provider"]
```

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 7, React Router 7, TanStack Query 5, Tailwind CSS v4, Motion, Lucide |
| API client | Types generated from the backend's OpenAPI schema (`openapi-typescript`, `openapi-fetch`); no response shape is written by hand |
| Backend | Python 3.11+, FastAPI, Pydantic Settings, SQLAlchemy 2, Alembic, Argon2 (`argon2-cffi`), PyJWT |
| Database | PostgreSQL 16 (Neon in production) |
| Testing | pytest, Vitest, Playwright |
| CI | GitHub Actions: backend tests, migration checks, frontend checks, end-to-end |
| Hosting | Render (static site, web service, cron jobs), defined in [`render.yaml`](render.yaml) |

**Design decisions worth knowing**

- The database commits **before** the response is sent, so a client never sees success for a write that
  later fails.
- Every rule carries its provenance (source, quote, retrieval date). Curator-only fields such as page
  snapshots and notes are never exposed by the public API.
- Only **published** opportunities are listed; drafts and archived ones are treated as not found by the
  match endpoints.
- Transactional email goes through an outbox table processed by a separate worker, so a mail outage never
  blocks a request.

## Getting started

### Prerequisites

- Python 3.11 or newer (production uses 3.12)
- Node.js 20 or newer (production builds with 22)
- PostgreSQL 16

### 1. Clone

```bash
git clone https://github.com/salahadin-hassen/opportunity-hub.git
cd opportunity-hub
```

### 2. Start a database

Use any PostgreSQL 16 server, or the included script, which creates an isolated, user-owned cluster in
`.devdb/` on port 5433 without touching your system PostgreSQL:

```bash
scripts/dev-db.sh init     # once: creates opportunity_hub and opportunity_hub_test
scripts/dev-db.sh start    # later sessions
```

### 3. Run the backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -e ".[dev]" -c constraints.txt

cp .env.example .env
# Edit .env: DATABASE_URL, TEST_DATABASE_URL and JWT_SECRET.
# With scripts/dev-db.sh:
#   DATABASE_URL=postgresql://ohub@localhost:5433/opportunity_hub
#   TEST_DATABASE_URL=postgresql://ohub@localhost:5433/opportunity_hub_test

alembic upgrade head               # create the schema
python -m scripts.seed_demo        # optional: real opportunities + the demo account
uvicorn app.main:app --reload      # http://localhost:8000
```

Check it at <http://localhost:8000/health> (returns `{"status": "ok"}`). Interactive API docs are at
<http://localhost:8000/docs>.

The seed adds 14 real opportunities (12 open, 2 closed for this cycle), each rule quoted from its official
page, a 20-skill catalogue, and the local demo account `demo@example.org`. It is idempotent, resets the demo
profile on every run, and refuses to run when `APP_ENV=production`.

### 4. Run the frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.development.example .env.development.local   # optional: adds a "Use the local demo account" button
npm run dev                                           # http://localhost:5173
```

The dev server proxies `/api/*` to the backend on port 8000, so no CORS setup is needed locally. To point it
at another API, run `OH_API_TARGET=http://host:port npm run dev`.

### 5. Try it

1. Open <http://localhost:5173> and sign in with the demo account (or register a new one).
2. Go to **Eligibility** and choose **Re-check all**.
3. Open an opportunity marked **Potential match** to see which fact is missing.
4. Use **Fill the gaps**, add the fact, and choose **Save and re-check** to watch the verdict change.

### Giving an account curator or admin access

```bash
cd backend
python -m app.cli grant-role you@example.com curator   # student | curator | admin
python -m app.cli show-role you@example.com
```

### Configuration

The main backend settings (all in [`backend/.env.example`](backend/.env.example)):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `TEST_DATABASE_URL` | Separate database for pytest; its name must contain `test` |
| `JWT_SECRET` | Signing secret; production refuses anything shorter than 32 characters |
| `APP_ENV` | `development` or `production` (production enables stricter checks) |
| `CORS_ORIGINS`, `ALLOWED_HOSTS` | Allowed browser origins and host headers in production |
| `AUTH_RATE_LIMIT_PER_MINUTE` | Credential attempts allowed per minute (required in production) |
| `CLIENT_IP_STRATEGY` | Where the client address comes from for rate limiting |
| `EMAIL_DELIVERY`, `SMTP_*`, `EMAIL_TOKEN_KEYS` | Transactional email and its token signing keys |

The frontend reads `VITE_API_BASE` at build time when the API is on a different origin; see
[`frontend/.env.production.example`](frontend/.env.production.example).

## Testing

CI runs four independent jobs on every pull request and on pushes to `main`, each against its own
throwaway PostgreSQL 16 container.

### Backend (pytest, about 950 tests)

```bash
cd backend
python -m pytest -q
```

Pytest uses only `TEST_DATABASE_URL` and migrates it to the latest schema before the first test. As a
safeguard, it refuses a database whose name lacks a distinct `test` word or matches your development
database, and it never falls back to `DATABASE_URL`.

The suite covers the eligibility evaluators, auth and sessions, rate limiting and client-IP handling, CSRF,
curator permissions, the audit log, account deletion, the email outbox and the commit-before-response
guarantee.

### Migrations

```bash
cd backend
alembic upgrade head && alembic check    # models and migrations are in sync
alembic downgrade base && alembic upgrade head   # round trip (use a disposable database)
```

### Frontend (type check, unit tests, build)

```bash
cd frontend
npm run typecheck
npm test          # Vitest
npm run build
```

### End-to-end (Playwright)

`scripts/e2e.sh` prepares a real stack the same way CI does: it migrates and seeds a throwaway database,
starts the API (with the credential rate limit on) and the Vite server, runs Playwright, then shuts every
process down.

```bash
cd frontend && npx playwright install chromium && cd ..
E2E_DATABASE_URL=postgresql://ohub@localhost:5433/opportunity_hub_e2e scripts/e2e.sh
```

The script refuses any database that isn't local or whose name lacks an `e2e` or `test` word. Create that
database first (for example `createdb -h localhost -p 5433 -U ohub opportunity_hub_e2e`).

The suites in [`frontend/e2e/`](frontend/e2e) cover the full student journey, cookie-based auth, theming and
a release-candidate pass. A separate smoke test checks a deployed site using only the demo account:

```bash
cd frontend && npx playwright test e2e/smoke.spec.ts
```

## Deployment

Production runs on Render from [`render.yaml`](render.yaml), with the database on Neon:

| Service | Type | Role |
| --- | --- | --- |
| `opportunity-hub` | Static site | The built React app, with SPA rewrites and security headers |
| `opportunity-hub-api` | Web service | FastAPI under uvicorn, health-checked at `/health` |
| `opportunity-hub-email-worker` | Cron, every 2 min | Delivers queued transactional email |
| `opportunity-hub-account-purge` | Cron, daily | Removes accounts past their 30-day recovery window |

Step-by-step instructions, including migrations and smoke checks, are in
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) and
[`docs/architecture/RELEASE_RUNBOOK_2026-11.md`](docs/architecture/RELEASE_RUNBOOK_2026-11.md).

## Project structure

```text
opportunity-hub/
├── backend/
│   ├── app/
│   │   ├── api/routers/      # auth, profiles, education, test scores, skills,
│   │   │                     # opportunities, matches, tracking, curate
│   │   ├── core/             # config, security, rate limiting, client IP, middleware
│   │   ├── models/           # SQLAlchemy models
│   │   ├── schemas/          # Pydantic request/response models
│   │   ├── services/
│   │   │   └── matching/     # the eligibility engine, one module per rule kind
│   │   ├── intelligence/     # acquisition source registry and connector contract
│   │   └── cli.py            # roles, email outbox, account purge
│   ├── alembic/              # migrations
│   ├── scripts/              # demo and e2e seeding
│   └── tests/                # pytest suite
├── frontend/
│   ├── src/
│   │   ├── routes/           # Landing, Discover, OpportunityDetail, Eligibility,
│   │   │                     # Profile, Saved, Applications, Curate, ...
│   │   ├── components/       # UI, layout, eligibility and opportunity components
│   │   ├── api/              # generated types and typed client
│   │   └── lib/              # rule copy, missing-fact analysis, formatting
│   └── e2e/                  # Playwright suites
├── scripts/                  # dev-db.sh, e2e.sh
├── docs/                     # product, architecture, deployment, demo
├── artifacts/                # screenshots
├── render.yaml               # infrastructure as code
└── .github/workflows/ci.yml
```

## Documentation

| Document | What's in it |
| --- | --- |
| [`backend/README.md`](backend/README.md) | API notes, rate limiting and Argon2 capacity, engine details |
| [`frontend/README.md`](frontend/README.md) | Frontend scripts, structure and visual direction |
| [`docs/product/OPPORTUNITY_HUB_2_PRD.md`](docs/product/OPPORTUNITY_HUB_2_PRD.md) | Product requirements and roadmap |
| [`docs/architecture/`](docs/architecture) | Implementation plan, security reviews, threat models, runbooks |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Deploying to Render and Neon |
| [`docs/DEMO_RUNBOOK.md`](docs/DEMO_RUNBOOK.md) | Running a live demo |

## License

[MIT](LICENSE) © 2026 Salahadin Hassen Haji
