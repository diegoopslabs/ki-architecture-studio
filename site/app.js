import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";

const STORAGE_KEY = "openai-studio-color-scheme";
const REPO_ISSUES_URL =
  "https://github.com/diegoopslabs/ki-architecture-studio/issues/new";

const DIAGRAMS = {
  studio: {
    caption:
      "API-first architecture separating live OpenAI signal ingestion, Responses API structured planning, deterministic policy validation, and human-reviewed Terraform template previews.",
    source: `flowchart LR
  User["Cloud Architect"] -->|"Browser UI / OpenAPI 3.1"| Server["Node.js API Server (server.mjs)"]
  Server -->|"Server-Side Key Only"| Models["OpenAI Models API (/v1/models)"]
  Server -->|"5-Min Cache + HTTPS Allowlist"| RSS["OpenAI Official News RSS"]
  Server -->|"Strict JSON Schema"| Planner["OpenAI Responses API Planner"]
  Planner -->|"Untrusted Proposal"| Reviewer["Deterministic Schema & Policy Reviewer"]
  Reviewer -->|"Validated Component Enums"| Tool["Deterministic Terraform Preview Tool"]
  Tool -->|"main.tf + Cost/Impact Checklist"| Human["Human Plan-Before-Apply Gate"]`,
  },
  guardrails: {
    caption:
      "Strict 3-stage guardrail flow: bounded untrusted source context is kept separate from system policy, planner outputs are validated deterministically, and Terraform is emitted solely from fixed templates.",
    source: `sequenceDiagram
  autonumber
  participant Eng as Engineer
  participant API as POST /api/proposals
  participant OAI as OpenAI Responses API
  participant Rev as Deterministic Reviewer
  participant Art as POST /api/artifacts/preview
  Eng->>API: Describe target GCP workload
  API->>OAI: System Policy + Bounded Untrusted Signals
  OAI-->>API: Strict JSON Proposal (components + sourceIds)
  API->>Rev: Validate allowlisted enums & official doc URLs
  Rev-->>Eng: Passed Proposal + Assumptions/Risks/Tradeoffs
  Eng->>Art: Confirm projectId, region & allowlisted components
  Art-->>Eng: Fixed main.tf Preview + Human Review Checklist`,
  },
  approval: {
    caption:
      "Explicit owner-gated onboarding: visitors explore OpenAI Architecture Studio on idp.openai.kubedog.dev and submit an access request that requires @diegoopslabs approval before access is provisioned.",
    source: `sequenceDiagram
  autonumber
  participant Visitor as Requester
  participant Site as Showcase (idp.openai.kubedog.dev)
  participant Gate as GitHub Issue + Approval Workflow
  participant Owner as Diego (@diegoopslabs)
  participant Studio as Live OpenAI Studio Access
  Visitor->>Site: Explore Diagrams & Terraform Preview
  Visitor->>Gate: Submit Access Request (pending-approval)
  Gate-->>Owner: Notify Owner for Explicit Review
  Owner->>Gate: Apply approved or denied Label
  Owner-->>Visitor: Provision Authorized Studio Access
  Visitor->>Studio: Collaborate & Run Live Proposals`,
  },
};

let activeDiagramKey = "studio";
let renderCounter = 0;
let showingSource = false;

function getResolvedScheme() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = meta?.getAttribute("content");
  if (content === "dark" || content === "light") {
    return content;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyMetaScheme(value) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute(
      "content",
      value === "light" || value === "dark" ? value : "dark light",
    );
  }
  void renderActiveDiagram();
}

function initThemeToggle() {
  const toggleBtn = document.getElementById("theme-toggle");
  if (!toggleBtn) return;

  toggleBtn.addEventListener("click", () => {
    const current = getResolvedScheme();
    const target = current === "dark" ? "light" : "dark";
    const system = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";

    if (target === system) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage restrictions
      }
      applyMetaScheme(null);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch {
        // Ignore storage restrictions
      }
      applyMetaScheme(target);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      applyMetaScheme(event.newValue);
    }
  });

  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      void renderActiveDiagram();
    });
}

async function renderActiveDiagram() {
  const stage = document.getElementById("mermaid-stage");
  const sourcePre = document.getElementById("mermaid-source");
  const sourceCode = sourcePre?.querySelector("code");
  const captionEl = document.getElementById("diagram-caption");
  const entry = DIAGRAMS[activeDiagramKey];

  if (!stage || !entry) return;

  if (captionEl) captionEl.textContent = entry.caption;
  if (sourceCode) sourceCode.textContent = entry.source;

  const isDark = getResolvedScheme() === "dark";
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    themeVariables: isDark
      ? {
          darkMode: true,
          background: "#12151c",
          primaryColor: "#142627",
          primaryTextColor: "#f5f7fa",
          primaryBorderColor: "#2dd4bf",
          lineColor: "#9aa4b2",
          secondaryColor: "#1b202b",
          tertiaryColor: "#0d0f13",
          edgeLabelBackground: "#12151c",
          actorBkg: "#142627",
          actorBorder: "#2dd4bf",
          actorTextColor: "#f5f7fa",
          signalColor: "#cbd5e1",
          signalTextColor: "#f5f7fa",
        }
      : {
          darkMode: false,
          background: "#ffffff",
          primaryColor: "#e6f7f5",
          primaryTextColor: "#0d0d0d",
          primaryBorderColor: "#0d9488",
          lineColor: "#475467",
          secondaryColor: "#f8fafc",
          tertiaryColor: "#f2f4f7",
          edgeLabelBackground: "#ffffff",
          actorBkg: "#e6f7f5",
          actorBorder: "#0d9488",
          actorTextColor: "#0d0d0d",
          signalColor: "#334155",
          signalTextColor: "#0d0d0d",
        },
  });

  try {
    renderCounter += 1;
    const { svg } = await mermaid.render(
      `oai-studio-diagram-${activeDiagramKey}-${renderCounter}`,
      entry.source,
    );
    stage.innerHTML = svg;
  } catch (error) {
    stage.textContent =
      error instanceof Error
        ? `Diagram render error: ${error.message}`
        : "Unable to render diagram.";
  }
}

function initDiagramControls() {
  const tabs = document.querySelectorAll(".tab-btn");
  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-diagram");
      if (!key || !(key in DIAGRAMS)) return;
      activeDiagramKey = key;
      tabs.forEach((other) => {
        const active = other === btn;
        other.classList.toggle("is-active", active);
        other.setAttribute("aria-selected", String(active));
      });
      void renderActiveDiagram();
    });
  });

  const toggleSourceBtn = document.getElementById("toggle-source");
  const stage = document.getElementById("mermaid-stage");
  const sourcePre = document.getElementById("mermaid-source");
  toggleSourceBtn?.addEventListener("click", () => {
    showingSource = !showingSource;
    if (stage) stage.hidden = showingSource;
    if (sourcePre) sourcePre.hidden = !showingSource;
    toggleSourceBtn.textContent = showingSource ? "View Diagram" : "View Source";
  });

  const copyBtn = document.getElementById("copy-diagram");
  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(DIAGRAMS[activeDiagramKey].source);
      copyBtn.textContent = "Copied!";
      setTimeout(() => {
        copyBtn.textContent = "Copy Mermaid";
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  });
}

function buildDeterministicTerraform(projectId, region, components) {
  const resources = [];
  if (components.includes("cloud_run")) {
    resources.push(`resource "google_cloud_run_v2_service" "app" {
  name                = "architecture-studio-app"
  project             = "${projectId}"
  location            = "${region}"
  ingress             = "INGRESS_TRAFFIC_INTERNAL_ONLY"
  deletion_protection = true

  template {
    scaling {
      max_instance_count = 3
    }
    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"
    }
  }
}`);
  }
  if (components.includes("cloud_storage")) {
    resources.push(`resource "google_storage_bucket" "artifacts" {
  name                        = "${projectId}-arch-studio-artifacts"
  project                     = "${projectId}"
  location                    = "${region}"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  lifecycle {
    prevent_destroy = true
  }
}`);
  }
  if (components.includes("pubsub")) {
    resources.push(`resource "google_pubsub_topic" "events" {
  name                       = "architecture-studio-events"
  project                    = "${projectId}"
  message_retention_duration = "604800s"
}`);
  }
  if (components.includes("secret_manager")) {
    resources.push(`resource "google_secret_manager_secret" "app_secret" {
  secret_id = "architecture-studio-app-secret"
  project   = "${projectId}"

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }
}`);
  }

  return `terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = ">= 5.0, < 8.0"
    }
  }
}

provider "google" {
  project = "${projectId}"
  region  = "${region}"
}

${resources.join("\n\n")}
`;
}

function initTerraformSandbox() {
  const form = document.getElementById("terraform-sandbox-form");
  const outputCode = document.querySelector("#tf-output code");
  const copyBtn = document.getElementById("copy-tf");
  if (!form || !outputCode) return;

  const renderPreview = () => {
    const projectInput = document.getElementById("tf-project");
    const regionInput = document.getElementById("tf-region");
    const projectId = projectInput?.value.trim() || "openai-studio-demo";
    const region = regionInput?.value.trim() || "us-central1";
    const selected = [
      ...form.querySelectorAll('input[name="component"]:checked'),
    ].map((el) => el.value);

    if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) {
      outputCode.textContent =
        "# Error: projectId must be 6-30 lowercase letters, digits, or hyphens.";
      return;
    }
    if (!/^[a-z]+(?:-[a-z]+)+[0-9]$/.test(region)) {
      outputCode.textContent =
        "# Error: region must be a valid GCP region such as us-central1.";
      return;
    }
    if (selected.length === 0) {
      outputCode.textContent =
        "# Select at least one allowlisted component to preview main.tf.";
      return;
    }

    outputCode.textContent = buildDeterministicTerraform(
      projectId,
      region,
      selected,
    );
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    renderPreview();
  });
  form.addEventListener("change", renderPreview);

  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(outputCode.textContent || "");
      copyBtn.textContent = "Copied!";
      setTimeout(() => {
        copyBtn.textContent = "Copy main.tf";
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  });

  renderPreview();
}

function initAccessForm() {
  const form = document.getElementById("access-request-form");
  const announcer = document.getElementById("a11y-announcer");
  const statusBox = document.getElementById("submission-status");
  const issueLink = document.getElementById("github-issue-link");
  const copySummaryBtn = document.getElementById("copy-request-btn");
  if (!form) return;

  const flagged = new WeakSet();
  let lastMarkdownSummary = "";

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.("input, textarea")) return;
    const invalid = CSS.supports("selector(:user-invalid)")
      ? el.matches(":user-invalid")
      : el.classList.contains("user-invalid-fallback");
    if (invalid) {
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
      if (announce && announcer && el.dataset.error) {
        const msg = document.getElementById(el.dataset.error)?.textContent?.trim();
        if (msg) announcer.textContent = msg;
      }
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
    }
  };

  form.querySelectorAll("input, textarea").forEach((el) => {
    el.setAttribute("aria-invalid", "false");
    el.addEventListener("blur", () => {
      if (!CSS.supports("selector(:user-invalid)")) {
        el.classList.toggle("user-invalid-fallback", !el.validity.valid);
      }
      syncAria(el, true);
    });
    el.addEventListener("input", () => {
      if (
        !CSS.supports("selector(:user-invalid)") &&
        el.classList.contains("user-invalid-fallback")
      ) {
        el.classList.toggle("user-invalid-fallback", !el.validity.valid);
      }
      syncAria(el, false);
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const controls = [...form.querySelectorAll("input, textarea")];
    let firstInvalid = null;

    for (const control of controls) {
      if (!control.checkValidity()) {
        control.classList.add("user-invalid-fallback");
        syncAria(control, false);
        if (!firstInvalid) firstInvalid = control;
      }
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const data = new FormData(form);
    const fullName = String(data.get("fullName") || "").trim();
    const email = String(data.get("email") || "").trim();
    const organization = String(data.get("organization") || "").trim();
    const githubHandle = String(data.get("githubHandle") || "")
      .trim()
      .replace(/^@/, "");
    const reason = String(data.get("reason") || "").trim();

    const params = new URLSearchParams({
      template: "access-request.yml",
      labels: "access-request,pending-approval",
      title: `[Access Request] ${fullName} (${organization})`,
      full_name: fullName,
      requester_email: email,
      organization,
      github_handle: githubHandle || "N/A",
      reason,
    });

    const targetUrl = `${REPO_ISSUES_URL}?${params.toString()}`;
    lastMarkdownSummary = [
      `### OpenAI Architecture Studio Access Request (Pending Owner Approval)`,
      `- **Name**: ${fullName}`,
      `- **Email**: ${email}`,
      `- **Organization / Role**: ${organization}`,
      `- **GitHub**: ${githubHandle ? `@${githubHandle}` : "N/A"}`,
      `- **Reason**: ${reason}`,
    ].join("\n");

    if (issueLink) issueLink.setAttribute("href", targetUrl);
    if (statusBox) statusBox.hidden = false;
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  });

  copySummaryBtn?.addEventListener("click", async () => {
    if (!lastMarkdownSummary) return;
    try {
      await navigator.clipboard.writeText(lastMarkdownSummary);
      copySummaryBtn.textContent = "Copied Summary!";
      setTimeout(() => {
        copySummaryBtn.textContent = "Copy Request Summary";
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  });
}

initThemeToggle();
initDiagramControls();
initTerraformSandbox();
initAccessForm();
void renderActiveDiagram();
