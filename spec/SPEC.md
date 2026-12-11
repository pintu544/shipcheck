# ShipCheck judging demo requirements

## Problem

A hackathon entrant needs to see what a signed-out judge can open and quickly demonstrate how fixing submission links changes the result.

## Users

- Entrants checking live, repository, and video links before submission.
- HackOdisha judges watching the broken-to-working demonstration.

## Functional requirements

1. The checker SHALL run independent requests concurrently where safe and return exactly six rows in the existing order.
2. Broken example SHALL fill a 404 live URL and a private-or-nonexistent GitHub repository URL. Working example SHALL fill `https://pintu544.github.io/rackfix/`, `https://github.com/pintu544/rackfix`, and the expected text `RackFix`. Both examples SHALL clear the video field.
3. Each preset SHALL be keyboard operable and keep the form editable before submission. A prior verdict SHALL clear when the preset changes.
4. The validation script SHALL run both real examples and report the verdict, each check state, evidence, time of the run, and elapsed duration. The documentation SHALL show how to run it and where to record observations.
5. Tests SHALL cover the six-row verdict, unverified challenges, a login wall, and boundaries in private-IP detection.
6. The verdict SHALL be NOT READY with any blocker. With zero blockers, it SHALL be READY when live and repository checks both pass, and INCOMPLETE otherwise. The interface and Markdown report SHALL display the verdict.
7. README evidence SHALL pass only when the README includes a quickstart, install, or run heading, or a code block containing an install or run command. GitHub owner and repository names of `.` or `..` SHALL be rejected.

## Non-functional requirements

- The browser demo SHALL show NOT READY followed by READY in under 60 seconds in a measured run with the external endpoints reachable.
- All outbound checks SHALL use the SSRF guard and allow only HTTP(S) on ports 80 and 443. The guard SHALL cover reserved, documentation, benchmarking, and transition address ranges identified in review, validate each redirect, remove custom headers after an origin change, and keep the timeout active through the response body. The project adds zero dependencies.

## Scope exclusions

Additional checks, provider integrations, persistent results, deployment, and commits.

## Judging walkthrough priorities

- Demo clarity comes from the ready-to-load examples and visible blockers in FR 2–3.
- Reproducibility comes from live validation and regression coverage in FR 4–5.
