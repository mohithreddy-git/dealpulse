<div align="center">

# DealPulse

**Every deal has a memory. Every conversation moves it forward.**

Persistent-memory B2B sales intelligence workspace powered by **[Hindsight](https://github.com/vectorize-io/hindsight)** (`@vectorize-io/hindsight-client`), **Next.js 16 App Router**, **TypeScript**, and **SQLite**.

[![Next.js](https://img.shields.io/badge/Next.js-16.5-171916?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-171916?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Hindsight SDK](https://img.shields.io/badge/Hindsight_SDK-1.3.2-237A52?style=flat-square)](https://hindsight.vectorize.io/)
[![Tests](https://img.shields.io/badge/Vitest-10%2F10_Passing-237A52?style=flat-square)](#automated-tests--live-verification)

</div>

---

## Overview

B2B sales representatives manage dozens of multi-month opportunities simultaneously. Across discovery calls, pricing reviews, security questionnaires, and email threads, critical context gets lost:

- Earlier **budget caps** and seat structures get forgotten before the next proposal.
- **Security gatekeepers** (SOC 2 Type II, Okta SAML SSO, regional data residency) stall legal redlines when missed.
- **Stateless AI assistants** treat meeting five like meeting one, generating generic advice because they lack durable account memory.

**DealPulse** pairs a relational operational database with **isolated per-deal Hindsight memory banks** (`dealpulse-deal-<id>`). Every interaction is captured, retained, recalled with verifiable citations, and reflected into grounded strategy—and proven side-by-side against a stateless baseline.

---

## Live Workspace & Before/After Proof

### Chat-First Sales Assistant + Live Hindsight Memory Inspector
The primary workspace (`/workspace`) pairs **DealPulse Sales Chat** (left) with a live **Hindsight Memory Inspector** (right) that refreshes immediately on chat recall, interaction retention, manual queries, or retries.

![DealPulse Sales Chat and Live Hindsight Memory Inspector](submission/content/assets/dashboard-workspace.png)

### Side-by-Side Before vs. After Proof
On `/intelligence` (and inline via the **Before / After Proof** drawer in Sales Chat), both columns invoke the exact same Hindsight `reflect()` engine—comparing an isolated empty baseline bank fed only the latest email against the deal's persistent Hindsight bank.

![DealPulse Before vs After Hindsight Memory Comparison](submission/content/assets/before-after-intelligence.png)

### Memory Intelligence Inspector
Query raw deal memories (`recall()`), inspect consolidated entity observations, and audit every `bank_verify`, `retain`, `recall`, `reflect`, and `baseline_reflect` operation (`/memory`).

![DealPulse Memory Intelligence Inspector](submission/content/assets/memory-inspector.png)

---

## Key Capabilities

| Capability | Route | Description |
|---|---|---|
| **Chat-First Memory Workspace** | `/workspace` | Conversational sales assistant with 6 quick prompts, **Ask vs. Log & Retain** mode switching, inline Before/After proof drawer, and a live Memory Inspector. |
| **Before / After & 5 Sales Tools** | `/intelligence` | Side-by-side stateless vs. Hindsight comparison, historical signal-coverage matrix, plus **Deal Briefing**, **Objection Analysis**, **Follow-up Generator**, **Competitor Intelligence**, and **Next Best Action**. |
| **Memory Intelligence Inspector** | `/memory` | Per-deal Hindsight bank diagnostics, preset/custom `recall()` queries, entity observations, and full operation audit table. |
| **Deals Pipeline & Detail View** | `/deals`, `/deals/[id]` | Create, search, filter, and edit deals; manage stakeholders; review structured objections, competitors, commitments, and activity timeline. |
| **Interaction Logger** | `/interactions` | Log structured interactions with explicit separation between local SQLite persistence (`unsynced`) and confirmed Hindsight retention (`synced` / `retry_required`). |
| **System Health & Sync** | `/settings` | Safe server-side health checks (`configured`, `reachable`, `apiVersion`) and repeatable demo seed/sync triggers. |

---

## System Architecture

DealPulse enforces a strict boundary between browser presentation (`components/**`) and server-only logic (`lib/server/**` guarded with `import "server-only"`):

```mermaid
flowchart TD
    Rep["Sales Representative (Browser)"]
    UI["Client Workspace (components/workspace/*)"]
    API["Next.js App Router API (/api/chat, /api/deals, /api/interactions, /api/memory, /api/intelligence)"]
    Services["Backend Services & Orchestrator (lib/server/services/*, lib/server/orchestration/*)"]
    LLM["Server LLM Provider Abstraction (lib/server/llm/*)"]
    DB[("SQLite Repositories (lib/server/db/sqlite.ts, lib/server/repositories/*)")]
    HS["Server-Only Hindsight SDK Layer (lib/server/hindsight/*)"]
    Cloud["Hindsight Cloud API (api.hindsight.vectorize.io)"]
    DealBank[("Per-Deal Bank: dealpulse-deal-<id>")]
    BaselineBank[("Ephemeral Baseline Bank: dealpulse-baseline-<uuid>")]

    Rep --> UI
    UI --> API
    API --> Services
    Services --> DB
    Services --> LLM
    Services --> HS
    LLM --> HS
    HS --> Cloud
    Cloud --> DealBank
    Cloud --> BaselineBank
    DealBank --> HS
    BaselineBank --> HS
    HS --> DB
    Services --> UI
```

---

## Hindsight Memory Design

### 1. Per-Deal Memory Bank Isolation (`lib/server/hindsight/banks.ts`)
- Every deal resolves server-side to a deterministic bank ID: `dealpulse-deal-<id>`.
- Client requests never supply arbitrary bank IDs.
- `ensureDealBank()` verifies bank existence via `getBankConfig(bankId)` before calling `createBank()` with deal-specific `retainMission` and `reflectMission`.

### 2. Separation of Operational State vs. Semantic Memory

| Layer | Responsibility |
|---|---|
| **SQLite (`lib/server/db/sqlite.ts`)** | Deals, stages, values, stakeholders, interaction records, `chat_messages`, `hindsight_bank_id` mappings, `memory_sync_status`, `memory_operations` audit logs, `recommendations`, and `activity_events`. |
| **Hindsight (`lib/server/hindsight/*`)** | Fact extraction (`retain()`), multi-strategy retrieval (`recall()`), entity observation consolidation, and memory-grounded synthesis (`reflect()`). |

### 3. Truthful Retain, Recall & Chat Flows
- **Retain (`lib/server/hindsight/retain.ts`):** Interactions are saved to SQLite first as `unsynced` and marked `synced` only when `client.retain()` confirms `success === true`. Failures preserve unsaved user input and enable safe retries via `POST /api/interactions/[id]/retry`.
- **Chat (`lib/server/services/chat.service.ts`):** User questions trigger `recall()` + `SalesIntelligenceProvider.generate()` (defaulting to `HindsightReflectProvider`, with optional `ExternalOpenAICompatibleProvider` fallback via `LLM_API_KEY`) without polluting the deal bank with question text.
- **Before vs. After (`lib/server/orchestration/dealpulse-agent.ts`):** Runs `reflectStatelessBaseline()` against a temporary empty bank (`dealpulse-baseline-<id>-<uuid>`, deleted in `finally`) alongside `reflectWithDealMemory()` on `dealpulse-deal-<id>`.

---

## API Reference

| Endpoint | Method | Responsibility |
|---|---|---|
| `/api/chat` | `GET`, `POST` | Fetch deal chat history or process a memory-grounded sales chat turn |
| `/api/deals` | `GET`, `POST` | List/filter deals with memory stats or create a deal + verify its bank |
| `/api/deals/[id]` | `GET`, `PATCH` | Retrieve full deal workspace context or update deal fields |
| `/api/deals/[id]/stakeholders` | `POST` | Add a stakeholder to a deal |
| `/api/deals/[id]/sync` | `POST` | Retain all pending/failed interactions for a deal |
| `/api/interactions` | `GET`, `POST` | List recent interactions or log + retain an interaction |
| `/api/interactions/[id]/retry` | `POST` | Retry Hindsight retention for a failed/unsynced interaction |
| `/api/memory/recall` | `POST` | Run a manual Hindsight `recall()` query against a deal bank |
| `/api/memory/operations` | `GET` | Fetch sanitized `memory_operations` audit logs |
| `/api/memory/seed` | `POST` | Seed the 3 illustrative deals and retain them if credentials exist |
| `/api/intelligence/compare` | `POST` | Execute the live Before vs. After comparison |
| `/api/intelligence/tools` | `POST` | Run one of the 5 memory-grounded sales intelligence tools |
| `/api/health` | `GET` | Safe status check (database, Hindsight reachability, credential booleans) |

---

## Repository Structure

```text
app/
  api/                    # Next.js App Router HTTP endpoints
  workspace/              # Chat-first Sales Assistant + Live Memory Inspector
  deals/                  # Pipeline directory and /deals/[id] workspace
  interactions/           # Structured interaction logger
  intelligence/           # Before/After comparison + 5 intelligence tools
  memory/                 # Dedicated Memory Intelligence Inspector
  settings/               # Safe health diagnostics and seed/sync controls
components/
  workspace/              # Chat-first UI (SalesChat, ChatComposer, MemoryInspector)
  deals/                  # Deal directory & detail panels
  interactions/           # Interaction logger form
  intelligence/           # Before/After & sales tools UI
  memory/                 # Standalone inspector UI
  settings/               # Health status UI
  layout/ & ui/           # Wordmark, responsive shell, badges, skeletons
lib/
  server/
    config/env.ts         # Server-only Zod environment configuration
    db/sqlite.ts          # node:sqlite WAL connection & schema initialization
    hindsight/            # Server-only Hindsight client, banks, retain, recall, reflect, health, errors
    llm/                  # SalesIntelligenceProvider abstraction & prompt builders
    orchestration/        # Before/After & intelligence tool orchestration
    repositories/         # Deals, interactions, chat, memory_operations, activity SQLite repos
    services/             # Chat, deal, interaction, and memory application services
    validation/           # Zod request schemas
data/seed-deals.ts        # Idempotent 3-deal synthetic demo dataset
scripts/
  seed.ts                 # CLI seed & retain script
  test-hindsight-live.ts  # Live Hindsight Cloud smoke & cross-deal isolation test
tests/dealpulse.test.ts   # Boundary, validation, database, API, and orchestration tests
types/                    # Shared TypeScript interfaces
submission/               # Content drafts, video scripts, screenshots, and checklists
```

---

## Getting Started

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
```bash
cp .env.example .env.local
```

Edit `.env.local`:
```env
HINDSIGHT_API_URL=https://api.hindsight.vectorize.io
HINDSIGHT_API_KEY=your_hindsight_api_key_here

DATABASE_URL=./data/dealpulse.db

# Optional external OpenAI-compatible LLM fallback (defaults to Hindsight reflect)
LLM_API_KEY=
LLM_BASE_URL=
LLM_MODEL=

# Optional API/browser access token. Production fails closed if unset.
DEALPULSE_ACCESS_TOKEN=
DEALPULSE_SESSION_TTL_SECONDS=28800
```

> **Security:** `.env.local` and `data/*.db*` are excluded by `.gitignore`. Never commit API keys or expose credentials via `NEXT_PUBLIC_*`.

### 3. Seed demo deals & retain into Hindsight Cloud
```bash
npm run seed
```
This idempotently creates three clearly labeled **Illustrative** B2B deals—including the **Helios Grid Analytics** acceptance scenario (`$165,000` budget ceiling, `Snowflake Cortex` / `Databricks LakehouseIQ` evaluation, and CISO `SOC 2 Type II` + `SAML SSO` requirements)—and retains all 6 interactions into their isolated Hindsight banks when `HINDSIGHT_API_KEY` is configured.

### 4. Start the development server
```bash
npm run dev
```
Visit `http://localhost:3000` (landing) or `http://localhost:3000/workspace` (Sales Chat + Memory Inspector).

---

## Automated Tests & Live Verification

```bash
npx tsc --noEmit   # Strict TypeScript check
npm test           # Vitest suite (10/10 passing: boundary checks, Zod, SQLite, API routes, mocked Hindsight)
npm run lint       # ESLint check
npm run build      # Production Next.js Turbopack build
npm run test:live  # Live Hindsight Cloud smoke + cross-deal isolation test
```

### Live Hindsight Cloud Test Coverage (`npm run test:live`)
`scripts/test-hindsight-live.ts` verifies against the live Hindsight Cloud API (`api_version=1.3.0`):
1. `getVersion()` connectivity check.
2. Creation of two isolated test banks (`bankA` and `bankB`).
3. Retaining a unique synthetic fact into `bankA`.
4. Polling `recall()` on `bankA` until the retained fact is retrieved.
5. Querying `bankB` and asserting `0` leaked facts from `bankA`.
6. Running `reflect()` on `bankA` with `based_on` fact citations, followed by cleanup of both test banks.

---

## Known Limitations

- **Ephemeral Serverless Hosting & SQLite:** `./data/dealpulse.db` uses Node.js `node:sqlite` WAL storage, which persists across local or VM/container restarts with a mounted disk, but would reset on stateless serverless platforms without an attached volume or managed Postgres/LibSQL database.
- **Live Credential Requirement:** When `HINDSIGHT_API_KEY` is missing, DealPulse intentionally surfaces explicit `Not Retained` / `Key Missing` states rather than fabricating AI memory or faking recommendations.
