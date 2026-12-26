# ki-architecture-studio
API-first studio for OpenAI insights and agent-assisted GCP architecture design and deployment.

MVP overview, local setup, safety boundaries, API examples, and roadmap: [docs/overview.md](docs/overview.md).

# Architecture Studio

A small API-first studio for exploring official OpenAI model inventory and news, drafting a GCP architecture proposal, and generating deterministic Terraform artifacts for human review.

## What works

- A Node.js server with an OpenAPI 3.1 contract at [`openapi.yaml`](./openapi.yaml).
- Runtime OpenAI model inventory from the official Models API when `OPENAI_API_KEY` is configured. Without a key the inventory is an honest empty demo state; demo mode never presents a static model list as current.
- Runtime news from the official [OpenAI RSS feed](https://openai.com/news/rss.xml), with source URLs, feed publication dates, fetch timestamps, caching, and explicit unavailable/stale states. RSS items are untrusted news, not measured trends or model capabilities.
- A planner stage using the server-side OpenAI Responses API, or a clearly labeled deterministic demo proposal when no key is configured.
- A separate deterministic reviewer stage that validates planner output against allowlisted components, schema and source IDs, and adds explicit security/cost-impact review. This is validation, not a second AI reviewer.
- A deterministic artifact-tool stage that turns validated component choices plus a project ID and region into reviewable Terraform and a review checklist.
- A responsive browser UI, input validation, request-size and in-memory rate limits, and dependency-free Node tests.

## Not implemented

- No authentication, authorization, user or per-project isolation, GCP credentials, live infrastructure planning, Terraform execution, apply, deployment, DNS/IAM changes, or website publishing.
- The generated artifact is a preview, not a Terraform plan. Inspect it, then run `terraform init` and `terraform plan` yourself in a trusted environment before considering any change. The app cannot apply it.
- Cost impact is qualitative (low/moderate/high) and usage-dependent; the app does not quote prices or call a pricing API.
- Live OpenAI/RSS network integration was not verified in the task environment. The sandbox could not resolve `openai.com`; network-backed tests use deterministic fixtures instead.

## Threat boundaries

- The browser never receives the OpenAI key. Set it only in the server environment.
- RSS text is untrusted input and is rendered as text; only HTTPS links on `openai.com` or its subdomains are retained.
- Model output is untrusted. The reviewer rejects malformed responses, unknown component IDs, and unknown source IDs. Model output is never interpreted as shell, Terraform, or executable code.
- Terraform comes only from fixed templates and validated component enums, project IDs, and region strings. User prompts and model text are never interpolated into Terraform.
- The human must inspect the generated files and cost/impact checklist. No apply endpoint exists.
- The unauthenticated MVP should be run locally only. Its in-memory rate limiter is not an authorization boundary and is unsuitable as the sole protection for a public service.

## Local setup

Requires a preinstalled Node.js 20+ runtime; no package installation is needed.

```sh
node server.mjs
```

Open <http://127.0.0.1:3000>. Without credentials, proposal generation uses a labeled demo planner, the model inventory is intentionally empty, and the news panel attempts the official RSS feed. Live proposal/inventory calls require `OPENAI_API_KEY`; optionally set `OPENAI_MODEL` and `PORT`.

Run tests:

```sh
node --test
```

## API examples

```sh
curl -s http://127.0.0.1:3000/api/news
curl -s http://127.0.0.1:3000/api/models
curl -s -X POST http://127.0.0.1:3000/api/proposals \
  -H 'content-type: application/json' \
  -d '{"request":"A private API for a small team"}'
curl -s -X POST http://127.0.0.1:3000/api/artifacts/preview \
  -H 'content-type: application/json' \
  -d '{"projectId":"example-project","region":"us-central1","components":["cloud_run","cloud_storage"]}'
```

The full request and response contract is [`openapi.yaml`](./openapi.yaml).

## Roadmap before authenticated deployment

1. Add identity, authorization, CSRF/origin protections as appropriate, and per-user/per-project isolation.
2. Add auditable approval records, quotas, durable rate limits, and secure secret handling.
3. Integrate GCP using narrowly scoped workload identity and server-side authorization; never accept user-supplied credentials.
4. Run Terraform in an isolated, policy-checked environment and persist immutable plans; require explicit human approval of the exact plan before any apply.
5. Add cost estimation from a verifiable pricing source and validate live plan output.
6. Add integration tests against controlled official-source fixtures and monitored production network checks.
