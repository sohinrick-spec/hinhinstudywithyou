# 軒軒陪你溫 Bio

HKDSE Biology revision platform built with React, Vite, Tailwind and Google Apps Script. The release identifier and update banner come from [version.json](version.json).

## Development

Use Node 24. Run `npm ci --ignore-scripts`, then `npm run dev`. A development build uses the configured live services. Use mock endpoints or a separate test deployment for practice submissions. See [BUILDING.md](BUILDING.md) for checks and deployment.

Vite loads `src/main.jsx`. The virtual module in `vite.config.js` assembles shared scripts and lazy screens. Register new shared files there and in `scripts/check.mjs`.

| Area | Source |
| --- | --- |
| Session and account recovery | src/api.js, src/hooks.js, backend/AppSessions.gs |
| Daily plan, spaced review, scope selection and scoring | src/learning.js, src/app.js |
| Student practice and review | src/screens-home.js, src/screens-practice.js, src/screens-result.js, src/screens-review-shop.js |
| Offline queues | src/submissions.js, src/hooks.js |
| Teacher and assignment screens | src/screens-teacher.js, src/assignment-screens.js |
| Server writes and pet rewards | backend/MainBackend_Unified.gs, backend/PetRoom.gs |

## Learning rules in v74

- The daily plan aims for five due reviews, three questions from weak chapters and two mixed questions. Other eligible questions fill gaps. A chapter is weak if at least 30% of its recent attempts were incorrect. History uses the latest 150 answered questions on this device. The daily pool spans all chapters.
- The first correct review starts a wait of one day. Each further success schedules a wait of three, seven and fourteen days respectively. The fifth eligible success removes the item. Early correct answers earn no review credit. Incorrect answers reset the sequence. The server uses receipt time, including for offline uploads.
- Study mode pauses on mistakes. Teacher assignments and timed challenges keep automatic progression. Malformed questions are excluded from grades. A voluntary skip still counts towards the total.
- Completing a daily plan without skips and syncing an accepted result grants one pet food per Hong Kong day. Seven consecutive days unlock a trophy. Correct scheduled follow-ups grant two bond points each, capped at ten daily and 100 per pet. Completing at least three questions from a chapter in a round with all of that chapter’s answers correct unlocks its plant.
- History, daily completion display, chapter plants and mode preference are local. Wrong-book notes and tags sync through the student’s own record. The first note write labels the empty ninth column of WrongBook as StudyNoteJSON. Existing unrelated data blocks that write. Notes use a maximum of 4,000 characters. Account sessions expire after 30 days or earlier upon logout or revocation.
- Pending assignments are stored per student and retried on reconnect and every 15 seconds while the app is open. The backend accepts one submission per student and assignment under its script lock.

## Integrated learning apps

The GitHub Pages site now keeps the related tools in one repository:

- apps/flipped-classroom/ — flipped classroom
- apps/lesson-reflection/ — lesson reflection
- apps/simulation/ — the simulator and its assets

The main study app embeds these paths locally. Flipped Class and Lesson Reflection read the main app's bio_revise_username key because all pages share the same sohinrick-spec.github.io origin. The main app, flipped classroom, reflection form, simulator library, and individual simulations share a persisted light/dark preference using the common theme styles and browser setting. Lesson Reflection is a reusable end-of-lesson check-in that records the student's login name, lesson details, reflection, confidence rating, questions, and next steps in the private Google Sheet owned by the Apps Script account. The deployed endpoint accepts Google-account access and only appends replies; it does not expose a public read route.
