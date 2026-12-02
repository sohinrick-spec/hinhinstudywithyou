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
  const syntax = spawnSync(process.execPath, ["--check"], { input: backend, encoding: "utf8" });
  if (syntax.status !== 0) fail(`Backend syntax check failed: ${syntax.stderr || syntax.stdout}`);

  const post = backend.slice(backend.indexOf("function doPost(e)"), backend.indexOf("\nfunction ", backend.indexOf("function doPost(e)") + 10));
  const recurring = backend.slice(backend.indexOf("function processRecurringAssignments()"), backend.indexOf("\nfunction computeNewDueDate", backend.indexOf("function processRecurringAssignments()") + 10));
  if (!post.includes("lock.tryLock(10000)") || !post.includes("if (lockAcquired) lock.releaseLock()")) fail("doPost must guard lock acquisition and release");
  if (!(post.indexOf("action === 'verify_admin'") < post.indexOf("lock.tryLock(10000)"))) fail("verify_admin should run before taking the write lock");
  if (!(post.indexOf("if (action !== 'get_assignment_report')") < post.indexOf("lock.tryLock(10000)"))) fail("read-only assignment reports should run before taking the write lock");
  if (!recurring.includes("if (!lock.tryLock(30000))")) fail("Recurring assignment job must stop when the lock is unavailable");
  if (!recurring.includes(".setValues(newRows)") || recurring.includes(".appendRow(")) fail("Recurring assignments should write rows in one batch");
  if (recurring.includes("Utilities.sleep(")) fail("Recurring assignments should not sleep between sheet writes");
}

if (!process.exitCode) console.log(`Checks passed (${sourceScripts.length} frontend scripts and main backend)`);
