# Build and release

Use Node 24 and run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run check
node --test backend/arena/server.test.mjs
npm run build
```

The arena test starts a temporary local server. Vite generates the site in `dist/`. Use `npm run preview` to inspect it. The preview uses the configured Apps Script endpoints unless intercepted.

## Deploying v74

Update the version and release note in `version.json` before building. Keep the web app and main Apps Script deployment on matching revisions. Roll out the backend first when staging manually. Verify that column I on WrongBook is empty or reserved for StudyNoteJSON. No question-bank migration is required.

The Pages and backend workflows run separately on main. The backend workflow can skip deployment when secrets are missing. Check its deployment step and the configured deployment ID before relying on note sync or pet rewards. The deployment script includes AppSessions.gs, MainBackend_Unified.gs, PetRoom.gs and Flashcards.gs. A feature branch does not publish these services.

Smoke-test with a test student on a staging sheet. Verify that a valid session reloads without a fresh Google credential and that logout revokes it. Submit a task offline, reopen, reconnect and confirm one submission. Save a wrong-answer note on one device and read it on another. Check the daily food grant on a second run that day.
