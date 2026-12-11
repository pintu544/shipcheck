// ShipCheck core: SSRF-guarded fetching + 6 judge-link checks.
// States: pass | blocker | unverified (401/403/429/bot-wall = grey, never red).
import dns from "node:dns/promises";
import net from "node:net";

const blockedIps = new net.BlockList();

for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
]) blockedIps.addSubnet(address, prefix);

for (const [address, prefix] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["2001::", 32], ["2002::", 16],
  ["fc00::", 7], ["fe80::", 10], ["fec0::", 10],
]) blockedIps.addSubnet(address, prefix, "ipv6");

export function isPrivateIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return blockedIps.check(ip);
  // BlockList also checks IPv4-mapped IPv6 addresses against IPv4 subnets.
  if (family === 6) return blockedIps.check(ip.split("%", 1)[0], "ipv6");
  return true;
}

export async function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("not a valid URL"); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("only http(s) URLs");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("only ports 80 and 443 are allowed");
  if (u.username || u.password) throw new Error("URLs with embedded credentials are refused");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("private/loopback address blocked");
  } else {
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal"))
      throw new Error("local hostname blocked");
    const addrs = await dns.lookup(host, { all: true });
    if (!addrs.length) throw new Error("DNS returned no addresses");
    for (const a of addrs) if (isPrivateIp(a.address)) throw new Error(`host resolves to private address (${a.address})`);
  }
  return u;
}

const UA = "ShipCheck/1.0 (+signed-out judge-link check)";
const REDIRECTS = [301, 302, 303, 307, 308];

// Fetch with manual redirects, re-validating every hop, size + time caps.
export async function safeFetch(raw, { timeoutMs = 8000, maxBytes = 512 * 1024, headers = {} } = {}) {
  let url = await assertPublicUrl(raw);
  const started = Date.now();
  const chain = [];
  for (let hop = 0; hop <= 5; hop++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        redirect: "manual", signal: ctrl.signal,
        headers: { "user-agent": UA, accept: "text/html,application/json,*/*", ...headers },
      });
      chain.push({ url: url.href, status: res.status });
      const location = REDIRECTS.includes(res.status) && res.headers.get("location");
      if (!location) return await finish(res, url, chain, started, maxBytes);

      await res.body?.cancel();
      if (hop === 5) throw new Error("redirect cap (5) exceeded");
      const target = new URL(location, url);
      if (target.origin !== url.origin) headers = {};
      url = await assertPublicUrl(target.href);
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error("redirect cap (5) exceeded");
}

async function finish(res, finalUrl, chain, started, maxBytes) {
  let body = "";
  const reader = res.body?.getReader();
  if (reader) {
    const decoder = new TextDecoder();
    let remaining = maxBytes;
    while (remaining > 0) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, remaining);
      body += decoder.decode(chunk, { stream: true });
      remaining -= chunk.length;
    }
    if (remaining === 0) await reader.cancel();
    body += decoder.decode();
  }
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

async function checkLive(liveUrl, expectedText) {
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
  else if (live.status < 200 || live.status >= 300 || live.status === 204 || live.status === 205) checks.push(row("live", "Live URL opens signed-out", "blocker", `HTTP ${live.status} at ${live.finalUrl}`,
    "Fix the deployment or submit the URL that actually serves the demo."));
  else {
    const wall = detectLoginWall(live.finalUrl, live.body);
    if (wall) checks.push(row("live", "Live URL opens signed-out", "blocker", `HTTP ${live.status}, ${wall} (${live.finalUrl})`,
      "Disable deployment protection / SSO for this URL, or submit the public production URL instead of a preview URL."));
    else checks.push(row("live", "Live URL opens signed-out", "pass", `HTTP ${live.status} → ${live.finalUrl}`));
  }
  // 2 expected text
  if (!expectedText) checks.push(row("text", "Demo shows expected content", "unverified", "no expected text supplied — add a word only your demo shows"));
  else if (checks[0].state !== "pass") checks.push(row("text", "Demo shows expected content", "unverified", "signed-out live page could not be verified"));
  else if (live.body.toLowerCase().includes(expectedText.toLowerCase()))
    checks.push(row("text", "Demo shows expected content", "pass", `found “${expectedText}” in page HTML`));
  else checks.push(row("text", "Demo shows expected content", "unverified",
    `“${expectedText}” not in initial HTML — may render client-side; open signed-out to confirm`));
  // Response time shares the live request.
  const speed = live
    ? row("speed", "Response time", live.ms <= 10000 ? "pass" : "blocker",
      `${live.ms} ms to final response${live.ms > 5000 ? " — slow; judges may not wait, consider a keep-alive or faster tier" : ""}`)
    : row("speed", "Response time", liveUrl ? "blocker" : "unverified", liveUrl ? "no response measured" : "no live URL supplied");
  return [...checks, speed];
}

const QUICKSTART_HEADING = /^(?:quick[ -]?start|getting started|install(?:ation|ing)?|(?:how to )?run(?:ning)?|local (?:setup|development))\b/i;
const QUICKSTART_COMMAND = /^(?:npm (?:ci|install|start)|(?:pnpm|yarn|bun) (?:install|start|dev)|(?:npm|pnpm|yarn|bun) run \S+|(?:npx|bunx|node|python[23]?) \S+|pip[23]? install \S+|uv (?:sync|run \S+)|go (?:run|install) \S+|(?:cargo|dotnet) run|docker (?:compose up|run \S+)|make|\.\/\S+)(?:\s|$)/i;

function isQuickstartCommand(line) {
  return QUICKSTART_COMMAND.test(line.trim().replace(/^\$\s+/, ""));
}

function hasQuickstart(readme) {
  const lines = readme.replace(/<!--[\s\S]*?(?:-->|$)/g, "").split(/\r?\n/);
  let fence = "";
  let canIndent = true;
  for (const [index, line] of lines.entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker && marker[1].startsWith(fence) && !marker[2].trim()) {
        fence = "";
        canIndent = true;
      } else if (isQuickstartCommand(line)) return true;
    } else if (marker) {
      fence = marker[1];
    } else if (!line.trim()) {
      canIndent = true;
    } else if (/^(?: {4}|\t)/.test(line)) {
      if (canIndent && isQuickstartCommand(line)) return true;
    } else {
      const atx = line.match(/^ {0,3}#{1,6}[ \t]+(.+)/);
      const setext = /^ {0,3}(?:=+|-+)[ \t]*$/.test(lines[index + 1] || "");
      if ((atx || setext) && QUICKSTART_HEADING.test(atx ? atx[1] : line.trim())) return true;
      canIndent = Boolean(atx);
    }
  }
  return false;
}

const REPO_CHECK = "Repository is public";
const README_CHECK = "README has quickstart guidance";

async function checkGitHub(repoUrl) {
  const match = (repoUrl || "").match(/^(?:(?:(?:https?|git):\/\/|ssh:\/\/git@)?(?:www\.)?github\.com\/|git@github\.com:)([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#]|$)/i);
  if (!match || match.slice(1).some((part) => part === "." || part === "..")) {
    const evidence = repoUrl ? "not a recognisable GitHub repo URL" : "no repo URL supplied";
    return [row("repo", REPO_CHECK, "unverified", evidence), row("readme", README_CHECK, "unverified", evidence)];
  }
  const [, owner, repo] = match;
  const fullName = `${owner}/${repo}`;
  const apiUrl = `https://api.github.com/repos/${fullName}`;
  const headers = { accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  let repository;
  try {
    const response = await safeFetch(apiUrl, { headers });
    if (response.status === 200) {
      const data = JSON.parse(response.body);
      if (typeof data?.private !== "boolean") throw new Error("GitHub response did not confirm repository visibility");
      repository = row("repo", REPO_CHECK, data.private ? "blocker" : "pass",
        `${fullName} is ${data.private ? "private" : "public"}`);
    } else if (GREY.includes(response.status) || response.status >= 500) {
      repository = row("repo", REPO_CHECK, "unverified", `GitHub API HTTP ${response.status} for ${fullName}`);
    } else {
      const evidence = `GitHub API HTTP ${response.status} for ${fullName}`;
      repository = row("repo", REPO_CHECK, "blocker",
        response.status === 404 ? `${evidence} — private or nonexistent to a signed-out judge` : evidence,
        "Make the repository public before submitting.");
    }
  } catch (error) {
    repository = row("repo", REPO_CHECK, "unverified", error.message);
  }

  let readme;
  try {
    const response = await safeFetch(`${apiUrl}/readme`, { headers: { ...headers, accept: "application/vnd.github.raw+json" } });
    if (response.status === 200) {
      const hasGuidance = hasQuickstart(response.body);
      const evidence = `README found (${response.body.length} chars)`;
      readme = hasGuidance
        ? row("readme", README_CHECK, "pass", `${evidence} with install or run guidance`)
        : row("readme", README_CHECK, "blocker", `${evidence} without an install or run heading or command`,
          "Add a Quickstart section with instructions to install or run the project.");
    } else if (GREY.includes(response.status) || response.status >= 500) {
      readme = row("readme", README_CHECK, "unverified", `GitHub API HTTP ${response.status}`);
    } else {
      readme = row("readme", README_CHECK, "blocker", `no README readable (HTTP ${response.status})`,
        "Add a README with what it is, how to run it, and the demo link.");
    }
  } catch (error) {
    readme = row("readme", README_CHECK, "unverified", error.message);
  }
  return [repository, readme];
}

async function checkVideo(videoUrl) {
  const name = "Demo video reachable";
  if (!videoUrl) return row("video", name, "unverified", "no video URL supplied");
  try {
    const video = await safeFetch(videoUrl, { maxBytes: 64 * 1024 });
    if (isBotWall(video.status, video.body)) {
      return row("video", name, "unverified", `HTTP ${video.status} at ${video.finalUrl} — platform challenge; content unverified`);
    }
    if (video.status < 200 || video.status >= 300) {
      return row("video", name, "blocker", `HTTP ${video.status} at ${video.finalUrl}`,
        "Check the video is public/unlisted (not private) and the link is exact.");
    }
    return row("video", name, "pass", `HTTP ${video.status} → ${video.finalUrl} (reachability only, content unverified)`);
  } catch (error) {
    return row("video", name, "blocker", error.name === "AbortError" ? "timed out after 8s" : error.message);
  }
}

export async function runChecks({ liveUrl, expectedText, repoUrl, videoUrl }) {
  const [[live, content, speed], [repo, readme], video] = await Promise.all([
    checkLive(liveUrl, expectedText),
    checkGitHub(repoUrl),
    checkVideo(videoUrl),
  ]);
  const checks = [live, content, repo, readme, video, speed];
  const blockers = checks.filter((c) => c.state === "blocker").length;
  const unverified = checks.filter((c) => c.state === "unverified").length;
  const requiredPassed = live.state === "pass" && repo.state === "pass";
  const verdict = blockers ? "NOT READY" : requiredPassed ? "READY" : "INCOMPLETE";
  return { verdict, blockers, unverified, checks, checkedAt: new Date().toISOString() };
}

export function toMarkdown(r, inputs) {
  const icon = { pass: "✅", blocker: "⛔", unverified: "⚠️" };
  const lines = [`## ShipCheck — ${r.verdict}`, ``,
    `Live: ${inputs.liveUrl || "—"} · Repo: ${inputs.repoUrl || "—"} · Video: ${inputs.videoUrl || "—"}`, ``];
  if (r.verdict === "INCOMPLETE") lines.push("The live demo and public repository must both be verified before ShipCheck can mark the submission READY.", "");
  for (const c of r.checks) lines.push(`- ${icon[c.state]} **${c.name}** — ${c.evidence}${c.fix ? `\n  - Fix: ${c.fix}` : ""}`);
  lines.push(``, `Checked signed-out at ${r.checkedAt}. ⚠️ = unverified.`);
  return lines.join("\n");
}
