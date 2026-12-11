"use client";
import { useState } from "react";

const ICON = { pass: "✓", blocker: "✕", unverified: "?" };

export default function Page() {
  const [form, setForm] = useState({ liveUrl: "", expectedText: "", repoUrl: "", videoUrl: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function run(e) {
    e.preventDefault();
    setBusy(true); setError(""); setResult(null); setCopied(false);
    try {
      const r = await fetch("/api/check", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setResult(j);
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  return (
    <main>
      <h1>ShipCheck</h1>
      <p className="sub">Can a signed-out judge open the exact links you are about to submit?
        Paste them below — six checks, evidence for each, one verdict. No score to game.</p>
      <form onSubmit={run}>
        <label>Live demo URL
          <input placeholder="https://your-demo.vercel.app" value={form.liveUrl} onChange={set("liveUrl")} inputMode="url" /></label>
        <label>Expected text on the demo (optional — a word only your demo shows)
          <input placeholder="e.g. your product name" value={form.expectedText} onChange={set("expectedText")} /></label>
        <label>GitHub repository URL
          <input placeholder="https://github.com/you/your-repo" value={form.repoUrl} onChange={set("repoUrl")} inputMode="url" /></label>
        <label>Demo video URL
          <input placeholder="https://youtube.com/watch?v=…" value={form.videoUrl} onChange={set("videoUrl")} inputMode="url" /></label>
        <button disabled={busy}>{busy ? "Checking signed-out…" : "Run ShipCheck"}</button>
      </form>
      {error && <p className="err" role="alert">{error}</p>}
      {result && (
        <section aria-live="polite">
          <div className={`verdict ${result.verdict === "READY" ? "ready" : "notready"}`}>
            {result.verdict}
            <small>{result.blockers} blocker(s) · {result.unverified} unverified — unverified means bot wall,
              auth challenge or rate limit stopped the check; it is never counted as a failure.</small>
          </div>
          <div>
            {result.checks.map((c) => (
              <div className={`row ${c.state}`} key={c.id}>
                <span className="dot" aria-label={c.state}>{ICON[c.state]}</span>
                <div><b>{c.name}</b><div className="ev">{c.evidence}</div>
                  {c.fix && <div className="fix">Fix: {c.fix}</div>}</div>
              </div>
            ))}
          </div>
          <p><button className="ghost" onClick={async () => {
            await navigator.clipboard.writeText(result.markdown); setCopied(true);
          }}>{copied ? "Copied ✓" : "Copy Markdown report"}</button></p>
        </section>
      )}
      <footer>Checks run server-side with no cookies or login — the way a judge sees your links.
        Private/loopback targets are refused (SSRF guard). Built for HackOdisha 6.0.</footer>
    </main>
  );
}
