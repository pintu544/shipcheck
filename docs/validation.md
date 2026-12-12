# Validate the judging demo

Run the live validation from the repository root. It uses the same preset inputs and checker as the form and prints UTC timestamps, elapsed times, verdicts, and evidence for all six checks.

```sh
npm test
npm run build
node scripts/validate.mjs
```

The script expects **NOT READY** with live and repository HTTP 404 blockers for the broken example, **NOT READY** with a live blocker and passing repository and README checks for the login-walled example, and **READY** with all six checks passing for the working example. It exits with status 1 if a preset has no expectations, any result differs from its expectations, or all runs together take 60 seconds or more. Read the evidence in the output if GitHub or the live site is unreachable or rate-limited.

## Browser walkthrough

1. Start ShipCheck with `npm run dev` and open the local URL it prints in a signed-out browser.
2. Start a stopwatch. Choose **Broken example (404)** and select **Run ShipCheck**. Confirm **NOT READY** and the live and repository HTTP 404 blockers.
3. Choose **Login-walled example** and confirm the previous report clears and the live URL points to ShipCheck’s `/login` demo fixture. Select **Run ShipCheck** and confirm **NOT READY** with a live login-wall blocker and passing repository and README checks.
4. Choose **Working example — ShipCheck itself** and select **Run ShipCheck**. Stop the stopwatch at **READY**. Confirm that the live URL, expected text, repository, README, video, and response time all pass.
5. Check that all three example buttons work by keyboard and on a narrow viewport. Use **Copy Markdown report** to capture the evidence.

## Record a run

| UTC timestamp | Environment and viewport | Broken verdict and evidence | Login-walled verdict and evidence | Working verdict and evidence | Total elapsed |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

## Verification on 2026-12-11

| Session started (UTC) | Environment and viewport | Broken verdict and evidence | Working verdict and evidence | Total elapsed |
| --- | --- | --- | --- | --- |
| 18:49:53 | Node CLI | NOT READY, live and repository returned HTTP 404 | READY, live returned HTTP 200, expected text and README passed, repository was public | 5.22 s |
| 18:50:16 | Chromium desktop, 1280 × 900 | NOT READY, live and repository returned HTTP 404 | READY, live, expected text, repository, and README passed | 6.10 s |
| 18:50:16 | Chromium mobile, 390 × 844 | NOT READY, live and repository returned HTTP 404 | READY, live, expected text, repository, and README passed | 3.21 s |

Re-verified 12 Dec 2026 IST: plain `node scripts/validate.mjs` passed (Broken NOT READY, Working READY, 4.24s total). Note: 198.18.0.0/15 benchmarking range is intentionally not blocked — fake-IP proxies resolve public hosts into it, causing false blockers.

## Three-preset verification on 2026-12-12 (IST)

The Node CLI run took 7.13s total. Broken and Login-walled returned **NOT READY**, and Working returned **READY** with all six checks passing. The run preceded the switch to ShipCheck’s `/login` fixture.

Re-verified against the deployed live API on 2026-12-12 ~20:03 IST (after the `/login` fixture switch): Broken **NOT READY** (live + repository HTTP 404 blockers), Login-walled **NOT READY** (live redirected to `/login`, repository + README pass), Working **READY** with all six checks passing. `npm test` 22/22.
