import { performance } from "node:perf_hooks";
import { runChecks } from "../lib/checks.mjs";
import { DEMO_PRESETS } from "../lib/presets.mjs";

const expected = {
  broken: { verdict: "NOT READY", states: { live: "blocker", repo: "blocker" } },
  login: { verdict: "NOT READY", states: { live: "blocker", repo: "pass", readme: "pass" } },
  working: {
    verdict: "READY",
    states: { live: "pass", text: "pass", repo: "pass", readme: "pass", video: "pass", speed: "pass" },
  },
};
const failures = [];
const started = performance.now();
const seconds = (ms) => (ms / 1000).toFixed(2);
const tableCell = (text) => text.replaceAll("|", "\\|").replace(/\r?\n/g, " ");

console.log(`# ShipCheck demo validation\n\nStarted ${new Date().toISOString()}.`);
for (const { id, label, inputs } of DEMO_PRESETS) {
  const runStarted = performance.now();
  const result = await runChecks(inputs);
  const elapsed = performance.now() - runStarted;

  console.log(`\n## ${label} — ${result.verdict}\n`);
  console.log(`Checked ${result.checkedAt} in ${seconds(elapsed)} s.`);
  console.log(`\n| Check | State | Evidence |\n| --- | --- | --- |`);
  for (const { name, state, evidence } of result.checks) {
    console.log(`| ${name} | ${state} | ${tableCell(evidence)} |`);
  }

  if (!Object.hasOwn(expected, id)) {
    failures.push(`${label} (${id}) has no validation expectation.`);
    continue;
  }
  const expectation = expected[id];
  if (result.verdict !== expectation.verdict) {
    failures.push(`${label} verdict was ${result.verdict}. Expected ${expectation.verdict}.`);
  }
  for (const [checkId, expectedState] of Object.entries(expectation.states)) {
    const actual = result.checks.find((check) => check.id === checkId);
    if (actual?.state !== expectedState) {
      failures.push(`${label} ${checkId} check was ${actual?.state ?? "missing"}. Expected ${expectedState}.`);
    }
  }
  if (id === "broken") {
    for (const [checkId, prefix] of [["live", "HTTP 404 "], ["repo", "GitHub API HTTP 404 "]]) {
      const actual = result.checks.find((check) => check.id === checkId);
      if (!actual?.evidence.startsWith(prefix)) {
        failures.push(`Broken example ${checkId} check did not return the expected HTTP 404.`);
      }
    }
  }
}

const total = performance.now() - started;
console.log(`\nTotal elapsed time ${seconds(total)} s.`);
if (total >= 60_000) failures.push("All examples must complete in under 60 seconds.");
if (failures.length) {
  console.error(`\nValidation failed\n${failures.map((failure) => `- ${failure}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("Validation passed.");
}
