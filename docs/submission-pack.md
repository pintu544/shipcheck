# ShipCheck — HackOdisha 6.0 submission pack

Submit by: 13 Dec 2026 12:00 IST (target 10:00). Solo, team Tech Bro if asked.

## Paste-ready fields
- Project name: ShipCheck
- Tagline: Can a signed-out judge open the exact links you are about to submit?
- Live demo: https://shipcheck-hackodisha.vercel.app
- GitHub repo: https://github.com/pintu544/shipcheck
- Demo video: docs/shipcheck-demo.mp4 in repo (63s slide demo, honestly labelled; upload to YouTube/Drive if form requires a link — raw: https://raw.githubusercontent.com/pintu544/shipcheck/main/docs/shipcheck-demo.mp4)

## Description
Hackathon demos die on protected preview URLs, private repos and login redirects — discovered by judges, not builders. ShipCheck runs six signed-out checks on the exact links you are about to submit: live URL opens signed-out (login-wall detection), demo shows expected content, repository is public, README has quickstart guidance, demo video reachable, and response time. It returns one verdict — READY, NOT READY, or INCOMPLETE — with evidence per check and a copyable Markdown report. Bot walls, auth challenges and rate limits are marked unverified, never false blockers.

## How to judge (60 seconds)
1. Open https://shipcheck-hackodisha.vercel.app
2. Choose **Broken example (404)** and select **Run ShipCheck**. Expect **NOT READY** with HTTP 404 blockers for the live URL and repository.
3. Choose **Login-walled example** and select **Run ShipCheck**. ShipCheck’s `/login` demo fixture triggers a live login-wall blocker. Expect **NOT READY** with passing repository and README checks.
4. Choose **Working example — ShipCheck itself** and select **Run ShipCheck**. ShipCheck checks its own live site, repository, and demo video. Expect **READY** with all six checks passing.
5. Copy the Markdown report.

## Built with
Next.js, React, Node.js. Server-side checker with SSRF guard: HTTP(S) ports 80/443 only, no embedded credentials, resolved-address checks on every redirect, headers dropped on origin change, max 5 redirects, 8s timeout incl. body, body caps, 20 checks/min/IP.

## Verified (12 Dec 2026 IST)
- Live: HTTP 200.
- `npm test` passed 22/22 tests.
- Live API re-verified 12 Dec 2026 ~20:03 IST against the deployed site, after the switch to ShipCheck’s `/login` fixture: Broken **NOT READY** (live + repository HTTP 404 blockers), Login-walled **NOT READY** (live login-wall blocker, repository + README pass), Working **READY** with all six checks passing.
- Repo public, description/homepage/5 topics set.
- Desktop + mobile Chromium walkthroughs recorded in repo docs/validation.md.

## Honest limits
- Video check is reachability only; content unverified.
- DNS-rebinding TOCTOU between resolution and connect is not pinned in this version.
- Demo video is a slide demo with verified numbers, not a screen recording.
- No sponsor track claimed unless Devfolio shows a fit at filing; check tracks/Livefolio code before submitting.

## Checklist
- [ ] Check Devfolio tracks + Livefolio code
- [ ] Upload video link if required (YouTube/Drive preferred over raw GitHub)
- [ ] File on Devfolio, verify submission page shows live + repo links
- [ ] Re-run Broken → Login-walled → Working on live site after filing
