import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { transformFileSync } from "@babel/core";

const fail = message => { console.error("FAIL:", message); process.exitCode = 1; };
const index = fs.readFileSync("index.html", "utf8");
const sourceScripts = [...index.matchAll(/<script\b([^>]*\btype=["']text\/babel["'][^>]*)><\/script>/g)];
if (!sourceScripts.length) fail("index.html should list Babel source scripts for the production compiler");

for (const match of sourceScripts) {
  const src = match[1].match(/\bsrc=["']([^"']+)["']/)?.[1]?.split("?")[0];
  if (!src || !fs.existsSync(src)) {
    fail(`Missing frontend script: ${src || "(no src attribute)"}`);
    continue;
  }
  try {
    transformFileSync(src, {
      babelrc: false,
      configFile: false,
      presets: ["@babel/preset-env", "@babel/preset-react"]
    });
  } catch (error) {
    fail(`Frontend syntax error in ${src}: ${error.message}`);
  }
}

const backendPath = "backend/MainBackend_Unified.gs";
if (!fs.existsSync(backendPath)) {
  fail(`Missing backend source: ${backendPath}`);
} else {
  const backend = fs.readFileSync(backendPath, "utf8");
  const petRoom = fs.readFileSync("backend/PetRoom.gs", "utf8");
  const syntax = spawnSync(process.execPath, ["--check"], { input: backend + "\n" + petRoom + "\n" + fs.readFileSync("backend/AppSessions.gs", "utf8"), encoding: "utf8" });
  if (syntax.status !== 0) fail(`Backend syntax check failed: ${syntax.stderr || syntax.stdout}`);

  const post = backend.slice(backend.indexOf("function doPost(e)"), backend.indexOf("\nfunction ", backend.indexOf("function doPost(e)") + 10));
  const recurring = backend.slice(backend.indexOf("function processRecurringAssignments()"), backend.indexOf("\nfunction computeNewDueDate", backend.indexOf("function processRecurringAssignments()") + 10));
  const get = backend.slice(backend.indexOf("function doGet(e)"), backend.indexOf("\nfunction getHomeData_", backend.indexOf("function doGet(e)")));
  const authApi = fs.readFileSync("src/api.js", "utf8");
  const authHooks = fs.readFileSync("src/hooks.js", "utf8");
  const postStart = backend.indexOf("function doPost(e)");
  if (!(backend.indexOf("verifyGoogleCredential_(payload.googleCredential)", postStart) < backend.indexOf("SpreadsheetApp.openById(SHEET_ID)", postStart))) fail("doPost must verify Google credentials before opening Sheets");
  if (!backend.includes("claims.aud !== GOOGLE_SIGNIN_CLIENT_ID_") || !backend.includes("claims.email_verified") || !backend.includes("chso@tcss.edu.hk") || !backend.includes("sykoo@tcss.edu.hk")) fail("Backend must validate audience, verified school email and both teacher accounts");
  if (!get.includes("authRequired: true") || get.includes("SpreadsheetApp.openById")) fail("Unauthenticated doGet must not read student data");
  if (!backend.includes("wrongBookAll: canViewClassData ? wrongBookAll : {}")) fail("Student responses must not include class-wide wrong-book data");
  if (!authApi.includes("googleCredential") || !authApi.includes("action: \"get_home_data\"") || !authHooks.includes("api.setGoogleCredential(response.credential)")) fail("Frontend must send Google credentials to authenticated routes");

  if (!post.includes("lock.tryLock(10000)") || !post.includes("if (lockAcquired)") || !post.includes("finally {\n        lock.releaseLock();")) fail("doPost must guard lock acquisition and release");
  if (!(post.indexOf("action === 'verify_admin'") < post.indexOf("lock.tryLock(10000)"))) fail("verify_admin should run before taking the write lock");
  if (!(post.indexOf("if (action !== 'get_assignment_report')") < post.indexOf("lock.tryLock(10000)"))) fail("read-only assignment reports should run before taking the write lock");
  if (!post.includes('return handlePetRoom_(userSheet, payload,') || post.indexOf('lock.tryLock(10000)') > post.indexOf("action === 'pet_room'")) fail("Pet room writes must use the shared quiz wallet lock");
  if (!petRoom.includes('!user.sub') || !petRoom.includes('state.subject === user.sub')) fail("Pet room must use verified Google account ownership");
  if (!recurring.includes("if (!lock.tryLock(30000))")) fail("Recurring assignment job must stop when the lock is unavailable");
  if (!recurring.includes(".setValues(newRows)") || recurring.includes(".appendRow(")) fail("Recurring assignments should write rows in one batch");
  if (recurring.includes("Utilities.sleep(")) fail("Recurring assignments should not sleep between sheet writes");
}

if (!process.exitCode) console.log(`Checks passed (${sourceScripts.length} frontend scripts and main backend)`);
