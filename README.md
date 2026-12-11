# ShipCheck

**Can a signed-out judge open the exact links you are about to submit?**

Hackathon demos die on protected preview URLs, private repos and login redirects —
discovered by judges, not builders. ShipCheck runs six signed-out checks and returns
one verdict: **READY** or **NOT READY**, with evidence and a copyable Markdown report.

## Checks
1. Live URL opens signed-out (final redirect followed, login-wall detection)
2. Demo shows expected content (optional expected text)
3. Repository is public
4. README has quickstart/demo guidance
5. Demo video reachable (reachability only, content unverified)
6. Response time

States: pass / blocker / **unverified** — 401/403/429 and bot walls are grey, never red.
No /100 score.

## Quickstart
```bash
npm install
npm run dev     # http://localhost:3000
npm test        # SSRF guard + login-wall tests
```
Live demo: deployed on Vercel (link in repo About).

## Security
Server-side fetching is SSRF-guarded: http(s) only, embedded credentials refused,
DNS resolved and private/loopback/link-local/CGNAT ranges blocked, rechecked on
every redirect (cap 5), 512 KB body cap, 8 s timeout per fetch, 20 checks/min/IP.
Known residual: DNS-rebinding TOCTOU between resolution and connect is not pinned
in this version.

Built solo for HackOdisha 6.0 (12–13 Dec 2026).
