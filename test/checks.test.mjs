import { test } from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns/promises";
import { isPrivateIp, assertPublicUrl, safeFetch, detectLoginWall, runChecks, toMarkdown } from "../lib/checks.mjs";
import { DEMO_PRESETS } from "../lib/presets.mjs";

test("demo presets show the 404, login wall, and ShipCheck itself in order", () => {
  assert.deepEqual(DEMO_PRESETS.map(({ id, label }) => ({ id, label })), [
    { id: "broken", label: "Broken example (404)" },
    { id: "login", label: "Login-walled example" },
    { id: "working", label: "Working example — ShipCheck itself" },
  ]);
  assert.deepEqual(DEMO_PRESETS[2].inputs, {
    liveUrl: "https://shipcheck-hackodisha.vercel.app",
    expectedText: "ShipCheck",
    repoUrl: "https://github.com/pintu544/shipcheck",
    videoUrl: "https://raw.githubusercontent.com/pintu544/shipcheck/main/docs/shipcheck-demo.mp4",
  });
});

test("private IPs blocked", () => {
  for (const ip of ["127.0.0.1","10.0.0.5","172.16.0.1","172.31.255.255","192.168.1.1","169.254.169.254","0.0.0.0","100.64.0.1","::1","fe80::1","fd00::1","::ffff:127.0.0.1"])
    assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ["8.8.8.8","1.1.1.1","172.32.0.1","2606:4700:4700::1111"])
    assert.equal(isPrivateIp(ip), false, ip);
});

test("special-use IP boundaries and equivalent IPv6 spellings", () => {
  const blocked = [
    "192.0.0.0", "192.0.0.255", "192.0.2.0", "192.0.2.255",
    "198.51.100.0", "198.51.100.255",
    "203.0.113.0", "203.0.113.255", "240.0.0.0", "255.255.255.255",
    "fec0::", "feff:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
    "64:ff9b::", "0064:ff9b:0000:0000:0000:0000:ffff:ffff",
    "2001::", "2001:0:ffff:ffff:ffff:ffff:ffff:ffff",
    "2002::", "2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
    "0:0:0:0:0:0:0:1", "::ffff:c000:201", "::ffff:7f00:1", "fe80::1%eth0",
  ];
  const publicAddresses = [
    "192.0.1.0", "192.0.3.0", "198.17.255.255", "198.20.0.0",
    "198.51.101.0", "203.0.114.0", "64:ff9b:0:0:0:1::", "2001:1::", "2003::",
    "::ffff:8.8.8.8", "2606:4700::1111",
  ];
  for (const address of blocked) assert.equal(isPrivateIp(address), true, address);
  for (const address of publicAddresses) assert.equal(isPrivateIp(address), false, address);
});

test("SSRF guard rejects schemes, credentials, localhost, metadata IP", async () => {
  for (const u of ["file:///etc/passwd","ftp://example.com","https://user:pass@example.com/","http://localhost:3000/","http://169.254.169.254/latest/meta-data/","http://127.0.0.1/admin","not a url"])
    await assert.rejects(() => assertPublicUrl(u), undefined, u);
});

test("URL guard only permits ports 80 and 443", async () => {
  for (const url of ["http://8.8.8.8", "https://8.8.8.8:443", "http://8.8.8.8:443", "https://8.8.8.8:80"]) {
    await assert.doesNotReject(assertPublicUrl(url));
  }
  await assert.rejects(assertPublicUrl("https://8.8.8.8:8443"), /only ports 80 and 443/);
});

test("DNS validation checks every returned address", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8" }, { address: "192.168.1.1" }]);
  await assert.rejects(assertPublicUrl("https://demo.example"), /resolves to private address/);
});

test("redirects keep custom headers on the same origin and drop them after changing origin", async (t) => {
  const hops = [
    ["https://8.8.8.8/", "/next"],
    ["https://8.8.8.8/next", "https://1.1.1.1/"],
    ["https://1.1.1.1/", "https://8.8.8.8/done"],
    ["https://8.8.8.8/done", null],
  ];
  const fetch = t.mock.method(globalThis, "fetch", async (url, { headers }) => {
    const [expected, location] = hops.shift();
    assert.equal(url.href, expected);
    assert.equal(headers.authorization, expected === "https://8.8.8.8/" || expected.endsWith("/next") ? "Bearer fake" : undefined);
    assert.equal(headers["x-custom"], headers.authorization ? "test" : undefined);
    return location ? new Response(null, { status: 302, headers: { location } }) : new Response("done");
  });
  const result = await safeFetch("https://8.8.8.8", { headers: { authorization: "Bearer fake", "x-custom": "test" } });
  assert.equal(result.body, "done");
  assert.equal(result.chain.length, 4);
  assert.equal(fetch.mock.callCount(), 4);
});

test("redirects also enforce the allowed ports", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, {
    status: 302, headers: { location: "https://1.1.1.1:8443/" },
  }));
  await assert.rejects(safeFetch("https://8.8.8.8"), /only ports 80 and 443/);
  assert.equal(fetch.mock.callCount(), 1);
});

test("abort timeout stays active while reading the body", { timeout: 1000 }, async (t) => {
  t.mock.method(globalThis, "fetch", async (_url, { signal }) => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("partial"));
      signal.addEventListener("abort", () => controller.error(signal.reason), { once: true });
    },
  })));
  await assert.rejects(safeFetch("https://8.8.8.8", { timeoutMs: 25 }), { name: "AbortError" });
});

test("body cap retains the first bytes and cancels the reader", async (t) => {
  const cancel = t.mock.fn();
  t.mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode("abcdef")); },
    cancel,
  })));
  const result = await safeFetch("https://8.8.8.8", { maxBytes: 3 });
  assert.equal(result.body, "abc");
  assert.equal(cancel.mock.callCount(), 1);
});

test("login wall detection", () => {
  assert.ok(detectLoginWall("https://x.vercel.app/login?next=/", ""));
  assert.ok(detectLoginWall("https://x.app/", '<input type="password">'));
  assert.equal(detectLoginWall("https://x.app/", "<h1>Hello demo</h1>"), null);
  assert.equal(detectLoginWall("https://x.app/authors", "<h1>Authors</h1>"), null);
});

const inputs = {
  liveUrl: "https://demo.example/",
  expectedText: "RackFix",
  repoUrl: "https://github.com/owner/example.git",
};
const rowIds = ["live", "text", "repo", "readme", "video", "speed"];

function mockChecks(t, responses = {}) {
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8" }]);
  return t.mock.method(globalThis, "fetch", async (url) => {
    if (url.hostname === "demo.example") {
      const body = responses.liveBody === undefined ? "Welcome to RackFix" : responses.liveBody;
      return new Response(body, { status: responses.liveStatus ?? 200 });
    }
    if (url.pathname === "/repos/owner/example") {
      return Response.json(responses.metadata ?? { private: false }, { status: responses.repoStatus ?? 200 });
    }
    if (url.pathname === "/repos/owner/example/readme") {
      return new Response(responses.readme ?? "## Run\nOpen the page on a static server.", { status: responses.readmeStatus ?? 200 });
    }
    throw new Error("unexpected fetch");
  });
}

test("READY requires passing live and repo checks, with optional rows allowed to be unverified", async (t) => {
  mockChecks(t, { readmeStatus: 429 });
  const result = await runChecks(inputs);
  assert.equal(result.verdict, "READY");
  assert.equal(result.blockers, 0);
  assert.equal(result.unverified, 2);
  assert.deepEqual(result.checks.map((row) => row.id), rowIds);
  assert.deepEqual(result.checks.map((row) => row.state), [
    "pass", "pass", "pass", "unverified", "unverified", "pass",
  ]);
});

test("missing or challenged required checks yield INCOMPLETE with no blockers", async (t) => {
  mockChecks(t, { liveStatus: 403, repoStatus: 429, readmeStatus: 429 });
  for (const checkInputs of [inputs, { ...inputs, liveUrl: "" }, { ...inputs, repoUrl: "" }, {}]) {
    const result = await runChecks(checkInputs);
    assert.equal(result.verdict, "INCOMPLETE");
    assert.equal(result.blockers, 0);
    assert.match(toMarkdown(result, checkInputs), /## ShipCheck — INCOMPLETE/);
    assert.match(toMarkdown(result, checkInputs), /live demo and public repository must both be verified/);
  }
});

test("repo metadata has to explicitly confirm public visibility", async (t) => {
  mockChecks(t, { metadata: {} });
  const result = await runChecks(inputs);
  assert.equal(result.verdict, "INCOMPLETE");
  assert.equal(result.checks[2].state, "unverified");
});

test("GitHub service errors leave repository visibility unverified", async (t) => {
  mockChecks(t, { repoStatus: 503, readmeStatus: 503 });
  const result = await runChecks(inputs);
  assert.equal(result.verdict, "INCOMPLETE");
  assert.equal(result.checks[2].state, "unverified");
  assert.equal(result.checks[3].state, "unverified");
});

test("a live login wall is a blocker even with public repo and README", async (t) => {
  mockChecks(t, { liveBody: '<h1>RackFix</h1><input type="password">' });
  const result = await runChecks(inputs);
  assert.equal(result.verdict, "NOT READY");
  assert.equal(result.blockers, 1);
  assert.match(result.checks[0].evidence, /password field/);
  assert.equal(result.checks[1].state, "unverified");
});

test("a live response without a document cannot pass", async (t) => {
  mockChecks(t, { liveStatus: 204, liveBody: null });
  const result = await runChecks(inputs);
  assert.equal(result.verdict, "NOT READY");
  assert.match(result.checks[0].evidence, /HTTP 204/);
});

test("dot segments in GitHub owner or repository names never reach the API", async (t) => {
  const fetch = mockChecks(t);
  for (const path of ["./repo", "../repo", "owner/.", "owner/..", "owner/...git"]) {
    const result = await runChecks({ repoUrl: `https://github.com/${path}` });
    assert.equal(result.verdict, "INCOMPLETE");
    assert.equal(result.checks[2].state, "unverified");
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("GitHub links use valid host and path separators", async (t) => {
  const fetch = mockChecks(t);
  for (const repoUrl of ["https://github.com:owner/example", "https://other.example/github.com/owner/example"]) {
    const result = await runChecks({ repoUrl });
    assert.equal(result.checks[2].state, "unverified");
  }
  assert.equal(fetch.mock.callCount(), 0);
  for (const repoUrl of ["https://www.github.com/owner/example", "git@github.com:owner/example.git"]) {
    const result = await runChecks({ repoUrl });
    assert.equal(result.checks[2].state, "pass");
  }
  assert.equal(fetch.mock.callCount(), 4);
});

test("README requires a quickstart heading or commands in a code block", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8" }]);
  const cases = [
    ["## Run\nServe the static files.", "pass"],
    ["Getting Started\n---------------", "pass"],
    ["~~~sh\n$ npm install\n~~~", "pass"],
    ["Example\n\n    docker compose up\n", "pass"],
    ["## Live Demo\nOur live demo runs. Try `npm run dev`.", "blocker"],
    ["```text\n# Install\nComing soon\n```", "blocker"],
    ["```sh\nnpm run\n```", "blocker"],
    ["One paragraph.\n    npm install", "blocker"],
    ["<!-- ## Install -->\nComing soon", "blocker"],
  ];
  for (const [body, state] of cases) {
    const mock = t.mock.method(globalThis, "fetch", async (url) =>
      url.pathname.endsWith("/readme") ? new Response(body) : Response.json({ private: false }));
    const result = await runChecks({ repoUrl: inputs.repoUrl });
    assert.equal(result.checks[3].state, state, body);
    assert.equal(result.verdict, state === "blocker" ? "NOT READY" : "INCOMPLETE");
    mock.mock.restore();
  }
});

test("live, GitHub metadata, and video start together, then GitHub reads the README", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "8.8.8.8" }]);
  const requests = new Map();
  t.mock.method(globalThis, "fetch", (url) => new Promise((resolve) => requests.set(url.href, resolve)));
  const videoUrl = "https://video.example/";
  const metadataUrl = "https://api.github.com/repos/owner/example";
  const report = runChecks({ ...inputs, videoUrl });
  await new Promise(setImmediate);
  assert.deepEqual(new Set(requests.keys()), new Set([inputs.liveUrl, metadataUrl, videoUrl]));
  requests.get(videoUrl)(new Response("video"));
  requests.get(metadataUrl)(Response.json({ private: false }));
  await new Promise(setImmediate);
  requests.get(`${metadataUrl}/readme`)(new Response("## Quickstart"));
  requests.get(inputs.liveUrl)(new Response("RackFix"));
  const result = await report;
  assert.equal(result.verdict, "READY");
  assert.deepEqual(result.checks.map((row) => row.id), rowIds);
});

test("markdown report", () => {
  const md = toMarkdown({ verdict: "NOT READY", checkedAt: "t", checks: [
    { name: "Live", state: "blocker", evidence: "HTTP 404", fix: "fix it" }] },
    { liveUrl: "a", repoUrl: "b", videoUrl: "c" });
  assert.match(md, /NOT READY/); assert.match(md, /Fix: fix it/);
});
