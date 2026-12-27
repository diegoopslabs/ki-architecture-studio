# OpenAI Architecture Studio (`diegoopslabs/ki-architecture-studio`)

> **From OpenAI signals to reviewed GCP infrastructure** — An API-first studio pairing the official OpenAI Models API, OpenAI News RSS, and OpenAI Responses API structured planner with a deterministic policy reviewer and fixed allowlisted Terraform preview templates.

- **Public Showcase & Interactive Preview**: https://idp.openai.kubedog.dev *(GitHub Pages custom domain)*
- **Live IAP-Protected Studio (Cloud Run)**: https://openai.kubedog.dev *(requires explicit owner approval)*
- **OpenAPI 3.1 Contract**: [`openapi.yaml`](./openapi.yaml)
- **Architecture & Threat Boundaries**: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) & [`docs/overview.md`](./docs/overview.md)
- **Companion Gemini / Google ADK Portal**: [`diegoopslabs/gcp-ai-radar`](https://github.com/diegoopslabs/gcp-ai-radar) (`https://radar.gemini.kubedog.dev`)

---

## Architecture Overview

AI proposes, deterministic code validates, and humans explicitly approve every consequential infrastructure decision:

```mermaid
flowchart LR
  subgraph Public["Public Showcase & Owner-Gated Access"]
    Visitor["Visitor"] --> Pages["GitHub Pages (idp.openai.kubedog.dev)"]
    Pages -->|"Request Access"| Gate["GitHub Issue + Owner Approval Gate"]
    Gate -->|"Explicit @diegoopslabs Approval"| Owner["Diego (@diegoopslabs)"]
  end

  subgraph Studio["API-First OpenAI Architecture Studio (Node.js 20+)"]
    User["Cloud Architect"] -->|"Browser UI / OpenAPI 3.1"| Server["server.mjs (Zero Dependencies)"]
    Server -->|"Server-Side Key Only"| Models["OpenAI Models API (/v1/models)"]
    Server -->|"5-Min Cache + HTTPS Allowlist"| RSS["OpenAI Official News RSS"]
    Server -->|"Strict JSON Schema"| Planner["OpenAI Responses API Planner"]
    Planner -->|"Untrusted Proposal"| Reviewer["Deterministic Schema & Policy Reviewer"]
    Reviewer -->|"Allowlisted Enums"| Tool["Deterministic Terraform Preview Tool"]
    Tool -->|"main.tf + Cost/Impact Checklist"| Human["Human Plan-Before-Apply Gate"]
  end
```

---

## Key Capabilities

- **Zero-Dependency Node.js 20+ Server + OpenAPI 3.1 Contract** (`server.mjs`, `openapi.yaml`): Clean HTTP/JSON API with strict host/origin validation, request-size caps, in-memory rate limiting, and 14 deterministic built-in Node tests (`node --test`).
- **Official OpenAI Signals with Provenance**:
  - Live model inventory from `https://api.openai.com/v1/models` when `OPENAI_API_KEY` is configured server-side (honest empty demo state when unconfigured; key never leaves the server).
  - Official RSS 2.0 news from `https://openai.com/news/rss.xml` with 5-minute caching, strict `https://*.openai.com` link filtering, and explicit `available` / `stale` / `unavailable` states.
- **3-Stage Guardrailed Architecture Workflow**:
  1. **Planner (`POST /api/proposals`)**: Calls OpenAI Responses API with a strict JSON schema (`additionalProperties: false`) and bounded untrusted source context (or clearly labeled deterministic demo mode when no key is set).
  2. **Deterministic Reviewer**: Non-AI schema & policy validator that rejects malformed responses, unknown component IDs, and untrusted source references before any artifact can be generated.
  3. **Deterministic Terraform Preview (`POST /api/artifacts/preview`)**: Emits fixed HCL templates solely from validated enums (`cloud_run`, `cloud_storage`, `pubsub`, `secret_manager`), regex-checked project IDs, and GCP regions — never interpolating user prompts or model text, and exposing no auto-apply endpoint.
- **Public OpenAI-Inspired Showcase (`site/` → `https://idp.openai.kubedog.dev`)**: Features interactive Mermaid.js architecture diagrams, an in-browser deterministic Terraform preview sandbox, and an **owner-gated Request Access workflow** enforced by `.github/workflows/access-request-approval.yml`.

---

## Requesting Access (Owner Approval Required)

1. Visit **https://idp.openai.kubedog.dev/#request-access** (or open a [Request Studio Access](https://github.com/diegoopslabs/ki-architecture-studio/issues/new?template=access-request.yml) issue directly).
2. Submit your name, email, organization/role, and OpenAI + GCP use case.
3. `.github/workflows/access-request-approval.yml` labels every new request `pending-approval` and enforces that **only `@diegoopslabs`** can apply `approved` or `denied`.

---

## Threat Boundaries

- **Server-Side Secrets Only**: `OPENAI_API_KEY` is read strictly in `server.mjs` and never sent to the browser.
- **Untrusted Feed & Model Isolation**: RSS entries and model IDs are treated strictly as bounded untrusted data, never promoted to system instructions or capability claims.
- **Zero Prompt-to-HCL Interpolation**: Terraform files come strictly from static templates + allowlisted component enums and regex-validated identifiers.
- **Plan Before Apply**: The MVP generates reviewable `main.tf` text and a qualitative cost/security checklist; it holds no GCP credentials and cannot execute `terraform plan` or `terraform apply`.
- **Loopback Default**: `server.mjs` binds to `127.0.0.1` by default and rejects non-local `Host` headers, mismatched browser `Origin` headers, and non-JSON POST payloads.

---

## Local Setup & Verification

Requires Node.js 20+ (zero external npm packages needed):

```sh
node server.mjs
```

Open http://127.0.0.1:3000. Optionally set `OPENAI_API_KEY`, `OPENAI_MODEL` (defaults to `gpt-4.1-mini`), and `PORT`.

Run the built-in test suite:

```sh
node --test
```

### API Examples

```sh
curl -s http://127.0.0.1:3000/api/health
curl -s http://127.0.0.1:3000/api/news
curl -s http://127.0.0.1:3000/api/models
curl -s -X POST http://127.0.0.1:3000/api/proposals \
  -H 'content-type: application/json' \
  -d '{"request":"A private API for a small team"}'
curl -s -X POST http://127.0.0.1:3000/api/artifacts/preview \
  -H 'content-type: application/json' \
  -d '{"projectId":"example-project","region":"us-central1","components":["cloud_run","cloud_storage"]}'
```

---

## Repository Layout

| Path | Purpose |
|---|---|
| [`server.mjs`](./server.mjs) | Dependency-free Node.js API server (OpenAI Models, News RSS, Responses API planner, deterministic reviewer, Terraform preview tool) |
| [`openapi.yaml`](./openapi.yaml) | OpenAPI 3.1 API specification |
| [`public/`](./public) | Interactive local studio web application |
| [`site/`](./site) | Public OpenAI-inspired showcase deployed via GitHub Pages to `https://idp.openai.kubedog.dev` (`CNAME`, interactive Mermaid diagrams, Terraform sandbox, Request Access form) |
| [`test/server.test.mjs`](./test/server.test.mjs) | 14 built-in Node tests covering RSS sanitization, streaming size limits, schema validation, host/origin security, and deterministic Terraform output |
| [`docs/`](./docs) | Detailed architecture ([`ARCHITECTURE.md`](./docs/ARCHITECTURE.md)) and MVP specification ([`overview.md`](./docs/overview.md)) |
| [`.github/`](./.github) | GitHub Pages deploy (`deploy-pages.yml`), CI test suite (`ci.yml`), and owner-only access approval gate (`access-request-approval.yml`) |
