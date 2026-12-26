const byId = (id) => document.getElementById(id);

async function requestJson(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "content-type": "application/json", ...options.headers },
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error?.message || "The request failed.");
  return payload;
}

function setState(node, message, error = false) {
  node.textContent = message;
  node.classList.toggle("error", error);
}

function formatTime(value) {
  if (!value) return "not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "not available" : date.toLocaleString();
}

async function loadModels() {
  const state = byId("modelsState");
  const list = byId("modelsList");
  list.replaceChildren();
  setState(state, "Loading the official model inventory…");
  try {
    const data = await requestJson("/api/models");
    if (data.error) throw new Error(data.error.message);
    if (data.mode === "demo") {
      setState(state, data.message);
    } else if (!data.items.length) {
      setState(state, "The official API returned no model entries.");
    } else {
      setState(state, `${data.items.length} model IDs returned by the official API.`);
      for (const model of data.items.slice(0, 8)) {
        const row = document.createElement("div");
        row.className = "model-item";
        const id = document.createElement("span");
        id.textContent = model.id;
        const owner = document.createElement("small");
        owner.textContent = model.ownedBy || "owner not listed";
        row.append(id, owner);
        list.append(row);
      }
    }
    if (data.mode === "live") {
      const scope = document.createElement("div");
      scope.className = "source-state";
      scope.textContent = data.scope;
      list.prepend(scope);
    }
    byId("modelsFetchedAt").textContent = formatTime(data.fetchedAt);
  } catch (error) {
    setState(state, error.message, true);
    byId("modelsFetchedAt").textContent = "not available";
  }
}

async function loadNews() {
  const state = byId("newsState");
  const list = byId("newsList");
  list.replaceChildren();
  setState(state, "Loading the official news feed…");
  try {
    const data = await requestJson("/api/news");
    if (data.error) throw new Error(data.error.message);
    if (data.stale) setState(state, `Showing cached news; refresh failed: ${data.error}`);
    else if (!data.items.length) setState(state, "The official feed returned no news items.");
    else setState(state, `${data.items.length} recent feed items · official news, not measured trends.`);
    for (const item of data.items.slice(0, 4)) {
      const row = document.createElement("div");
      row.className = "news-item";
      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = item.title;
      const time = document.createElement("time");
      time.textContent = item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : "date unavailable";
      row.append(link, time);
      if (item.categories.length) {
        const categories = document.createElement("span");
        categories.className = "news-categories";
        categories.textContent = item.categories.join(" · ");
        row.append(categories);
      }
      list.append(row);
    }
    byId("newsFetchedAt").textContent = `fetched ${formatTime(data.fetchedAt)}`;
  } catch (error) {
    setState(state, error.message, true);
    byId("newsFetchedAt").textContent = "not available";
  }
}

const componentLabels = {
  cloud_run: "Cloud Run",
  cloud_storage: "Cloud Storage",
  pubsub: "Pub/Sub",
  secret_manager: "Secret Manager",
};

function addTextList(parent, title, values) {
  const heading = document.createElement("h4");
  heading.textContent = title;
  parent.append(heading);
  const list = document.createElement("ul");
  list.className = "output-list";
  for (const value of values) {
    const item = document.createElement("li");
    item.textContent = value;
    list.append(item);
  }
  parent.append(list);
}

function displayProposal(data) {
  const output = byId("proposalOutput");
  output.replaceChildren();
  output.classList.remove("hidden");
  const kicker = document.createElement("div");
  kicker.className = "output-kicker";
  kicker.textContent = data.mode === "demo" ? "Demo planner · deterministic example" : "Planner · OpenAI Responses API";
  output.append(kicker);
  const summary = document.createElement("p");
  summary.textContent = data.proposal.summary;
  output.append(summary);
  const componentsTitle = document.createElement("h4");
  componentsTitle.textContent = "Proposed components";
  output.append(componentsTitle);
  document.querySelectorAll('input[name="component"]').forEach((checkbox) => { checkbox.checked = false; });
  for (const component of data.proposal.components) {
    const pill = document.createElement("span");
    pill.className = "component-pill";
    pill.textContent = componentLabels[component];
    output.append(pill);
  }
  for (const id of data.proposal.components) {
    const checkbox = document.querySelector(`input[name="component"][value="${id}"]`);
    if (checkbox) checkbox.checked = true;
  }
  addTextList(output, "Assumptions", data.proposal.assumptions);
  addTextList(output, "Tradeoffs", data.proposal.tradeoffs);
  addTextList(output, "Risks", data.proposal.risks);
  const reviewer = document.createElement("div");
  reviewer.className = "stage-box";
  reviewer.textContent = `Separate reviewer stage: ${data.stages.reviewer.kind}. Passed: ${data.stages.reviewer.passed ? "yes" : "no"}. Human review is still required.`;
  output.append(reviewer);
  const links = document.createElement("div");
  links.className = "source-links";
  for (const source of data.proposal.sources) {
    const anchor = document.createElement("a");
    anchor.href = source.url;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.textContent = `${source.title} ↗`;
    links.append(anchor);
  }
  output.append(links);
}

byId("proposalForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button");
  const state = byId("proposalState");
  button.disabled = true;
  setState(state, "Planner is drafting; the deterministic reviewer will validate its output…");
  byId("proposalOutput").classList.add("hidden");
  try {
    const data = await requestJson("/api/proposals", {
      method: "POST",
      body: JSON.stringify({ request: byId("requestInput").value }),
    });
    displayProposal(data);
    setState(state, "Proposal passed deterministic validation. Review it before generating artifacts.");
  } catch (error) {
    setState(state, error.message, true);
  } finally {
    button.disabled = false;
  }
});

byId("artifactForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button");
  const state = byId("artifactState");
  const components = [...document.querySelectorAll('input[name="component"]:checked')].map((input) => input.value);
  button.disabled = true;
  setState(state, "Generating deterministic Terraform preview…");
  byId("artifactOutput").classList.add("hidden");
  try {
    const data = await requestJson("/api/artifacts/preview", {
      method: "POST",
      body: JSON.stringify({
        projectId: byId("projectId").value,
        region: byId("region").value,
        components,
      }),
    });
    const output = byId("artifactOutput");
    output.replaceChildren();
    output.classList.remove("hidden");
    const title = document.createElement("h4");
    title.textContent = "Cost & impact review";
    output.append(title);
    const intro = document.createElement("p");
    intro.textContent = data.review.costEstimate;
    output.append(intro);
    for (const impact of data.review.costImpact) {
      const row = document.createElement("div");
      row.className = "impact-row";
      const label = document.createElement("span");
      label.textContent = componentLabels[impact.component];
      const level = document.createElement("strong");
      level.textContent = `${impact.level} impact`;
      row.append(label, level);
      output.append(row);
      const driver = document.createElement("p");
      driver.textContent = impact.drivers;
      output.append(driver);
    }
    const impactTitle = document.createElement("h4");
    impactTitle.textContent = "Component-specific impact checks";
    output.append(impactTitle);
    const componentChecks = document.createElement("ul");
    componentChecks.className = "output-list";
    for (const impact of data.review.impactReview) {
      const item = document.createElement("li");
      item.textContent = `${componentLabels[impact.component]}: ${impact.checks}`;
      componentChecks.append(item);
    }
    output.append(componentChecks);
    addTextList(output, "Before planning", data.review.planBeforeApply);
    const warning = document.createElement("p");
    warning.textContent = data.review.warning;
    output.append(warning);
    const download = document.createElement("a");
    download.className = "download-link";
    download.href = URL.createObjectURL(new Blob([data.files["main.tf"]], { type: "text/plain" }));
    download.download = "main.tf";
    download.textContent = "Download main.tf";
    output.append(download);
    const code = document.createElement("pre");
    code.className = "artifact-code";
    code.textContent = data.files["main.tf"];
    output.append(code);
    setState(state, "Artifact ready for human review only. This service cannot run plan or apply.");
  } catch (error) {
    setState(state, error.message, true);
  } finally {
    button.disabled = false;
  }
});

byId("requestInput").addEventListener("input", (event) => {
  byId("charCount").textContent = `${event.target.value.length} / 1500`;
});
byId("refreshSignals").addEventListener("click", () => {
  void Promise.all([loadModels(), loadNews()]);
});

async function initialize() {
  try {
    const health = await requestJson("/api/health");
    const badge = byId("modeBadge");
    badge.textContent = "";
    const dot = document.createElement("span");
    dot.className = "status-dot";
    badge.append(dot, health.openAIConfigured ? " Live API configured" : " No-key demo mode");
  } catch {
    byId("modeBadge").textContent = "Server status unavailable";
  }
  void Promise.all([loadModels(), loadNews()]);
}

void initialize();
