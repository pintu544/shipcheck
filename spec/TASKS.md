# ShipCheck judging demo tasks

## Slice 1 · Run the judge demo from the form

- [x] T1. Run the live, GitHub, and video tasks concurrently. Done when the API returns six rows in the existing order and mocked verdict, login wall, and private-IP tests pass. Unblocks T2.
- [x] T2. Add the shared preset definitions and form buttons. Done when keyboard and pointer users can load either example, only Run ShipCheck submits it, and the browser shows NOT READY then READY within 60 seconds. Verify with `npm test`, `npm run build`, a desktop and mobile browser check, and a fresh adversarial review. Unblocks T3.

## Slice 2 · Reproduce the demo from the terminal

- [x] T3. Add `scripts/validate.mjs`, `docs/validation.md`, and the README walkthrough. Done when the command measures both live runs, prints real evidence, and signals deviations through its exit code.
- [x] T4. Run the validation command, `npm test`, `npm run build`, and a final browser walkthrough. Review the documentation and validation behavior through a fresh adversarial review. Leave all changes uncommitted.

Verification results and the sandbox DNS limitation are recorded in [the validation guide](../docs/validation.md).
