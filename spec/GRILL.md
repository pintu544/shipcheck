# ShipCheck judging demo decisions

1. **What proves the demo works?** In one signed-out browser session, load Broken example, run it, load Working example, and run it. The verdict changes from NOT READY to READY in under 60 seconds.
2. **What goes in the working example?** The RackFix GitHub Pages URL, the public `pintu544/rackfix` repository, and `RackFix` as expected text.
3. **What makes the broken example reproducible?** Use the RackFix Pages path `shipcheck-missing-demo-6a0f1e/` and the GitHub repository `pintu544/shipcheck-missing-demo-6a0f1e`. Both returned HTTP 404 in the baseline run.
4. **What about video?** Both presets clear the video field. An omitted video is unverified and contributes zero blockers.
5. **When do presets run?** Each button fills the editable form and clears the previous result. The existing Run ShipCheck button submits it. Preset controls are disabled while a request is in flight.
6. **Which requests overlap?** The live page, GitHub checks, and video start independently. The GitHub metadata and README calls stay sequential within a run per GitHub's secondary rate-limit guidance.
7. **How are results ordered and scored?** The six rows keep their current order. Any blocker produces NOT READY. With zero blockers, passing live and repository checks produce READY. An unverified live or repository check produces INCOMPLETE.
8. **How does validation get its evidence?** A Node script runs the same checker against both presets and prints dated results and elapsed times. The validation document contains a blank run table and a browser walkthrough.
9. **What stays outside this demo?** Additional checks, dependencies, persistence, deployment, and commits are out of scope. The existing SSRF guard covers every outbound check.
