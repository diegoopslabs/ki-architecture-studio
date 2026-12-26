import test from "node:test";
import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import { createAppServer, generateTerraform, parseNewsFeed, reviewProposal } from "../server.mjs";

const feedFixture = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>OpenAI News</title>
<item><title><![CDATA[Product <b>update</b> &amp; note]]></title>
<link>https://openai.com/index/example/</link><category>Research</category>
<pubDate>Thu, 25 Dec 2025 12:00:00 GMT</pubDate></item>
<item><title>Untrusted link</title><link>https://attacker.example/</link>
<pubDate>not a date</pubDate></item>
</channel></rss>`;

async function withServer(t, options = {}) {
  const server = createAppServer(options);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}`;
}

test("RSS parsing treats entry text as plain text and keeps only official HTTPS links", () => {
  const items = parseNewsFeed(feedFixture);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Product update & note");
  assert.equal(items[0].url, "https://openai.com/index/example/");
  assert.equal(items[0].categories[0], "Research");
  assert.equal(items[0].publishedAt, "2025-12-25T12:00:00.000Z");
  assert.throws(() => parseNewsFeed("<html>not RSS</html>"), /RSS 2.0/);
});

test("news endpoint uses an injected official-feed fixture and caches source timestamps", async (t) => {
  let calls = 0;
  const base = await withServer(t, {
    feedUrl: "https://openai.test/fixture",
    fetchImpl: async () => {
      calls += 1;
      return new Response(feedFixture, { status: 200 });
    },
  });
  const first = await fetch(`${base}/api/news`).then((response) => response.json());
  const second = await fetch(`${base}/api/news`).then((response) => response.json());
  assert.equal(first.cache, "miss");
  assert.equal(second.cache, "hit");
  assert.equal(calls, 1);
  assert.equal(second.items[0].title, "Product update & note");
  assert.equal(second.classification, "official-source news; not measured trends");
  assert.ok(second.fetchedAt);
});

test("news failures return an honest empty error state; no-key inventory is empty demo data", async (t) => {
  const base = await withServer(t, {
    env: {},
    fetchImpl: async () => { throw new Error("offline fixture"); },
  });
  const newsResponse = await fetch(`${base}/api/news`);
  const news = await newsResponse.json();
  assert.equal(newsResponse.status, 503);
  assert.deepEqual(news.items, []);
  assert.equal(news.error.code, "news_source_unavailable");
  const models = await fetch(`${base}/api/models`).then((response) => response.json());
  assert.equal(models.mode, "demo");
  assert.deepEqual(models.items, []);
  assert.equal(models.fetchedAt, null);
});

test("live model inventory is fetched server-side, cached, and never returns the API key", async (t) => {
  let calls = 0;
  const secret = "test-only-not-a-secret";
  const base = await withServer(t, {
    env: { OPENAI_API_KEY: secret },
    fetchImpl: async (url, options) => {
      calls += 1;
      assert.equal(url, "https://api.openai.com/v1/models");
      assert.equal(options.headers.authorization, `Bearer ${secret}`);
      return new Response(JSON.stringify({
        data: [{ id: "fixture-model", owned_by: "fixture-owner" }],
      }), { status: 200 });
    },
  });
  const first = await fetch(`${base}/api/models`).then((response) => response.json());
  const second = await fetch(`${base}/api/models`).then((response) => response.json());
  assert.equal(first.mode, "live");
  assert.equal(first.items[0].id, "fixture-model");
  assert.equal(second.cache, "hit");
  assert.equal(calls, 1);
  assert.doesNotMatch(JSON.stringify(first), new RegExp(secret));
});

test("proposal endpoint validates input and exposes planner and deterministic reviewer stages", async (t) => {
  const base = await withServer(t, { env: {} });
  const invalid = await fetch(`${base}/api/proposals`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request: "short" }),
  });
  assert.equal(invalid.status, 400);
  const response = await fetch(`${base}/api/proposals`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request: "A private document API for a small team" }),
  });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.mode, "demo");
  assert.equal(result.stages.planner.status, "demo-placeholder");
  assert.equal(result.stages.reviewer.stage, "deterministic-reviewer");
  assert.match(result.stages.reviewer.kind, /not a second AI/);
  assert.ok(result.proposal.sources.every((source) => new URL(source.url).hostname === "cloud.google.com"));
});

test("model output with unknown references is rejected before artifact use", () => {
  assert.throws(() => reviewProposal({
    summary: "A valid-looking design",
    components: ["cloud_run"],
    assumptions: ["Small workload"],
    tradeoffs: ["Managed compute costs vary"],
    risks: ["Ingress must be reviewed"],
    sourceIds: ["https://attacker.example/fake"],
  }), /unknown or duplicate source IDs/);
});

test("live planner upstream errors and invalid structured output are explicit", async (t) => {
  let called = 0;
  const base = await withServer(t, {
    env: { OPENAI_API_KEY: "test-only-not-a-secret" },
    fetchImpl: async (url) => {
      called += 1;
      assert.equal(url, "https://api.openai.com/v1/responses");
      return new Response(JSON.stringify({
        status: "completed",
        output_text: JSON.stringify({
          summary: "Design proposal",
          components: ["unknown_component"],
          assumptions: ["Assumption"],
          tradeoffs: ["Tradeoff"],
          risks: ["Risk"],
          sourceIds: ["gcp-cloud-run"],
        }),
      }), { status: 200 });
    },
  });
  const response = await fetch(`${base}/api/proposals`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request: "A private API for a small team" }),
  });
  const body = await response.json();
  assert.equal(called, 1);
  assert.equal(response.status, 502);
  assert.equal(body.error.code, "planner_output_rejected");
});

test("artifact tool validates unsafe input and emits fixed deterministic templates", async (t) => {
  assert.throws(() => generateTerraform({
    projectId: 'safe-project"; data "attacker"',
    region: "us-central1",
    components: ["cloud_run"],
  }), /project ID/);
  assert.throws(() => generateTerraform({
    projectId: "safe-project",
    region: "us-central1",
    components: ["cloud_run", "untrusted"],
  }), /supported component IDs/);
  assert.throws(() => generateTerraform({
    projectId: "safe-project",
    region: "us-central1",
    components: ["cloud_run"],
    extra: "ignored input must not be accepted",
  }), /Only projectId/);
  for (const inherited of ["constructor", "__proto__", "toString"]) {
    assert.throws(() => generateTerraform({
      projectId: "safe-project",
      region: "us-central1",
      components: [inherited],
    }), /supported component IDs/);
    assert.throws(() => generateTerraform({
      projectId: "safe-project",
      region: "us-central1",
      components: ["cloud_run", inherited],
    }), /supported component IDs/);
  }
  assert.deepEqual(generateTerraform({
    projectId: "safe-project",
    region: "us-central1",
    components: ["cloud_run"],
  }).components, ["cloud_run"]);

  const base = await withServer(t, { env: {} });
  const response = await fetch(`${base}/api/artifacts/preview`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      projectId: "sample-project",
      region: "us-central1",
      components: ["pubsub", "cloud_run"],
    }),
  });
  const artifact = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(artifact.components, ["cloud_run", "pubsub"]);
  assert.equal(artifact.review.humanReviewRequired, true);
  assert.equal(artifact.review.applyAvailable, false);
  assert.match(artifact.review.costEstimate, /No dollar estimate/);
  assert.match(artifact.files["main.tf"], /INGRESS_TRAFFIC_INTERNAL_ONLY/);
  assert.match(artifact.files["main.tf"], /google_pubsub_topic/);
  assert.doesNotMatch(artifact.files["main.tf"], /exec|local-exec|terraform apply/i);
});

test("POST routes require JSON, reject non-local Host and mismatched or null Origins", async (t) => {
  const base = await withServer(t, { env: {} });
  const target = `${base}/api/artifacts/preview`;
  const payload = JSON.stringify({
    projectId: "sample-project",
    region: "us-central1",
    components: ["cloud_run"],
  });
  const post = (headers) => fetch(target, {
    method: "POST",
    headers,
    body: payload,
  });
  const port = new URL(base).port;

  assert.equal((await post({ "content-type": "text/plain" })).status, 415);
  const badHostStatus = await new Promise((resolve, reject) => {
    const request = httpRequest(target, {
      method: "POST",
      headers: { "content-type": "application/json", host: `attacker.example:${port}` },
    }, (response) => {
      response.resume();
      response.on("end", () => resolve(response.statusCode));
    });
    request.on("error", reject);
    request.end(payload);
  });
  assert.equal(badHostStatus, 403);
  assert.equal((await post({ "content-type": "application/json", origin: `https://evil.example:${port}` })).status, 403);
  assert.equal((await post({ "content-type": "application/json", origin: "null" })).status, 403);
  assert.equal((await post({ "content-type": "application/json", origin: `http://localhost:${port}` })).status, 403);
  assert.equal((await post({
    "content-type": "application/json",
    origin: `http://127.0.0.1:${port}`,
  })).status, 200);
  // No Origin is accepted for same-host command-line clients.
  assert.equal((await post({ "content-type": "application/json" })).status, 200);
});

test("Responses API refusals and incomplete results are not accepted as proposals", async (t) => {
  const cases = [
    { status: "incomplete", output_text: "{}" },
    {
      status: "completed",
      output_text: JSON.stringify({
        summary: "Should not be accepted",
        components: ["cloud_run"],
        assumptions: ["Assumption"],
        tradeoffs: ["Tradeoff"],
        risks: ["Risk"],
        sourceIds: ["gcp-cloud-run"],
      }),
      output: [{ content: [{ type: "refusal", refusal: "Refused" }] }],
    },
  ];
  for (const payload of cases) {
    const base = await withServer(t, {
      env: { OPENAI_API_KEY: "test-only-not-a-secret" },
      fetchImpl: async () => new Response(JSON.stringify(payload), { status: 200 }),
    });
    const response = await fetch(`${base}/api/proposals`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ request: "A private API for a small team" }),
    });
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.equal(body.error.code, "planner_unavailable");
  }
});

test("oversized upstream responses are cancelled while streaming", async (t) => {
  let cancelled = false;
  const base = await withServer(t, {
    env: { OPENAI_API_KEY: "test-only-not-a-secret" },
    fetchImpl: async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(128 * 1024 + 1));
      },
      cancel() {
        cancelled = true;
      },
    }), { status: 200 }),
  });
  const response = await fetch(`${base}/api/proposals`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request: "A private API for a small team" }),
  });
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, "planner_unavailable");
  assert.equal(cancelled, true);
});

test("oversized and malformed JSON requests fail validation", async (t) => {
  const base = await withServer(t, { env: {} });
  const malformed = await fetch(`${base}/api/artifacts/preview`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  assert.equal(malformed.status, 400);
  const tooLarge = await fetch(`${base}/api/artifacts/preview`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ projectId: "a".repeat(20000) }),
  });
  assert.equal(tooLarge.status, 413);
});
