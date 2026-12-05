# 問答對戰

The revision home screen opens the arena for signed-in students. Both choose an owned pet, join a six-digit room, and press Ready. Every pet starts with 20 HP. The first correct submission received by the match server wins the round and removes 1 HP from the other pet. Each player gets one attempt and 15 seconds. An unanswered round or two wrong answers cost no HP. The host can choose one or more topics with at least ten questions in total. Each match draws ten distinct questions from that scope. After ten rounds the pet with higher HP wins, and equal HP is a draw. A player can give up once they enter the lobby. After both students join, a player who sends no requests for one minute forfeits. The winning student signs in to claim up to two bond points for the pet that played, subject to the existing 100-point cap. The results screen submits the signed reward automatically and offers a retry if the save fails.

The client preloads both sprites and estimates server time before enabling Ready. For picture questions, both clients decode the question and option images before the server schedules the countdown. If either device has not loaded the images after 12 seconds, the server skips the question for both players without deducting HP. The server publishes the same start time to both devices two seconds in advance. Answer acceptance and HP changes happen in one synchronous state update. Browsers receive results through a persistent event stream and reconnect to the same room on a temporary network outage. The server measures the race by arrival time, so different connections can still affect close calls.

## Render preview

This branch includes a Render Blueprint at `render.yaml`. It deploys a single Node service from `codex/quiz-battle`, uses `/time` for its health check, and supplies the published revision app and MCQ URLs. Enter a randomly generated `PET_ARENA_SECRET` during Blueprint setup and use that same value in Apps Script. The free service is intended for verification and can sleep between sessions. Leave the frontend on its current release until the preview backend passes a two-player check.

## Deploy

1. Run `node backend/arena/server.mjs` on a Node.js host that supports long-lived HTTP connections. Use one instance since rooms live in memory. Serve it over HTTPS on an origin reachable by student devices. The reverse proxy must forward `/live` without response buffering. The server defaults to port 8787 and recognizes `HOST` and `PORT`.
2. Set `PET_ARENA_ORIGIN` on Node to the revision app's exact origin, including its scheme and any port, with no path or trailing slash. Set a strong random `PET_ARENA_SECRET` on Node and use the same value in the Apps Script project's script properties.
3. Set Apps Script's `PET_ARENA_URL` script property to the public HTTPS base URL of the Node server. Deploy the updated `PetRoom.gs` through the existing authenticated `pet_room` route. Google account verification and pet ownership run before Apps Script signs the arena ticket.
4. Publish the updated frontend scripts and stylesheet with the existing pet sprites. Test with two different school accounts on two devices. For a cross-network check, put one device on mobile data.

Set `PET_ARENA_MCQ_FEED` to the deployed revision app's `CONFIG.QUESTION_API_URL`. The server loads that feed and merges it with the app's published past-paper snapshot and image corrections. If the app is hosted under a path, set `PET_ARENA_APP_URL` to its full base URL so the arena can find those files and resolve relative images. The pool refreshes every five minutes; an existing room keeps the questions it started with. For local testing, `PET_ARENA_QUESTIONS` can point to a saved JSON export in the same format as the MCQ feed. Keep the arena backend separate from static frontend files.

## Verify locally

Run `node --test backend/arena/server.test.mjs`. The test opens two independent event streams and checks ownership, room capacity, image readiness on both clients, the shared countdown, the one-attempt rule, and a race in which only one correct answer can change HP.
