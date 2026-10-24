# CompeteIntel: Comprehensive Project Fact Sheet & System Reference

> **Document Type:** Read-Only Source Code & Architecture Reference  
> **Target System:** CompeteIntel (Competitive Intelligence SaaS Platform)  
> **Repository Root:** `c:\Users\sanjay\Downloads\research`  
> **Audit Date:** October 2026  
> **Audit Scope:** Complete codebase review across routing, components, agent loops, security controls, external APIs, and git history.  
> **Confidentiality Notice:** Strictly zero secrets are output in this document. All references adhere strictly to variable names, file paths, and line numbers.

---

## 1. Product Flow

CompeteIntel automates the end-to-end competitive intelligence lifecycle, taking a user from an initial company domain or business URL to an interactive multi-dimension competitor dossier and conversational AI advisor.

```
Landing Page (Search / Domain Entry)
         │
         ▼
[Guest Audit Gate Check] ──── Exceeded ───► [Auth Modal (Login / Sign Up)]
         │ Allowed
         ▼
Step 1: Company Resolution & Classification (/api/resolve-business, /api/classify)
         │
         ▼
Step 2: Competitor Discovery & Selection (/api/discover)
         │ User selects 1-4 competitors (or inputs custom domains)
         ▼
Step 3: Multi-Domain Scraping & Extraction (/api/scrape, /api/extract)
         │
         ▼
Completion: Cookie & IP Marking (/api/guest-audit/complete)
         │
         ▼
Report Views (Dashboard, Feature Grid, Pricing Matrix, Geo/Tech Map, Dossiers)
         │
         ├──► Export (Print-to-PDF, JSON Download)
         ├──► Share (Link Generation with localStorage state)
         └──► Strategic Advisor Chat (/api/advisor-chat or /api/advisor-chat-langchain)
```

### 1.1 Landing Page Experience
* **Entry Points:** [`src/app/page.tsx`](file:///c:/Users/sanjay/Downloads/research/src/app/page.tsx#L1-L150) and [`src/components/landing-view.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/landing-view.tsx#L1-L280).
* **Components:** Hero section with interactive constellation radar visualization ([`src/components/landing-constellation.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/landing-constellation.tsx#L1-L260)), interactive business URL input with instant URL sanitization, industry vertical quick-pick chips, and feature showcase bento cards.
* **Audit Initiation:** When a user enters a business domain and clicks "Analyze Competitors", the application checks the guest audit eligibility gate before launching the analysis wizard.

### 1.2 The Guest Free-Audit Gate
* **Enforcement Files:** [`src/lib/guestAudit.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/guestAudit.ts#L1-L169), [`src/app/api/guest-audit/status/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/guest-audit/status/route.ts#L1-L36), [`src/app/api/guest-audit/complete/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/guest-audit/complete/route.ts#L1-L48).
* **Bypass Condition:** Authenticated users with a valid Supabase session cookie (`competeintel_session`) completely bypass the guest audit gate.
* **Tracking Strategy for Unauthenticated Visitors:**
  1. **Signed Cookie Check:** Reads `guest_audit_used` cookie. Validates HMAC-SHA256 signature against the cookie payload (`guest_audit_used:<timestamp>:<signature>`).
  2. **IP Tracking Check:** Extracts client IP (from `x-forwarded-for`, `x-real-ip`, or `cf-connecting-ip`). Checks whether the IP is present in Upstash Redis (`guest_audit:ip:<ip_hash>`) with a 1-year TTL, or an in-memory `Set` if Redis is unavailable.
* **Enforcement Points:**
  - Client-side: Checks `/api/guest-audit/status` prior to starting the wizard. If exhausted, triggers [`src/components/auth-modal.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/auth-modal.tsx#L1-L366).
  - Server-side: Enforced inside [`src/app/api/classify/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/classify/route.ts#L22-L34) and [`src/app/api/resolve-business/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/resolve-business/route.ts#L22-L34). If blocked, responds with HTTP 403 `{"error": "GUEST_LIMIT_REACHED"}`.
* **Completion Gate:** Upon finishing Step 3 of the audit, [`src/components/analysis-wizard.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/analysis-wizard.tsx#L688-L701) calls `POST /api/guest-audit/complete` to set the signed HTTP-only cookie and register the client IP.

### 1.3 Audit Wizard Journey
Managed in [`src/components/analysis-wizard.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/analysis-wizard.tsx#L1-L1500):
1. **Classify & Resolve (Step 1):**
   - User submits target URL or brand domain.
   - Calls `POST /api/resolve-business` to determine company name, description, industry vertical, and headquarters location using Gemini with Google Search Grounding.
   - Calls `POST /api/classify` to extract target customer segment (B2B, B2C, Enterprise, SMB) and core product categories.
2. **Discover & Select (Step 2):**
   - Calls `POST /api/discover` using real-time search grounding to uncover direct, indirect, and aspirational competitors.
   - Competitor cards are displayed with overlap scores, primary battlegrounds, and known URLs.
   - Users can select 1 to 4 competitors from the discovered list or enter custom competitor domain names manually.
3. **Scrape & Extract (Step 3):**
   - For each selected domain, calls `POST /api/scrape` (powered by Context.dev SDK or markdown fallback) to fetch website content.
   - Dispatches `POST /api/extract` per scraped website to extract structured comparison data:
     - Pricing tiers and model (Freemium, Per-seat, Flat rate, Usage-based, Enterprise quote).
     - Target audience profiles.
     - Core features and capabilities.
     - Strengths and documented weaknesses / limitations.
     - Tech stack fingerprints.
     - Data status determination (`verified`, `limited data`, `unreachable`).

### 1.4 Report Views, Export & Sharing
* **Report Views:** Managed in [`src/components/comparison-view.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/comparison-view.tsx#L1-L860) and [`src/components/advisor-workspace.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/advisor-workspace.tsx#L1-L590):
  - **Executive Summary:** Overlap index, positioning summary, competitive threats, and strategic opportunities.
  - **Feature Matrix:** Side-by-side feature comparison grid with status indicators (supported, partial, absent).
  - **Pricing Breakdown:** Plan tiers, starter prices, enterprise gates, and pricing model comparisons.
  - **Geographic & Tech Landscape:** Interactive map ([`src/lib/geocoding.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/geocoding.ts#L1-L31)) and tech stack radar breakdown.
  - **Competitor Dossiers:** In-depth individual profile cards per competitor with source citations and data status indicators.
* **Export Capabilities:**
  - **Print / PDF Export:** Dedicated print media CSS styles (`@media print` in [`src/app/globals.css`](file:///c:/Users/sanjay/Downloads/research/src/app/globals.css#L180-L245)) allowing formatted PDF generation via `window.print()`.
  - **JSON Export:** Downloads client state as a formatted `.json` file using an in-memory `Blob` and virtual download anchor.
* **Sharing Mechanism:**
  - Encodes the report identifier into the query string (`/?report=<reportId>`) or dedicated route [`src/app/advisor/[reportId]/page.tsx`](file:///c:/Users/sanjay/Downloads/research/src/app/advisor/[reportId]/page.tsx#L1-L48).
  - Persists report data in browser `localStorage` keyed by `competeintel:advisor-report:<reportId>`.
* **Advisor Chat:**
  - Real-time interactive side-panel ([`src/components/advisor-chat-panel.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/advisor-chat-panel.tsx#L1-L480)) allowing users to interrogate the competitive report using natural language.

---

## 2. Architecture

### 2.1 Component Architecture & Data Flow

```mermaid
flowchart TD
    subgraph Client ["Client Browser (Next.js 16 / React 19)"]
        UI_Landing["Landing View & Constellation"]
        UI_Wizard["Analysis Wizard (Steps 1-3)"]
        UI_Report["Comparison & Dashboard View"]
        UI_Advisor["Advisor Chat Panel"]
        Storage["localStorage (competeintel:advisor-report:*)"]
        AuthCtx["AuthContext (Supabase Client Session)"]
    end

    subgraph Edge ["Next.js App Router (Serverless API Routes)"]
        GW_Auth["Auth Routes (/api/auth/*)"]
        GW_Guest["Guest Audit Gate (/api/guest-audit/*)"]
        GW_Classify["Classify & Resolve (/api/classify, /api/resolve-business)"]
        GW_Discover["Discover Route (/api/discover)"]
        GW_Scrape["Scrape Route (/api/scrape)"]
        GW_Extract["Extract Route (/api/extract)"]
        GW_Advisor["Advisor Chat Route (/api/advisor-chat)"]
        GW_LangChain["Experimental LangChain (/api/advisor-chat-langchain)"]
    end

    subgraph Security ["Security & State Layer"]
        RateLimiter["Upstash Redis / In-Memory Rate Limiter"]
        GuestStore["Upstash Redis IP Store / Signed Cookies"]
        SupabaseAuth["Supabase Authentication Service"]
    end

    subgraph External ["External AI & Scraping APIs"]
        Gemini["Google Gemini (Search Grounding & Inference)"]
        Groq["Groq / Experiential Labs API"]
        Tavily["Tavily Search Engine API"]
        ContextDev["Context.dev Web Scraping API"]
    end

    UI_Landing --> AuthCtx
    UI_Landing --> UI_Wizard
    UI_Wizard --> GW_Guest
    UI_Wizard --> GW_Classify
    UI_Wizard --> GW_Discover
    UI_Wizard --> GW_Scrape
    UI_Wizard --> GW_Extract
    UI_Wizard --> Storage
    Storage --> UI_Report
    UI_Report --> UI_Advisor
    UI_Advisor --> GW_Advisor

    GW_Classify --> RateLimiter
    GW_Discover --> RateLimiter
    GW_Extract --> RateLimiter
    GW_Scrape --> RateLimiter
    GW_Advisor --> RateLimiter
    GW_Guest --> GuestStore

    GW_Auth --> SupabaseAuth
    GW_Classify --> Gemini
    GW_Discover --> Gemini
    GW_Extract --> Gemini
    GW_Scrape --> ContextDev
    GW_Advisor --> Groq
    GW_Advisor --> Tavily
    GW_Advisor --> Gemini
    GW_LangChain --> Groq
```

### 2.2 Complete API Routes Table

| Path | Method | Auth Required | Rate Limit | Input Validation | External Services Called | Source File |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/auth/login` | POST | Public | 10 req / 5 min | `LoginSchema` (`email`, `password`) | Supabase Auth (`signInWithPassword`) | [`src/app/api/auth/login/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/auth/login/route.ts#L1-L75) |
| `/api/auth/signup` | POST | Public | 5 req / 10 min | `SignupSchema` (`email`, `password`, `name`) | Supabase Auth (`signUp`) | [`src/app/api/auth/signup/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/auth/signup/route.ts#L1-L71) |
| `/api/auth/logout` | POST | Public / Session | None | None | Supabase Auth (`signOut`) | [`src/app/api/auth/logout/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/auth/logout/route.ts#L1-L13) |
| `/api/auth/me` | GET | Public / Session | None | None (Checks cookie) | Supabase Auth (`getUser`) | [`src/app/api/auth/me/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/auth/me/route.ts#L1-L19) |
| `/api/auth/callback` | GET | Public (OAuth) | None | URL Query Params (`code`, `next`) | Supabase Auth (`exchangeCodeForSession`) | [`src/app/api/auth/callback/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/auth/callback/route.ts#L1-L78) |
| `/api/guest-audit/status` | GET | Public | None | Cookie & IP check | Upstash Redis | [`src/app/api/guest-audit/status/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/guest-audit/status/route.ts#L1-L36) |
| `/api/guest-audit/complete` | POST | Public | None | None | Upstash Redis | [`src/app/api/guest-audit/complete/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/guest-audit/complete/route.ts#L1-L48) |
| `/api/resolve-business` | POST | Guest Gate / Auth | 20 req / 1 min | `ResolveBusinessSchema` (`url`) | Google Gemini (`@google/genai`) | [`src/app/api/resolve-business/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/resolve-business/route.ts#L1-L102) |
| `/api/classify` | POST | Guest Gate / Auth | 20 req / 1 min | `ClassifySchema` (`url`, `name`, `description`) | Google Gemini (fallback to Groq) | [`src/app/api/classify/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/classify/route.ts#L1-L115) |
| `/api/discover` | POST | No Strict Gate | 10 req / 1 min | `DiscoverSchema` (`url`, `name`, `industry`, `productCategory`) | Google Gemini + Search Grounding (fallback Groq) | [`src/app/api/discover/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/discover/route.ts#L1-L142) |
| `/api/scrape` | POST | No Gate | 30 req / 1 min | `ScrapeSchema` (`url`) | Context.dev REST API / SDK (fallback direct fetch) | [`src/app/api/scrape/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/scrape/route.ts#L1-L144) |
| `/api/extract` | POST | No Gate | 30 req / 1 min | `ExtractSchema` (`competitorUrl`, `scrapedContent`, `targetCompany`) | Google Gemini (fallback to Groq) | [`src/app/api/extract/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/extract/route.ts#L1-L193) |
| `/api/advisor-chat` | POST | Auth Required | 15 req / 1 min | `AdvisorChatSchema` (`messages`, `reportContext`, `modelProvider`) | Groq / Experiential Labs, Tavily, Gemini | [`src/app/api/advisor-chat/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/advisor-chat/route.ts#L1-L115) |
| `/api/advisor-chat-langchain` | POST | Auth Required | 15 req / 1 min | `AdvisorChatSchema` (`messages`, `reportContext`) | LangChain (`@langchain/groq`, `@langchain/openai`), Tavily | [`src/app/api/advisor-chat-langchain/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/advisor-chat-langchain/route.ts#L1-L127) |
| `/api/health/rate-limit` | GET | Public | None | None | Upstash Redis ping | [`src/app/api/health/rate-limit/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/health/rate-limit/route.ts#L1-L26) |

---

## 3. AI Models and Providers

CompeteIntel implements a multi-provider fallback hierarchy across Google Gemini, Groq / Experiential Labs, Tavily Search, and Context.dev.

### 3.1 Model Invocations and Purpose Table

| File Path & Function | Provider | Model ID / Engine | Purpose | Timeout | Fallback Chain |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`src/app/api/resolve-business/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/resolve-business/route.ts#L45-L75)<br>`POST` handler | Google Gemini | `gemini-2.5-flash` | Extracts business name, description, industry, headquarters, and offerings from raw URL | 25s per attempt | Fallback models: `gemini-2.5-flash-lite`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-2.5-pro`, `gemini-flash-latest` |
| [`src/app/api/classify/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/classify/route.ts#L45-L95)<br>`POST` handler | Google Gemini | `gemini-2.5-flash` | Classifies target business into B2B/B2C, industry vertical, and product categories | 25s | Groq fallback chain (`gpt-6-astra` via Experiential Labs, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`) |
| [`src/app/api/discover/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/discover/route.ts#L50-L130)<br>`POST` handler | Google Gemini | `gemini-2.5-flash` with Google Search Grounding (`googleSearch: {}`) | Real-time discovery of direct, indirect, and aspirational competitors | 7s per attempt, 22s total | Groq fallback models (`gpt-6-astra`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `groq/compound-mini`) |
| [`src/app/api/extract/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/extract/route.ts#L70-L170)<br>`POST` handler | Google Gemini | `gemini-2.5-flash` | Structured JSON extraction of pricing, features, target audience, strengths, weaknesses | 25s | Groq fallback chain (`gpt-6-astra`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`) -> Deterministic heuristic extractor |
| [`src/app/api/scrape/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/scrape/route.ts#L40-L120)<br>`POST` handler | Context.dev | `context.dev` REST API / SDK | Clean web scraping and markdown conversion of competitor landing pages | 15s | Fallback to direct raw HTML `fetch` + regex text extraction |
| [`src/lib/geminiSearch.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/geminiSearch.ts#L10-L40)<br>`getGroundedContext` | Google Gemini | `gemini-2.5-flash` with Google Search Grounding | Live web grounding tool for competitor data queries | 25s | Fails open with empty context |
| [`src/lib/tavilySearch.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/tavilySearch.ts#L1-L93)<br>`searchTavily` | Tavily | Tavily Search REST API (`https://api.tavily.com/search`) | Web search tool called by advisor agent for current market data | 15s | Returns empty results array on failure |
| [`src/lib/advisorModel.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModel.ts#L320-L450)<br>`generateAdvisorResponse` | Groq / Experiential Labs | Primary: `gpt-6-astra`<br>Failover: `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `groq/compound-mini`, `qwen/qwen3.6-27b` | Multi-turn tool-calling agent responding to strategic questions with citations | 30s | Gemini fallback chain (`gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-3.7-flash`, etc.) |
| [`src/lib/advisorModel.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModel.ts#L540-L595)<br>`verifyAdvisorResponse` | Groq / Experiential Labs / Gemini | `gpt-6-astra` or `gemini-2.5-flash` | Verifier agent: audits response against report context to prevent hallucination of un-audited or thin-data entities | 12s | Fails open: returns unverified response if verifier times out |
| [`src/lib/advisorModelLangChain.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModelLangChain.ts#L340-L460)<br>`generateAdvisorResponseLangChain` | LangChain (`@langchain/groq` / `@langchain/openai`) | `gpt-6-astra` or Groq models via LangChain ChatOpenAI / ChatGroq | Experimental agent using LangChain ReAct abstraction | 30s | Gemini fallback via `@google/genai` |

---

## 4. Agents

The platform incorporates two distinct agent loops: the **Advisor Tool-Calling Agent** and the **Fact-Checking Verifier Agent**.

### 4.1 Advisor Tool-Calling Agent Loop
* **Implementation:** [`src/lib/advisorModel.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModel.ts#L220-L460) and experimental [`src/lib/advisorModelLangChain.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModelLangChain.ts#L250-L480).
* **Execution Flow:**
  1. The agent is initialized with system instructions containing the complete audit report JSON context (`reportContext`).
  2. Tools registered with the model:
     - `search_web`: Queries Tavily Search API for fresh competitor updates, pricing changes, and news ([`src/lib/tavilySearch.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/tavilySearch.ts#L10-L60)).
     - `deep_search`: Calls Google Gemini Grounding API to fetch factual web context ([`src/lib/geminiSearch.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/geminiSearch.ts#L10-L40)).
  3. **Turn Execution:** Supports up to 4 iterative turns (`MAX_AGENT_TURNS = 4`). If the model outputs a `tool_calls` payload, the server invokes the matching tool, appends the tool response as a role `tool` message, and re-invokes the model.
  4. Once a final text answer without tool calls is produced, the output proceeds directly to the Verifier Agent.

### 4.2 Verifier Agent & Retry Loop
* **Implementation:** [`src/lib/advisorModel.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModel.ts#L540-L595).
* **Verification Objective:** Audits whether the generated answer makes unsubstantiated claims regarding competitors with limited audit data, unreachable sites, or competitors not included in the audit.
* **Competitor Data Status Classifications:**
  - `verified`: Website scraped successfully and comprehensive structured dimensions were extracted.
  - `limited data` (or `thin`): Website scraping produced partial or low-density content; claims must carry qualifying language.
  - `unreachable`: Target website returned 4xx/5xx or blocked scraping; facts cannot be asserted as definitive.
  - `not in audit`: Entities mentioned in user queries that were not part of the active audit report.
* **Verification Evaluation & Retry Behavior:**
  - The Verifier agent evaluates the drafted text against the structured `reportContext` and status categories.
  - Output is formatted as JSON:
    ```json
    {
      "verified": boolean,
      "issues": string[],
      "retryInstruction": string | null
    }
    ```
  - **Single Retry Loop:** If `verified === false` and `retryInstruction` is present, the Advisor agent re-executes with the correction prompt injected into the context.
  - **Fail-Open Reliability:** The verifier has a strict 12-second timeout. If the verifier fails or times out, the system accepts the drafted response rather than degrading user experience.

---

## 5. Tech Stack

### 5.1 Package Dependencies and Versions
Sourced directly from [`package.json`](file:///c:/Users/sanjay/Downloads/research/package.json#L11-L49):

| Package Name | Version in package.json | Classification | Purpose |
| :--- | :--- | :--- | :--- |
| `next` | `^16.3.5` | Dependency | Full-stack React framework (App Router) |
| `react` | `19.2.4` | Dependency | UI library |
| `react-dom` | `19.2.4` | Dependency | DOM renderer |
| `@google/genai` | `^2.12.0` | Dependency | Official Google Gemini SDK |
| `langchain` | `^1.5.10` | Dependency | LLM orchestration and ReAct agent primitives |
| `@langchain/core` | `^1.2.9` | Dependency | Core abstractions for LangChain |
| `@langchain/groq` | `^1.3.1` | Dependency | Groq model bindings for LangChain |
| `@langchain/openai` | `^1.5.11` | Dependency | OpenAI-compatible endpoint bindings |
| `@supabase/supabase-js` | `^2.115.0` | Dependency | Supabase client SDK |
| `@supabase/ssr` | `^0.12.5` | Dependency | Supabase SSR cookie and session management |
| `@upstash/redis` | `^1.38.4` | Dependency | Upstash Redis REST client |
| `@upstash/ratelimit` | `^2.0.8` | Dependency | Sliding window rate limiting algorithms |
| `zod` | `^4.5.4` | Dependency | Schema declaration and input validation |
| `context.dev` | `^2.5.0` | Dependency | Context.dev web scraper SDK |
| `three` | `^0.186.1` | Dependency | 3D rendering for radar scanner and constellation |
| `framer-motion` | `^12.42.2` | Dependency | Declarative UI animations |
| `leaflet` | `^1.9.4` | Dependency | Interactive competitor headquarters maps |
| `d3-geo` | `^3.1.1` | Dependency | GeoJSON projection math |
| `react-simple-maps` | `^3.0.0` | Dependency | SVG map visualizations |
| `clsx` | `^2.1.1` | Dependency | Class name concatenation |
| `tailwind-merge` | `^3.6.0` | Dependency | Tailwind utility conflict resolution |
| `lucide-react` | `^1.25.0` | Dependency | Icon system |
| `tailwindcss` | `^4` | DevDependency | Utility-first CSS framework (v4) |
| `@tailwindcss/postcss` | `^4` | DevDependency | PostCSS plugin for Tailwind v4 |
| `typescript` | `^5` | DevDependency | Static typing |
| `eslint` | `^9` | DevDependency | Code quality and linting |
| `eslint-config-next` | `16.2.10` | DevDependency | Next.js lint configurations |
| `playwright` | `^1.62.1` | DevDependency | End-to-end browser automation framework |

### 5.2 Hosting, Auth, Storage & Infrastructure
* **Hosting:** Vercel serverless platform configured via [`vercel.json`](file:///c:/Users/sanjay/Downloads/research/vercel.json#L1-L5).
* **Authentication:** Supabase Auth for identity management, coupled with a custom HMAC-SHA256 session token stored in an HTTP-only cookie (`competeintel_session`).
* **Persistent Storage:**
  - Audit Reports: Client-side browser `localStorage` and `sessionStorage`.
  - Rate Limiting & Guest Tracking: Upstash Redis (distributed KV) with memory-safe fallbacks.
  - User Accounts: Supabase PostgreSQL database managed by Supabase Auth engine.
* **Rate Limiting:** Upstash Ratelimit implementing sliding window counters per client IP and route.

---

## 6. Environment Variables

All variables referenced across the source code:

| Variable Name | Required / Optional | Single-Line Purpose | Source Reference |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | **Required** | Google AI Studio API key used for Gemini classification, discovery, and extraction | [`src/lib/geminiFallback.ts:7`](file:///c:/Users/sanjay/Downloads/research/src/lib/geminiFallback.ts#L7) |
| `GROQ_API_KEY` | **Optional** | API key for Groq Cloud inference fallback and primary advisor agent chat | [`src/lib/advisorModel.ts:16`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModel.ts#L16) |
| `EXPLABS_API_KEY` | **Optional** | API key for Experiential Labs API endpoint (`https://api.experientiallabs.ai/v1`) | [`src/lib/advisorModel.ts:342`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModel.ts#L342) |
| `TAVILY_API_KEY` | **Optional** | Search API key for Tavily used by advisor tool-calling agent | [`src/lib/tavilySearch.ts:11`](file:///c:/Users/sanjay/Downloads/research/src/lib/tavilySearch.ts#L11) |
| `CONTEXT_API_KEY` | **Optional** | API key for Context.dev scraping service | [`src/app/api/scrape/route.ts:45`](file:///c:/Users/sanjay/Downloads/research/src/app/api/scrape/route.ts#L45) |
| `CONTEXT_DEV_API_KEY` | **Optional** | Alternative key alias for Context.dev web scraper | [`src/app/api/scrape/route.ts:45`](file:///c:/Users/sanjay/Downloads/research/src/app/api/scrape/route.ts#L45) |
| `NEXT_PUBLIC_SUPABASE_URL` | **Required** | Public HTTPS endpoint for Supabase project instance | [`src/lib/supabase/client.ts:4`](file:///c:/Users/sanjay/Downloads/research/src/lib/supabase/client.ts#L4) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Required** | Public anonymous JWT key for client-side Supabase requests | [`src/lib/supabase/client.ts:5`](file:///c:/Users/sanjay/Downloads/research/src/lib/supabase/client.ts#L5) |
| `SESSION_SECRET` | **Required in Prod** | Cryptographic secret for signing session cookies and guest audit tokens | [`src/lib/auth.ts:17`](file:///c:/Users/sanjay/Downloads/research/src/lib/auth.ts#L17) |
| `UPSTASH_REDIS_REST_URL` | **Optional** | Upstash Redis REST endpoint for distributed rate limiting | [`src/lib/rateLimit.ts:17`](file:///c:/Users/sanjay/Downloads/research/src/lib/rateLimit.ts#L17) |
| `UPSTASH_REDIS_REST_TOKEN` | **Optional** | Authentication token for Upstash Redis REST API | [`src/lib/rateLimit.ts:18`](file:///c:/Users/sanjay/Downloads/research/src/lib/rateLimit.ts#L18) |
| `KV_REST_API_URL` | **Optional** | Vercel KV URL alias for Redis rate limiting | [`src/lib/rateLimit.ts:17`](file:///c:/Users/sanjay/Downloads/research/src/lib/rateLimit.ts#L17) |
| `KV_REST_API_TOKEN` | **Optional** | Vercel KV token alias for Redis rate limiting | [`src/lib/rateLimit.ts:18`](file:///c:/Users/sanjay/Downloads/research/src/lib/rateLimit.ts#L18) |

---

## 7. Security and Reliability Controls

### 7.1 Authentication & Session Security
* **Timing-Safe HMAC Signatures:** Session tokens follow `userId:expiresAt:signature`. Verification in [`src/lib/auth.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/auth.ts#L42-L65) uses `crypto.timingSafeEqual` to thwart timing side-channel attacks.
* **Strict Startup Checking:** [`src/lib/auth.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/auth.ts#L16-L22) throws an immediate runtime exception if `SESSION_SECRET` is unset rather than failing silently.
* **Cookie Protections:** Auth cookies and guest audit cookies enforce `HttpOnly`, `SameSite=Lax`, and `Secure` attributes in production environments.

### 7.2 Input Validation
* **Zod Schemas Across All Mutation Endpoints:** All requests must conform to strict Zod schemas:
  - `LoginSchema`, `SignupSchema` in auth routes.
  - `ClassifySchema` (`url`, `name`, `description`).
  - `DiscoverSchema` (`url`, `name`, `industry`, `productCategory`).
  - `ScrapeSchema` (`url` with regex validation for valid HTTP/HTTPS schemes).
  - `ExtractSchema` (`competitorUrl`, `scrapedContent`, `targetCompany`).
  - `AdvisorChatSchema` (`messages`, `reportContext`).
* **URL Sanitization:** Automatic prefixing of `https://` and strip-down of malicious URI schemes (`javascript:`, `data:`, `file:`) implemented in [`src/lib/utils.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/utils.ts#L10-L33).

### 7.3 Rate Limiting Architecture
* **Distributed Sliding Window:** Handled by [`src/lib/rateLimit.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/rateLimit.ts#L1-L102) using `@upstash/ratelimit`.
* **Graceful In-Memory Fallback:** If Upstash Redis credentials are not provided or if the Redis network call fails, the rate limiter automatically falls back to an in-memory sliding window map (`memoryRateLimiter`), ensuring routes remain functional in local and air-gapped environments.

### 7.4 Error Sanitization & Secret Hygiene
* **Sanitized Client Errors:** Server routes wrap external API errors in try/catch blocks, outputting generic error descriptions (e.g., `"Failed to analyze competitor"`) rather than leaking upstream stack traces, database details, or raw vendor error objects.
* **Zero Secret Logging:** Logger invocations in API handlers output message structures, IP hashes, and status codes; raw API keys and credentials are never passed to console outputs.

### 7.5 Network Timeouts & Resiliency
* **AbortControllers Everywhere:** Outbound HTTP requests use explicit `AbortController` timeouts:
  - Gemini inference: 25 seconds per attempt.
  - Groq fallback inference: 20 seconds.
  - Discover route: 7 seconds per model attempt, 22 seconds total ceiling.
  - Tavily search: 15 seconds.
  - Context.dev scraping: 15 seconds.
  - Verifier agent: 12 seconds with fail-open guarantee.

### 7.6 XSS & Content Security
* **React JSX Native Escaping:** All scraped website markdown and extracted competitor descriptions are rendered through React JSX string interpolation, preventing raw HTML script execution.
* **SVG Vector Sanitization:** Interactive constellation radar components construct SVG elements programmatically via React state rather than parsing arbitrary unsanitized SVG strings.

---

## 8. Test Evidence

A comprehensive audit of repository files reveals the following test and verification status:

### 8.1 Committed Test Files
* **Unit & Integration Tests:** There are currently **no** `*.test.ts`, `*.test.tsx`, `*.spec.ts`, or `*.spec.tsx` test files committed to the repository.
* **Test Runner Configuration:** `package.json` contains no test runner script (e.g., `"test": "jest"` or `"test": "vitest"`).
* **Playwright Dependency:** `playwright` (`^1.62.1`) is installed under `devDependencies` in [`package.json`](file:///c:/Users/sanjay/Downloads/research/package.json#L45), but no `playwright.config.ts` or end-to-end test suites are tracked in the repository.

### 8.2 Performance and Benchmark Artifacts
* Two raw Lighthouse audit reports are present in the repository root (currently untracked):
  1. [`lighthouse-desktop.json`](file:///c:/Users/sanjay/Downloads/research/lighthouse-desktop.json): Synthetic Lighthouse audit recording performance, accessibility, best practices, and SEO benchmarks for desktop viewports.
  2. [`lighthouse-mobile.json`](file:///c:/Users/sanjay/Downloads/research/lighthouse-mobile.json): Synthetic Lighthouse audit recording performance and responsiveness for mobile viewports.

### 8.3 Git History Cleaning
* Commit [`c25c3af`](file:///c:/Users/sanjay/Downloads/research/) (`chore: clean up unneeded test dumps, scratch scripts, and boilerplate SVGs`) specifically cleaned up transient test dumps, scratch scripts, and default Next.js icons from previous iterations.

---

## 9. History

### 9.1 Git Commit Log Summary
The repository history consists of 3 linear commits:

1. **Commit `3416592ec8ff2a9f0ceff4288148afa98f1a3eff`**
   - **Date:** Sun Sep 20 12:40:38 2026 +0530
   - **Author:** Sanjay `<sanjay@competeintel.local>`
   - **Message:** `feat: implement Upstash Redis distributed rate limiting and security hardening`
   - **Summary:** Root commit establishing the initial application codebase (Next.js 16 setup, Gemini/Groq LLM chains, full analysis wizard, advisor chat, Upstash Redis rate limiting, and Supabase auth integration). Prior incremental development history was squashed into this commit; events prior to 2026-09-20 cannot be determined from git metadata.

2. **Commit `05f32fa2da048a3c5377f1348e843db816000ec6`**
   - **Date:** Thu Sep 24 17:57:11 2026 +0530
   - **Author:** Sanjay `<sanjay@competeintel.local>`
   - **Message:** `feat: implement one free guest audit gate with signed cookie, IP tracking, and frontend prompts`
   - **Summary:** Introduced [`src/lib/guestAudit.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/guestAudit.ts), dedicated guest audit endpoints (`/api/guest-audit/status`, `/api/guest-audit/complete`), gate enforcement on `/api/classify` and `/api/resolve-business`, and the guest limitation modal in the analysis wizard.

3. **Commit `c25c3af8b54b0f14dbf3e6d2f3afe9d90137771a`**
   - **Date:** Thu Sep 24 18:28:14 2026 +0530
   - **Author:** Sanjay `<sanjay@competeintel.local>`
   - **Message:** `chore: clean up unneeded test dumps, scratch scripts, and boilerplate SVGs`
   - **Summary:** Removed unused default Next.js public SVGs (`public/file.svg`, `public/globe.svg`, etc.) and added `.npmrc`.

### 9.2 Additions and Modifications After August 26, 2026
Every commit recorded in the repository history occurred after August 26, 2026 (September 20, 2026 to present). Major components added or updated after this date include:
- Upstash Redis distributed sliding-window rate limiting ([`src/lib/rateLimit.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/rateLimit.ts)).
- Cryptographic guest free-audit gate with signed cookies and IP tracking ([`src/lib/guestAudit.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/guestAudit.ts)).
- Interactive 3D Radar and Constellation visualizers ([`src/components/landing-constellation.tsx`](file:///c:/Users/sanjay/Downloads/research/src/components/landing-constellation.tsx)).
- Mobile and desktop viewport responsiveness and typography refinements.

---

## 10. Public-Release Check

A non-destructive pre-flight release audit was conducted. **No files have been modified or deleted.**

### 10.1 Tracked Files Containing Potential Secrets
* **Finding:** No active private API keys (Google, Groq, Tavily, Supabase service keys, or Upstash tokens) are hardcoded in any tracked source file.
* **Cryptographic Fallback String:**
  - File: [`src/lib/guestAudit.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/guestAudit.ts#L14)
  - Variable / Value: `const GUEST_AUDIT_COOKIE_SECRET = process.env.SESSION_SECRET || process.env.UPSTASH_REDIS_REST_TOKEN || "competeintel-guest-audit-secret-fallback";`
  - Risk: If `SESSION_SECRET` and `UPSTASH_REDIS_REST_TOKEN` are not set in production, the code uses a hardcoded fallback string to sign guest cookies, which could allow arbitrary cookie forgery.

### 10.2 Secrets in Git History
* A full patch search across all commits (`git log -p`) found no committed API keys, tokens, or credentials.

### 10.3 Folders and Files That Should Not Be Public
* **`.vercel/` Directory:** Present in repository root (contains `.vercel/project.json` and `.vercel/README.txt`). Contains internal project and organization identifiers.
* **`lighthouse-desktop.json` & `lighthouse-mobile.json`:** Large untracked performance output files located in the root directory that should not be committed.
* **`.env.local`:** Contains local environment credentials (currently properly ignored by `.gitignore`).

### 10.4 Missing `.gitignore` Entries
* **`.env.example` Ignored by Mistake:** In [`.gitignore:34`](file:///c:/Users/sanjay/Downloads/research/.gitignore#L34), the rule `.env*` inadvertently ignores `.env.example`. A negating rule `!.env.example` is required so example configurations can be tracked.
* **Missing Lighthouse Entry:** `lighthouse-*.json` is not listed in `.gitignore`.

### 10.5 LICENSE and `.env.example` Status
* **LICENSE File:** **Does not exist.** There is no `LICENSE` or `LICENSE.md` file anywhere in the repository.
* **`.env.example` File:** Exists locally on disk, but:
  1. It is currently excluded from git by `.gitignore`.
  2. It contains only 2 environment variables (`GEMINI_API_KEY`, `CONTEXT_API_KEY`). It is missing required documentation for `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SESSION_SECRET`, `GROQ_API_KEY`, `TAVILY_API_KEY`, and `UPSTASH_REDIS_REST_*`.

---

## 11. Known Limitations

1. **Client-Only Audit Report Persistence:**
   - Audit reports are persisted exclusively in browser `localStorage` and `sessionStorage`. There is no backend database table for storing generated reports, meaning reports cannot be accessed across different browsers or devices without re-running the audit.
2. **In-Memory IP Tracking Vulnerability Across Serverless Instances:**
   - When Upstash Redis credentials are omitted, the guest audit gate falls back to `memoryGuestAuditIps = new Set<string>()`. On serverless platforms (e.g., Vercel), serverless functions spin up in isolated containers, rendering in-memory IP tracking ineffective across concurrent executions.
3. **Hardcoded Geocoding Lookup Table:**
   - [`src/lib/geocoding.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/geocoding.ts#L10-L31) uses a static city-to-coordinate dictionary. If a competitor is headquartered in an unlisted city, coordinates fall back to default map center positions.
4. **Scraping Limitations on Single-Page Applications (SPAs):**
   - When Context.dev is unavailable or its API key is omitted, [`src/app/api/scrape/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/scrape/route.ts#L80-L125) falls back to direct `fetch()`. This fails to extract content from client-rendered JavaScript applications (React/Vue/Angular SPAs) that require browser DOM execution.
5. **Experimental LangChain Route Redundancy:**
   - [`src/app/api/advisor-chat-langchain/route.ts`](file:///c:/Users/sanjay/Downloads/research/src/app/api/advisor-chat-langchain/route.ts#L1-L127) and [`src/lib/advisorModelLangChain.ts`](file:///c:/Users/sanjay/Downloads/research/src/lib/advisorModelLangChain.ts#L1-L556) duplicate the functionality of the primary advisor chat handler without being connected to the main production UI.
6. **Absence of Automated Test Pipeline:**
   - No unit tests, integration tests, or CI automated test workflows are implemented to guard against regressions in the extraction or agent loops.
