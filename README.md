# ShipCheck

**Can a signed-out judge open the exact links you are about to submit?**

Hackathon demos die on protected preview URLs, private repos and login redirects —
discovered by judges, not builders. ShipCheck runs six signed-out checks and returns
one verdict with evidence and a copyable Markdown report.

- **READY** means both the live demo and public repository passed and there are zero blockers.
- **NOT READY** means at least one check found a blocker.
- **INCOMPLETE** means there are zero blockers and the live demo or repository still needs verification.

## Checks
1. Live URL opens signed-out (final redirect followed, login-wall detection)
2. Demo shows expected content (optional expected text)
3. Repository is public
4. README has quickstart guidance in a heading or an install or run command in a code block
5. Demo video reachable (reachability only, content unverified)
6. Response time

An omitted optional field, bot wall, auth challenge, or rate limit can leave a check **unverified**.

## Quickstart
```bash
npm install
npm run dev     # http://localhost:3000
npm test        # checker regression tests
```
Live demo: https://shipcheck-hackodisha.vercel.app

## Judging demo

Select each preset in order, then choose **Run ShipCheck**. Each preset fills the editable form and clears the previous verdict.

1. **Broken example (404)** returns **NOT READY** with HTTP 404 blockers for the live URL and repository.
2. **Login-walled example** points to ShipCheck’s own `/login` demo fixture and returns **NOT READY**. The repository and README checks pass.
3. **Working example — ShipCheck itself** checks ShipCheck’s own live site, repository, and demo video. All six checks pass and the verdict is **READY**.

Run `node scripts/validate.mjs` to check all three examples against the public endpoints and print the evidence. See the [validation guide](docs/validation.md) for browser steps and a place to record observations.

## Security
The server fetches HTTP(S) on ports 80 and 443 and refuses embedded credentials.
It checks resolved addresses on every redirect, drops custom headers on an
origin change, and follows up to five redirects. Each fetch has an 8-second
timeout that includes body reads. Body limits are 512 KiB for live and GitHub
checks and 64 KiB for video. The API allows up to 20 checks per minute per IP.
Known residual: DNS-rebinding TOCTOU between resolution and connect is not pinned
in this version.

Built solo for HackOdisha 6.0 (12–13 Dec 2026).
