# Validate the judging demo

Run the live validation from the repository root. It uses the same preset inputs and checker as the form and prints UTC timestamps, elapsed times, verdicts, and evidence for all six checks.

```sh
npm test
npm run build
node scripts/validate.mjs
```

The script exits with status 1 if the broken example lacks HTTP 404 blockers for the live URL and repository, if the working example lacks a READY verdict or any of the live, expected text, repository, and README passes, or if both runs take 60 seconds or more. Read the evidence in the output if GitHub or the live site is unreachable or rate-limited.

## Browser walkthrough

1. Start ShipCheck with `npm run dev` and open the local URL it prints in a signed-out browser.
2. Start a stopwatch. Choose **Broken example** and select **Run ShipCheck**. Confirm **NOT READY** and the live and repository blockers.
3. Choose **Working example** and confirm the old report clears. Select **Run ShipCheck** again. Stop the stopwatch at **READY**. The live URL, expected text, repository, and README should pass. Video stays unverified because the preset leaves it blank.
4. Check that both example buttons work by keyboard and on a narrow viewport. Use **Copy Markdown report** to capture the evidence.

## Record a run

| UTC timestamp | Environment and viewport | Broken verdict and evidence | Working verdict and evidence | Total elapsed |
| --- | --- | --- | --- | --- |
| | | | | |

## Verification on 2026-12-11

| Session started (UTC) | Environment and viewport | Broken verdict and evidence | Working verdict and evidence | Total elapsed |
| --- | --- | --- | --- | --- |
| 18:49:53 | Node CLI | NOT READY, live and repository returned HTTP 404 | READY, live returned HTTP 200, expected text and README passed, repository was public | 5.22 s |
| 18:50:16 | Chromium desktop, 1280 × 900 | NOT READY, live and repository returned HTTP 404 | READY, live, expected text, repository, and README passed | 6.10 s |
| 18:50:16 | Chromium mobile, 390 × 844 | NOT READY, live and repository returned HTTP 404 | READY, live, expected text, repository, and README passed | 3.21 s |

The default sandbox resolver supplied synthetic addresses in the blocked `198.18.0.0/15` range, and the plain CLI command exited 1. For the runs above, a temporary verification adapter supplied public DNS records for the two demo hosts while the checker fetched real upstream responses. The repository contains no verification adapter.
