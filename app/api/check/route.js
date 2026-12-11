import { runChecks, toMarkdown } from "../../../lib/checks.mjs";

export const runtime = "nodejs";
export const maxDuration = 30;

const hits = new Map(); // ip -> [timestamps], 20/min
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 20;
}

export async function POST(req) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) return Response.json({ error: "rate limit: 20 checks/min" }, { status: 429 });
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "invalid JSON" }, { status: 400 }); }
  const clean = (v) => (typeof v === "string" ? v.trim().slice(0, 2048) : "");
  const inputs = {
    liveUrl: clean(body.liveUrl), expectedText: clean(body.expectedText).slice(0, 200),
    repoUrl: clean(body.repoUrl), videoUrl: clean(body.videoUrl),
  };
  if (!inputs.liveUrl && !inputs.repoUrl && !inputs.videoUrl)
    return Response.json({ error: "supply at least one of liveUrl, repoUrl, videoUrl" }, { status: 400 });
  const result = await runChecks(inputs);
  return Response.json({ ...result, markdown: toMarkdown(result, inputs) });
}

export async function GET() {
  return Response.json({ ok: true, service: "shipcheck", checks: 6 });
}
