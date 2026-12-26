# OpenAI Architecture Studio — Architecture & Security Reference

## 1. Three-Stage Guardrailed Pipeline

```mermaid
sequenceDiagram
  autonumber
  participant Eng as Cloud Architect
  participant API as POST /api/proposals
  participant Signals as Models API + News RSS (5-min Cache)
  participant OAI as OpenAI Responses API
  participant Rev as Deterministic Reviewer
  participant Art as POST /api/artifacts/preview

  Eng->>API: Submit workload description (12-1500 chars)
  API->>Signals: Gather bounded untrusted metadata (max 5 news, 8 models)
  API->>OAI: System Policy + Strict JSON Schema + Untrusted Context
  OAI-->>API: Structured Proposal JSON (summary, components, risks, sourceIds)
  API->>Rev: Validate schema, allowlisted components & official doc sourceIds
  Rev-->>Eng: Validated Proposal + Qualitative Findings
  Eng->>Art: Confirm projectId, region & allowlisted component enums
  Art-->>Eng: Deterministic main.tf Preview + Plan-Before-Apply Checklist
```

---

## 2. Public Discovery vs. Owner-Gated Access (`idp.openai.kubedog.dev`)

```mermaid
sequenceDiagram
  autonumber
  participant Visitor as External Visitor
  participant Site as GitHub Pages (idp.openai.kubedog.dev)
  participant Gate as GitHub Issues + Approval Workflow
  participant Owner as Diego (@diegoopslabs)

  Visitor->>Site: Explore Idea, Diagrams & Terraform Preview Sandbox
  Visitor->>Gate: Submit Request Access Form (pending-approval)
  Gate-->>Owner: Notify @diegoopslabs for Explicit Review
  Owner->>Gate: Apply approved or denied Label (Owner-Only Enforced)
  Gate-->>Visitor: Post Official Approval / Onboarding Decision
```

---

## 3. Custom Domain & DNS Setup (`idp.openai.kubedog.dev`)

The public showcase in `site/` includes `site/CNAME` set to `idp.openai.kubedog.dev` and is automatically deployed by `.github/workflows/deploy-pages.yml`.

To complete DNS delegation for `idp.openai.kubedog.dev`, create a `CNAME` record in the `openai.kubedog.dev` (or `kubedog.dev`) DNS zone:

| Record Name | Type | TTL | Target |
|---|---|---|---|
| `idp.openai.kubedog.dev.` | `CNAME` | `300` | `diegoopslabs.github.io.` |

Once the `CNAME` resolves globally, GitHub Pages automatically provisions a Let's Encrypt TLS certificate and enforces HTTPS on `https://idp.openai.kubedog.dev`.

---

## 4. Security & Operational Guardrails

- **Strict Origin & Host Checks**: `server.mjs` rejects non-loopback `Host` values, mismatched/null browser `Origin` headers, and non-JSON POST requests.
- **Bounded Streaming Reads**: Upstream RSS, Models API, and Responses API streams are capped (1 MiB for feeds/models, 128 KiB for planner JSON) and actively cancelled if exceeded.
- **Refusal & Incomplete Rejection**: Responses API payloads with `status !== "completed"` or refusal items are rejected with HTTP `502` rather than falling back silently.
- **Zero Auto-Apply**: No GCP credentials exist in the MVP; generated `main.tf` files enforce `INGRESS_TRAFFIC_INTERNAL_ONLY`, `uniform_bucket_level_access = true`, `public_access_prevention = "enforced"`, and `prevent_destroy = true`.
