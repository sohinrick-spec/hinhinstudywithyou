# Build and release

Use Node 24 and run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run check
node --test backend/arena/server.test.mjs
npm run build
```

The arena test starts a temporary local server. Vite generates the site in `dist/`. Use `npm run preview` to inspect it. The preview uses the configured Apps Script endpoints unless intercepted.

## Deploying v80

Update the version and release note in `version.json` before building. Keep the web app and main Apps Script deployment on matching revisions. Roll out the backend first when staging manually. Verify that column I on WrongBook is empty or reserved for StudyNoteJSON. No question-bank migration is required.

GitHub Pages deploys on main. Production Apps Script uses a local Git pre-push hook on the maintainer’s machine. The GitHub backend workflow is manual only. Keep clasp credentials in the local account. For a fresh checkout, sign in with clasp 3.4.1, check for existing hooks and configure the checkout once.

```sh
git config --local hinhin.scriptId "$GAS_SCRIPT_ID"
git config --local hinhin.clasp "$(command -v clasp)"
test ! -e .git/hooks/pre-push && install -m 755 scripts/pre-push .git/hooks/pre-push
```

Push with `git push origin main`. For changes under `backend/*.gs`, the hook checks a clean fast-forward, runs checks and builds the site. It clones the main script, checks for unexpected changes against the remote Git base and verifies the deployment after publishing. It leaves the separate reflection deployment alone. If Git rejects the push after deployment, reconcile the two revisions before another release. A browser edit or push from another checkout does not run this hook.

The first synced checkpoint creates StudyProgress. Each account owns one versioned snapshot. A new SubmissionId column is added after the existing Data columns on first score submission. Keep both private. The installed app can reuse the last successful question bank and cached media when offline.

Smoke-test with a test student on a staging sheet. Verify that a valid session reloads without a fresh Google credential and that logout revokes it. Submit a task offline, reopen, reconnect and confirm one submission. Save a wrong-answer note on one device and read it on another. Check the daily food grant on a second run that day.

## Reviewing v83 concept tags

Save the live question array as JSON outside the repository. Run the following from the project root to apply the same corrections, deduplication and concept rules as the app.

```sh
node scripts/classify-bank.mjs /path/to/live-bank.json /path/to/all.csv /path/to/pending.csv
```

Keep both CSV files outside the public site. The first contains all questions with pending rows first. The second lists only questions with weak or tied matches. These questions remain available in chapter practice and do not count towards concept mastery. Add each reviewed question ID once under its primary concept key in `reviewedByConcept` in `src/concepts.js`. These assignments take precedence over keyword matching. They can cross chapters without editing the source category or progress ID. Keep existing concept keys stable to preserve stamps.

## v85 school raid

The daily PvE encounter uses the authenticated main Apps Script deployment. Include `WorldBoss.gs` before publishing the frontend. The local release script includes it automatically. PvP continues to use the existing arena service. Run `npm run check`, `npm run build` and `node --test backend/arena/server.test.mjs` before release.

The first draw creates the private `WorldBossV1` sheet. Keep it private and preserve its row order. Each participant has one row containing their outstanding question, server deadline and totals. During the next day's first write, the script completes outstanding awards and reuses the sheet. The new raid is visible from 05:00 Hong Kong time without a scheduled trigger. Award receipts live alongside the account's pet state in Users. No changes to the question source or WrongBook are required.

Test on a staging sheet with school accounts. Verify that independent players see shared damage and separate deadlines, and refresh during a question to verify the existing challenge resumes. The client refreshes the leaderboard on each action, on focus and every 15 seconds while visible.

## v90–v92 progression

Publish the main Apps Script changes with the site. The first write after the 05:00 Hong Kong reset saves the previous board to WorldBossArchiveV1 before clearing it. Keep this sheet private with the rest of the school spreadsheet. It contains day numbers and chunks of account keys with damage totals. The journal only returns school totals and the signed-in learner's own damage. It displays the latest 30 completed encounters and computes personal bests and guide stamps over the archive. Old boards discarded before this release cannot be recovered.

WorldBossV1 keeps the current day's mistakes and a short replay window for concept progress. Each accepted wrong answer or timeout also uses the existing WrongBook sheet. Correct raid answers leave spaced review rewards untouched. Guide stamps require at least one point of damage on a winning day. The existing 10-damage threshold still applies to the 200-coin payout.

The versioned StudyProgress snapshot stores per-day MC totals, mastered concept keys, the highest recorded daily plan streak, collectible progress and selected looks and titles. The initial MC count uses the available 90-day scored records. Data merges preserve previous maxima and deduplicate raid events by day and turn. Appearance choices use separate timestamped slots for each pet. Boss ranks show the selected cosmetic badge from the next draw. Badge codes never affect damage or payouts.

## Mistbud Village · v138

The default build shows the village above Campaign mode. Every signed-in platform account can enter and use the study sets, including new accounts without XP or a wallet. The backend verifies the session for access, progress, study and live status. It only reads the wallet for live status and only returns a uniquely bound wallet. Deploy the updated Apps Script alongside the site to remove the previous level requirement. The standalone portal page only renders from its platform frame.

To suspend village access in the public build, set the main script property `MISTBUD_STUDENT_PAUSED` to `true`. Remove it to resume access for all signed-in accounts. Keep the existing progression sheets private. Suspension leaves ordinary practice and stored progress intact. Confirm a suspended session loses access on its next online check, then verify the account history after restoring service.

The separate `npm run build -- --mode mistbud-preview` output uses the private teacher list. Never publish `dist-mistbud-preview`. The committed `apps/mistbud/mistbud.html` and `src/mistbud.js` are generated by `node build.mjs --platform` in the sibling Mistbud authoring workspace. A clean site build needs only the committed files.
