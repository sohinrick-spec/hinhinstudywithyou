# Build and checks

The live homepage still serves the source files while this branch is under review. The production build copies the site into `dist/`, compiles each React/Babel source file in the same order, and minifies the output. This avoids downloading and running Babel in each visitor's browser.

Run `npm install`, `npm run check`, and `npm run build` locally. GitHub Actions runs the same checks for pull requests and uploads a `production-site` preview artifact. Publishing `dist/` requires switching GitHub Pages to a build-based deployment after the artifact is reviewed.

The Tailwind CDN remains in the output for this first build step because several screens construct utility class names dynamically. Replacing it with generated CSS needs a separate audit and safelist so dynamic colors and states do not disappear.


## Publish to GitHub Pages

In the repository, open **Settings → Pages → Build and deployment** and choose **GitHub Actions** as the source. Then open **Actions → Deploy production site → Run workflow**. The workflow builds the production site and publishes `dist/`. Subsequent releases can be published by running the workflow again.

## Optional 30-day sign-in

The GitHub Pages build continues to use standard Google sign-in. For opt-in
30-day sessions, serve the same production build with the Cloudflare Worker in
`deployment/session-worker.mjs` and `wrangler.toml`.

1. Add `backend/AppSessions.gs` and update the main handler in the existing Apps
   Script project. Deploy a version at the configured `APP_SCRIPT_URL`.
2. Add the HTTPS Worker hostname to the Google OAuth client's authorized
   JavaScript origins. Keep the current Pages origin while both sites are used.
3. Run the production build and deploy the Worker with Wrangler. The Worker
   serves the static assets and sets the same-origin HttpOnly cookie.

The opt-in is off by default. Sessions have a fixed 30-day expiry and a maximum
of four remembered browsers per account. Sign-out clears the cookie and
revokes that session when the app is online.
