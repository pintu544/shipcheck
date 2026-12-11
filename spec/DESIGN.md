# ShipCheck judging demo design

## Request flow

`runChecks` starts one live-page task, one GitHub task, and one video task. The live page supplies reachability, text evidence, and timing without duplicate downloads. GitHub metadata and README run in sequence within their task to limit concurrent requests to the GitHub API. Each task handles its existing failure cases independently. The checker joins results in the order live, text, repository, README, video, then speed. External requests continue through `safeFetch` and redirect validation.

## Presets and interface

A small shared preset module holds both sets of `liveUrl`, `expectedText`, `repoUrl`, and `videoUrl` values. The form and validation script import the same inputs. Both presets use `RackFix` as expected text so the demo highlights correcting the links. Two secondary buttons above the form fields fill them and dismiss stale output. The main action submits the form. The existing dark interface supplies color and spacing. The controls wrap on narrow screens and have visible keyboard focus.

HackOdisha 5.0's Bhavya Patha submission puts a demo preview in its public GitHub README. The form keeps demo, repository, and video fields separately editable to reflect how those artifacts can be shared. The verdict stays adjacent to the individual evidence and fixes. [Bhavya Patha repository](https://github.com/Anushree-Mohanty/Hack-Odisha-Hackathon)

## Data and API

The existing `POST /api/check` request fields and JSON response contract remain in use. The response includes the six check records, verdict, counts, timestamp, and Markdown report. The presets and CLI keep data in memory.

Any blocker produces NOT READY. With zero blockers, live and repository must both pass for READY. Otherwise, INCOMPLETE uses amber and explains the required checks in the page and report. README guidance comes from a quickstart, install, or run heading, or an install or run command in a Markdown code block.

The fetcher allows ports 80 and 443 and checks both IPv4 and IPv6 subnets, including IPv4 addresses encoded as IPv6. Each redirect target goes through the same URL validation. Custom request headers are dropped when the origin changes. The per-hop timer covers the fetch and body read.

## Validation

`node scripts/validate.mjs` runs both examples sequentially for the demo and prints a Markdown table populated from `runChecks`. It exits nonzero if the broken example lacks HTTP 404 blockers for the live URL and repository or a NOT READY verdict, the working example lacks positive live, text, repository, or README evidence or a READY verdict, or the two runs meet or exceed 60 seconds. Browser timing covers both submissions and the switch between presets.

## Risks

1. GitHub rate limits or upstream outages can affect results. Validation shows the observed evidence and treats a missing expected pass as a failed validation.
2. Query completion order can vary. Tests check the order of all six rows and the resulting verdict.
3. Loading a preset during a request can pair an old result with new inputs. Preset controls stay disabled until the request settles.
