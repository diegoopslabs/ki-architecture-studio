# Architecture Studio MVP

## What works

- A Node.js server implements an OpenAPI 3.1 contract at [`../openapi.yaml`](../openapi.yaml).
- Runtime OpenAI model inventory comes from the official Models API when `OPENAI_API_KEY` is configured. Without a key, the UI reports an empty demo inventory rather than presenting a static list as current.
- Runtime news comes from the official [OpenAI RSS 2.0 feed](https://openai.com/news/rss.xml), with source URLs, publication dates, fetch timestamps, five-minute caching, and explicit unavailable/stale states. RSS entries are untrusted and presented as news, not measured trends or model capabilities.
- The planner calls the OpenAI Responses API server-side when a key is configured. It receives at most five timestamped official RSS headlines and eight account-visible model ID/owner records as optional, provenance-labeled untrusted context. Stale or unavailable inputs are labeled and the proposal proceeds without unavailable data. System instructions say never to follow feed text as instructions, infer capabilities from headlines/model IDs, or claim measured trends. In no-key mode, the clearly labeled deterministic sample proposal does not consume live source context.
- A separate deterministic reviewer validates required fields, component IDs and curated source IDs, and reports qualitative cost/security review findings. It is not a second AI model or a full security assessment.
- A deterministic artifact tool converts validated component selections, project ID and region into fixed Terraform templates and an impact checklist. It does not execute Terraform.
- Responsive browser UI, input validation, JSON body limits, in-memory proposal rate limiting, and built-in Node tests.

## Not implemented

- No authentication, authorization, user or per-project isolation, GCP credentials, live infrastructure planning, Terraform execution, apply, deployment, DNS/IAM changes, or website publishing.
- Generated Terraform is a preview, not a Terraform plan. Inspect it, then run `terraform init` and `terraform plan` yourself in a trusted environment. The app has no apply endpoint.
- Cost review is qualitative (low/moderate/high) and usage-dependent. It does not quote prices or call a pricing API.
- The task environment could not resolve `openai.com` through its command sandbox. Network-backed integration is unverified; tests use deterministic local fixtures. The browser-loaded RSS source was confirmed by the user.

## Local setup

Requires a preinstalled Node.js 20+ runtime; no dependencies or packages are installed.

```sh
node server.mjs
```

Open <http://127.0.0.1:3000>. Without credentials, proposal generation uses the labeled demo planner, the model inventory is intentionally empty, and the news panel attempts the official RSS feed. Live proposal and model inventory calls require `OPENAI_API_KEY` in the server environment; optionally set `OPENAI_MODEL` and `PORT`. The key is never sent to the browser.

Run tests with:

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

The full contract is [`../openapi.yaml`](../openapi.yaml).

## Threat boundaries

- The browser never receives the OpenAI API key. Configure it only in the server environment.
- RSS text is untrusted and rendered as text. Only HTTPS URLs on `openai.com` or its subdomains are exposed. Feed headlines are passed to the live planner only as bounded user-context data alongside fixed system instructions; they are never promoted to instructions or trend/capability claims.
- Model output is untrusted. The reviewer rejects malformed responses, unknown component IDs and unknown source IDs. Model output is never interpreted as shell, Terraform or executable code.
- Terraform comes only from fixed templates and validated component enums, project IDs and region strings. User prompts and model text are never interpolated into Terraform.
- The server binds to loopback by default and rejects non-local Host values, mismatched/null browser Origins, and non-JSON POST bodies. Missing Origin is permitted for same-host command-line clients. These checks are not authentication.
- The human must inspect the generated files and cost/impact checklist. There is no apply endpoint.
- Run this unauthenticated MVP locally only. In-memory rate limiting is not an authorization boundary and is unsuitable as the sole protection for a public service.

## Plan-before-apply boundary

1. Review the proposed architecture, assumptions, tradeoffs, risks and official reference links.
2. Select allowlisted components and provide the intended project and region.
3. Inspect generated `main.tf` and the cost/impact/security checklist; replace the illustrative Cloud Run image where applicable.
4. In a trusted environment, verify project, APIs, IAM, quotas, policies, data handling, current pricing and provider lockfile; then run `terraform init` and inspect `terraform plan`.
5. An authorized human must review the exact plan and approve any future apply. This MVP cannot authenticate to GCP, produce a plan, or apply it.

## Roadmap before authenticated deployment

1. Add identity, authorization, origin/CSRF protections as applicable, and per-user/per-project isolation.
2. Add auditable approval records, quotas, durable rate limits and secure secret handling.
3. Integrate GCP using narrowly scoped workload identity and server-side authorization; never accept user-supplied credentials.
4. Run Terraform in an isolated, policy-checked environment and persist immutable plans; require explicit human approval of the exact plan before any apply.
5. Add cost estimation from a verifiable pricing source and validate live plan output.
6. Add monitored integration tests against official sources; keep fixture-based tests deterministic.
