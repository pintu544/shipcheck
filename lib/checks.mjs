// ShipCheck core: SSRF-guarded fetching + 6 judge-link checks.
// States: pass | blocker | unverified (401/403/429/bot-wall = grey, never red).
import { lookup } from "node:dns/promises";
import net from "node:net";

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) || // link-local / cloud metadata
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      a >= 224 // multicast/reserved
    );
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    return (
      s === "::1" || s === "::" ||
      s.startsWith("fe8") || s.startsWith("fe9") || s.startsWith("fea") || s.startsWith("feb") ||
      s.startsWith("fc") || s.startsWith("fd") ||
      s.startsWith("::ffff:") && isPrivateIp(s.slice(7))
    );
  }
  return true; // unparseable = block
}

export async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("not a valid URL"); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("only http(s) URLs");
  if (u.username || u.password) throw new Error("URLs with embedded credentials are refused");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("private/loopback address blocked");
  } else {
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal"))
      throw new Error("local hostname blocked");
    const addrs = await lookup(host, { all: true });
    if (!addrs.length) throw new Error("DNS returned no addresses");
    for (const a of addrs) if (isPrivateIp(a.address)) throw new Error(`host resolves to private address (${a.address})`);
  }
  return u;
}

const UA = "ShipCheck/1.0 (+signed-out judge-link check)";

// Fetch with manual redirects, re-validating every hop, size + time caps.
export async function safeFetch(raw, { timeoutMs = 8000, maxBytes = 512 * 1024, headers = {} } = {}) {
  let url = await assertPublicUrl(raw);
  const started = Date.now();
  const chain = [];
  for (let hop = 0; hop <= 5; hop++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(url, {
        redirect: "manual", signal: ctrl.signal,
        headers: { "user-agent": UA, accept: "text/html,application/json,*/*", ...headers },
      });
    } finally { clearTimeout(t); }
    chain.push({ url: url.href, status: res.status });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      if (!loc) return finish(res, url, chain, started, maxBytes);
      if (hop === 5) throw new Error("redirect cap (5) exceeded");
      url = await assertPublicUrl(new URL(loc, url).href); // recheck per redirect
      continue;
    }
    return finish(res, url, chain, started, maxBytes);
  }
  throw new Error("redirect cap (5) exceeded");
}

async function finish(res, finalUrl, chain, started, maxBytes) {
  let body = "";
  try {
    const reader = res.body?.getReader();
    if (reader) {
      const dec = new TextDecoder();
      let n = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        n += value.length;
        if (n <= maxBytes) body += dec.decode(value, { stream: true });
        if (n > maxBytes) { await reader.cancel(); break; }
      }
    }
  } catch { /* body optional */ }
  return { status: res.status, finalUrl: finalUrl.href, chain, body, ms: Date.now() - started,
           contentType: res.headers.get("content-type") || "" };
}

const GREY = [401, 403, 429];
export function detectLoginWall(finalUrl, body) {
  const path = new URL(finalUrl).pathname.toLowerCase();
  if (/(^|\/)(login|log-in|signin|sign-in|auth|sso)(\/|$)/.test(path)) return `redirected to ${path}`;
  const b = (body || "").toLowerCase();
  if (b.includes('type="password"') || b.includes("type='password'")) return "password field on landing page";
  if (/sign in to continue|log in to continue|please sign in|authentication required/.test(b)) return "sign-in prompt in page text";
  return null;
}
const isBotWall = (status, body) =>
  GREY.includes(status) || /just a moment|attention required|verify you are human|cf-challenge/i.test(body || "");

function row(id, name, state, evidence, fix) { return { id, name, state, evidence, fix: fix || null }; }

export async function runChecks({ liveUrl, expectedText, repoUrl, videoUrl }) {
  const checks = [];
  let live = null, liveErr = null;
  if (liveUrl) {
    try { live = await safeFetch(liveUrl); } catch (e) { liveErr = e; }
  }
  // 1 anonymous live URL
  if (!liveUrl) checks.push(row("live", "Live URL opens signed-out", "unverified", "no live URL supplied"));
  else if (liveErr) checks.push(row("live", "Live URL opens signed-out", "blocker", liveErr.name === "AbortError" ? "timed out after 8s" : liveErr.message,
    "Make sure the URL is public and the deployment is running; a sleeping free tier can also time out."));
  else if (isBotWall(live.status, live.body)) checks.push(row("live", "Live URL opens signed-out", "unverified",
    `HTTP ${live.status} at ${live.finalUrl} — bot protection or auth challenge, cannot confirm as a judge would see it`));
  else if (live.status >= 400) checks.push(row("live", "Live URL opens signed-out", "blocker", `HTTP ${live.status} at ${live.finalUrl}`,
    "Fix the deployment or submit the URL that actually serves the demo."));
  else {
    const wall = detectLoginWall(live.finalUrl, live.body);
    if (wall) checks.push(row("live", "Live URL opens signed-out", "blocker", `HTTP ${live.status}, ${wall} (${live.finalUrl})`,
      "Disable deployment protection / SSO for this URL, or submit the public production URL instead of a preview URL."));
    else checks.push(row("live", "Live URL opens signed-out", "pass", `HTTP ${live.status} → ${live.finalUrl}`));
  }
  // 2 expected text
  if (!expectedText) checks.push(row("text", "Demo shows expected content", "unverified", "no expected text supplied — add a word only your demo shows"));
  else if (!live) checks.push(row("text", "Demo shows expected content", "unverified", "live page could not be fetched"));
  else if (live.body.toLowerCase().includes(expectedText.toLowerCase()))
    checks.push(row("text", "Demo shows expected content", "pass", `found “${expectedText}” in page HTML`));
  else checks.push(row("text", "Demo shows expected content", "unverified",
    `“${expectedText}” not in initial HTML — may render client-side; open signed-out to confirm`));
  // 3+4 repo + README
  const m = (repoUrl || "").match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#]|$)/i);
  if (!repoUrl) {
    checks.push(row("repo", "Repository is public", "unverified", "no repo URL supplied"));
    checks.push(row("readme", "README has quickstart/demo", "unverified", "no repo URL supplied"));
  } else if (!m) {
    checks.push(row("repo", "Repository is public", "unverified", "not a recognisable GitHub repo URL"));
    checks.push(row("readme", "README has quickstart/demo", "unverified", "not a recognisable GitHub repo URL"));
  } else {
    const [, owner, repo] = m;
    const gh = { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
    try {
      const r = await safeFetch(`https://api.github.com/repos/${owner}/${repo}`, { headers: gh });
      if (r.status === 200) {
        const j = JSON.parse(r.body);
        checks.push(row("repo", "Repository is public", j.private ? "blocker" : "pass",
          `${owner}/${repo} is ${j.private ? "private" : "public"}`));
      } else if (GREY.includes(r.status)) checks.push(row("repo", "Repository is public", "unverified", `GitHub API HTTP ${r.status} (rate limit/auth)`));
      else checks.push(row("repo", "Repository is public", "blocker", `GitHub API HTTP ${r.status} for ${owner}/${repo} — private or nonexistent to a signed-out judge`,
        "Make the repository public before submitting."));
    } catch (e) { checks.push(row("repo", "Repository is public", "unverified", e.message)); }
    try {
      const r = await safeFetch(`https://api.github.com/repos/${owner}/${repo}/readme`,
        { headers: { ...gh, accept: "application/vnd.github.raw+json" } });
      if (r.status === 200) {
        const has = /(install|getting started|quickstart|usage|run|demo|live)/i.test(r.body);
        checks.push(row("readme", "README has quickstart/demo", has ? "pass" : "blocker",
          has ? `README found (${r.body.length} chars) with run/demo guidance` : `README found (${r.body.length} chars) but no install/run/demo guidance`,
          has ? null : "Add a Quickstart section: install, run, and the live demo link."));
      } else if (GREY.includes(r.status)) checks.push(row("readme", "README has quickstart/demo", "unverified", `GitHub API HTTP ${r.status}`));
      else checks.push(row("readme", "README has quickstart/demo", "blocker", `no README readable (HTTP ${r.status})`,
        "Add a README with what it is, how to run it, and the demo link."));
    } catch (e) { checks.push(row("readme", "README has quickstart/demo", "unverified", e.message)); }
  }
  // 5 video
  if (!videoUrl) checks.push(row("video", "Demo video reachable", "unverified", "no video URL supplied"));
  else {
    try {
      const v = await safeFetch(videoUrl, { maxBytes: 64 * 1024 });
      if (isBotWall(v.status, v.body)) checks.push(row("video", "Demo video reachable", "unverified", `HTTP ${v.status} at ${v.finalUrl} — platform challenge; content unverified`));
      else if (v.status >= 400) checks.push(row("video", "Demo video reachable", "blocker", `HTTP ${v.status} at ${v.finalUrl}`,
        "Check the video is public/unlisted (not private) and the link is exact."));
      else checks.push(row("video", "Demo video reachable", "pass", `HTTP ${v.status} → ${v.finalUrl} (reachability only, content unverified)`));
    } catch (e) { checks.push(row("video", "Demo video reachable", "blocker", e.name === "AbortError" ? "timed out after 8s" : e.message)); }
  }
  // 6 response time
  if (!live) checks.push(row("speed", "Response time", liveUrl ? "blocker" : "unverified", liveUrl ? "no response measured" : "no live URL supplied"));
  else checks.push(row("speed", "Response time", live.ms <= 10000 ? "pass" : "blocker",
    `${live.ms} ms to final response${live.ms > 5000 ? " — slow; judges may not wait, consider a keep-alive or faster tier" : ""}`));
  const blockers = checks.filter((c) => c.state === "blocker").length;
  const unverified = checks.filter((c) => c.state === "unverified").length;
  return { verdict: blockers ? "NOT READY" : "READY", blockers, unverified, checks, checkedAt: new Date().toISOString() };
}

export function toMarkdown(r, inputs) {
  const icon = { pass: "✅", blocker: "⛔", unverified: "⚠️" };
  const lines = [`## ShipCheck — ${r.verdict}`, ``,
    `Live: ${inputs.liveUrl || "—"} · Repo: ${inputs.repoUrl || "—"} · Video: ${inputs.videoUrl || "—"}`, ``];
  for (const c of r.checks) lines.push(`- ${icon[c.state]} **${c.name}** — ${c.evidence}${c.fix ? `\n  - Fix: ${c.fix}` : ""}`);
  lines.push(``, `Checked signed-out at ${r.checkedAt}. ⚠️ = could not verify (bot wall/auth/rate limit), not a failure.`);
  return lines.join("\n");
}
