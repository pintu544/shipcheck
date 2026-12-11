"use client";
import { useState } from "react";
import { DEMO_PRESETS } from "../lib/presets.mjs";

const ICON = { pass: "✓", blocker: "✕", unverified: "?" };
const VERDICT_STYLE = { READY: "ready", "NOT READY": "notready", INCOMPLETE: "incomplete" };

export default function Page() {
  const [form, setForm] = useState({ liveUrl: "", expectedText: "", repoUrl: "", videoUrl: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  function resetReport() {
    setError("");
    setResult(null);
    setCopied(false);
  }

  function loadExample(inputs) {
    setForm(inputs);
    resetReport();
  }

  const set = (key) => (event) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [key]: value }));
    resetReport();
  };

  async function run(e) {
    e.preventDefault();
    setBusy(true);
    resetReport();
    try {
      const r = await fetch("/api/check", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setResult(j);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h1>ShipCheck</h1>
      <p className="sub">Can a signed-out judge open the exact links you are about to submit?
        Paste them below — six checks, evidence for each, one verdict. No score to game.</p>
      <form onSubmit={run}>
        <div className="presets">
          {DEMO_PRESETS.map(({ id, label, inputs }) => (
            <button key={id} className="ghost" type="button" disabled={busy} onClick={() => loadExample(inputs)}>
              {label}
            </button>
          ))}
        </div>
        <label>Live demo URL
          <input name="liveUrl" placeholder="https://your-demo.vercel.app" value={form.liveUrl}
            onChange={set("liveUrl")} inputMode="url" spellCheck={false} readOnly={busy} /></label>
        <label>Expected text on the demo (optional — a word only your demo shows)
          <input name="expectedText" placeholder="e.g. your product name" value={form.expectedText}
            onChange={set("expectedText")} readOnly={busy} /></label>
        <label>GitHub repository URL
          <input name="repoUrl" placeholder="https://github.com/you/your-repo" value={form.repoUrl}
            onChange={set("repoUrl")} inputMode="url" spellCheck={false} readOnly={busy} /></label>
        <label>Demo video URL (optional)
          <input name="videoUrl" placeholder="https://youtube.com/watch?v=…" value={form.videoUrl}
            onChange={set("videoUrl")} inputMode="url" spellCheck={false} readOnly={busy} /></label>
        <button type="submit" disabled={busy}>{busy ? "Checking signed-out…" : "Run ShipCheck"}</button>
      </form>
      {error && <p className="err" role="alert">{error}</p>}
      <div role="status">
        {result && (
          <div className={`verdict ${VERDICT_STYLE[result.verdict]}`}>
            {result.verdict}
            <small>{result.blockers} {result.blockers === 1 ? "blocker" : "blockers"} · {result.unverified} unverified</small>
            {result.verdict === "INCOMPLETE" && <small>Verify the live demo and public repository to get a READY verdict.</small>}
          </div>
        )}
      </div>
      {result && (
        <section aria-label="Check evidence">
          <div>
            {result.checks.map((c) => (
              <div className={`row ${c.state}`} key={c.id}>
                <span className="dot" aria-label={c.state}>{ICON[c.state]}</span>
                <div><b>{c.name}</b><div className="ev">{c.evidence}</div>
                  {c.fix && <div className="fix">Fix: {c.fix}</div>}</div>
              </div>
            ))}
          </div>
          <p><button type="button" className="ghost" onClick={async () => {
            await navigator.clipboard.writeText(result.markdown); setCopied(true);
          }}>{copied ? "Copied ✓" : "Copy Markdown report"}</button></p>
        </section>
      )}
      <footer>Checks run server-side with no cookies or login — the way a judge sees your links.
        Private/loopback targets are refused (SSRF guard). Built for HackOdisha 6.0.</footer>
    </main>
  );
}
