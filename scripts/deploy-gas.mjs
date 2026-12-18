import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const MAIN_DEPLOYMENT_ID =
  process.env.GAS_DEPLOYMENT_ID ||
  "AKfycbxYIREG3e8h7tt0t-bWEPUg17yOAnPhWI99eViAW2pZyOzKYa3FbLlsOVbuDFgRpXpcRQ";
const REFLECTION_DEPLOYMENT_ID =
  process.env.GAS_REFLECTION_DEPLOYMENT_ID ||
  "AKfycbzW6wxJZn2yL6vBCR-hbni8wJoqKkRgFphAsYcCKyGeWSdxbTqjG9zF8OfVHij0wLlQrw";

const MAIN_FILES = [
  { target: "Code.js", source: "backend/MainBackend_Unified.gs" },
  { target: "AppSessions.js", source: "backend/AppSessions.gs" },
  { target: "RoomCatalog.js", source: "src/room-catalog.js" },
  { target: "AnswerRules.js", source: "src/answer-rules.js" },
  { target: "AnswerLog.js", source: "backend/AnswerLog.gs" },
  { target: "PetRoom.js", source: "backend/PetRoom.gs" },
  { target: "WorldBoss.js", source: "backend/WorldBoss.gs" },
  { target: "Campaign.js", source: "src/campaign-rules.js" },
  { target: "Flashcards.js", source: "backend/Flashcards.gs" }
];

const CLASP_PKG = "@google/clasp@3.4.1";

function parseArgs(argv) {
  const args = {
    scriptId: process.env.GAS_SCRIPT_ID || "",
    reflectionScriptId: process.env.GAS_REFLECTION_SCRIPT_ID || "",
    description: "",
    mainOnly: argv.includes("--main-only"),
    dryRun: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--script-id" && argv[i + 1]) {
      args.scriptId = argv[++i].trim();
    } else if (arg === "--reflection-script-id" && argv[i + 1]) {
      args.reflectionScriptId = argv[++i].trim();
    } else if (arg === "--description" && argv[i + 1]) {
      args.description = argv[++i].trim();
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    }
  }
  return args;
}

function runCommand(cmd, args, options = {}) {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    ...options
  });
  return res;
}

function runClasp(claspArgs, cwd) {
  if (process.env.LOCAL_CLASP) return runCommand(process.env.LOCAL_CLASP, claspArgs, {cwd});
  return runCommand("npx", ["--yes", `--package=${CLASP_PKG}`, "clasp", ...claspArgs], {
    cwd
  });
}

function assertClaspOk(res, label) {
  if (res.status !== 0) {
    const details = [res.stdout, res.stderr].filter(Boolean).join("\n").trim();
    throw new Error(`${label} failed (exit ${res.status}):\n${details}`);
  }
  return res.stdout || "";
}

function extractTopLevelDecls(code) {
  const decls = new Set();
  const re = /(?:^|\n)(?:async\s+)?function\s+([A-Za-z0-9_$]+)|(?:^|\n)(?:const|let|var)\s+([A-Za-z0-9_$]+)/g;
  let match;
  while ((match = re.exec(code)) !== null) {
    const name = match[1] || match[2];
    if (name) decls.add(name);
  }
  return decls;
}

function checkCombinedSyntax(files, label) {
  const combined = files.map(filePath => fs.readFileSync(filePath, "utf8")).join("\n");
  const syntax = spawnSync(process.execPath, ["--check"], {
    input: combined,
    encoding: "utf8"
  });
  if (syntax.status !== 0) {
    throw new Error(`${label} node --check failed:\n${syntax.stderr || syntax.stdout}`);
  }
}

function parseScriptList(rawOutput) {
  const text = (rawOutput || "").trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.scripts) ? parsed.scripts : [];
    const ids = items
      .map(item => (typeof item === "string" ? item : item?.scriptId || item?.id || ""))
      .filter(Boolean);
    if (ids.length > 0) return [...new Set(ids)];
  } catch {
    // Fallback to regex parsing below
  }
  const ids = new Set();
  const urlMatches = text.matchAll(/script\.google\.com\/(?:home\/projects|d)\/([A-Za-z0-9_-]{20,})/g);
  for (const m of urlMatches) ids.add(m[1]);
  const lineMatches = text.matchAll(/\b([A-Za-z0-9_-]{30,})\b/g);
  for (const m of lineMatches) {
    if (!m[1].includes("http")) ids.add(m[1]);
  }
  return [...ids];
}

function discoverScriptIds(neededDeployments) {
  const tmpCwd = fs.mkdtempSync(path.join(os.tmpdir(), "gas-discover-"));
  const found = {};
  try {
    console.log("Listing accessible Apps Script projects via clasp...");
    const listRes = runClasp(["list-scripts", "--json"], tmpCwd);
    const rawList = listRes.status === 0
      ? listRes.stdout
      : assertClaspOk(runClasp(["list-scripts"], tmpCwd), "clasp list-scripts");
    const candidateIds = parseScriptList(rawList);
    console.log(`Found ${candidateIds.length} accessible script project(s).`);

    for (const candidateId of candidateIds) {
      const depRes = runClasp(["list-deployments", candidateId], tmpCwd);
      const output = `${depRes.stdout || ""}\n${depRes.stderr || ""}`;
      if (depRes.status !== 0) continue;
      for (const [key, deploymentId] of Object.entries(neededDeployments)) {
        if (deploymentId && !found[key] && output.includes(deploymentId)) {
          found[key] = candidateId;
          console.log(`Matched ${key} deployment (${deploymentId}) -> Script ID: ${candidateId}`);
        }
      }
      if (Object.keys(neededDeployments).every(k => !neededDeployments[k] || found[k])) {
        break;
      }
    }
    return found;
  } finally {
    fs.rmSync(tmpCwd, { recursive: true, force: true });
  }
}

function defaultDescription() {
  if (process.env.GITHUB_SHA) return `GitHub ${process.env.GITHUB_SHA}`;
  const gitRes = runCommand("git", ["rev-parse", "--short", "HEAD"], { cwd: process.cwd() });
  const sha = gitRes.status === 0 ? gitRes.stdout.trim() : "";
  return sha ? `Deploy ${sha}` : `Deploy ${new Date().toISOString()}`;
}

function deployMainProject({ repoRoot, scriptId, deploymentId, description, dryRun }) {
  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), "gas-main-"));
  try {
    const deployments = assertClaspOk(runClasp(["list-deployments", scriptId], stagingDir), "list-deployments");
    if (!deployments.includes(deploymentId)) throw new Error("Main deployment does not belong to this project");
    console.log(`\nCloning main Apps Script project ${scriptId}...`);
    assertClaspOk(runClasp(["clone-script", scriptId], stagingDir), "clasp clone-script (main)");

    const manifestPath = path.join(stagingDir, "appsscript.json");
    if (!fs.existsSync(manifestPath) || fs.statSync(manifestPath).size === 0) {
      throw new Error("Cloned main Apps Script project is missing a non-empty appsscript.json.");
    }

    const ourSymbols = new Set();
    for (const entry of MAIN_FILES) {
      const src = fs.readFileSync(path.join(repoRoot, entry.source), "utf8");
      for (const sym of extractTopLevelDecls(src)) ourSymbols.add(sym);
    }

    const targetNames = new Set(MAIN_FILES.map(f => f.target));
    const existingFiles = fs
      .readdirSync(stagingDir)
      .filter(name => /\.(js|gs)$/i.test(name));

    for (const fileName of existingFiles) {
      if (targetNames.has(fileName)) continue;
      const fullPath = path.join(stagingDir, fileName);
      const existingContent = fs.readFileSync(fullPath, "utf8");
      const existingDecls = extractTopLevelDecls(existingContent);
      const overlaps = [...existingDecls].filter(sym => ourSymbols.has(sym));
      if (overlaps.length > 0) {
        throw new Error("Unexpected overlapping remote file: " + fileName);
      } else {
        console.log(`Preserving unrelated helper file: ${fileName}`);
      }
    }

    for (const entry of MAIN_FILES) {
      const target = path.join(stagingDir, entry.target);
      const source = path.join(repoRoot, entry.source);
      if (process.env.GAS_BASE_COMMIT) {
        const previous = runCommand("git", ["show", process.env.GAS_BASE_COMMIT + ":" + entry.source]);
        const normalize = s => s.replace(/\r\n/g, "\n").trim();
        const remote = fs.existsSync(target) ? normalize(fs.readFileSync(target, "utf8")) : null;
        const tree = runCommand("git", ["ls-tree", process.env.GAS_BASE_COMMIT, "--", entry.source]);
        const firstInstall = tree.status === 0 && !tree.stdout.trim() && remote === null;
        const unmodified = previous.status === 0 && remote === normalize(previous.stdout);
        if (!firstInstall && !unmodified && remote !== normalize(fs.readFileSync(source, "utf8"))) {
          throw new Error("Remote edits detected in " + entry.target + ". Reconcile before release.");
        }
      }
      fs.copyFileSync(source, target);
    }

    const finalScriptFiles = fs
      .readdirSync(stagingDir)
      .filter(name => /\.(js|gs)$/i.test(name))
      .sort()
      .map(name => path.join(stagingDir, name));

    checkCombinedSyntax(finalScriptFiles, "Main GAS staging");
    console.log(`Staging syntax check passed (${finalScriptFiles.length} script file(s)).`);

    if (dryRun) {
      console.log("Dry run enabled; skipping clasp push and update-deployment for main GAS.");
      return;
    }

    assertClaspOk(runClasp(["push", "--force"], stagingDir), "clasp push (main)");
    assertClaspOk(
      runClasp(["update-deployment", deploymentId, "--description", description], stagingDir),
      "clasp update-deployment (main)"
    );
    // The deployment list may briefly show the previous description after a successful update.
    let match;
    for (let attempt=0; attempt<4 && !match; attempt++) {
      if (attempt) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,2000);
      const after = assertClaspOk(runClasp(["list-deployments", scriptId], stagingDir), "verify deployment");
      match = after.split("\n").find(line => line.includes(deploymentId) && line.includes(description));
    }
    if (!match) throw new Error("Cannot confirm deployed version");
    console.log("Confirmed main deployment", match.slice(match.indexOf("@")));
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

function deployReflectionProject({ repoRoot, scriptId, deploymentId, description, dryRun }) {
  const sourcePath = path.join(repoRoot, "apps/lesson-reflection/Code.gs");
  if (!fs.existsSync(sourcePath)) return;
  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), "gas-reflection-"));
  try {
    console.log(`\nCloning lesson-reflection Apps Script project ${scriptId}...`);
    assertClaspOk(runClasp(["clone-script", scriptId], stagingDir), "clasp clone-script (reflection)");

    const manifestPath = path.join(stagingDir, "appsscript.json");
    if (!fs.existsSync(manifestPath) || fs.statSync(manifestPath).size === 0) {
      throw new Error("Cloned reflection Apps Script project is missing a non-empty appsscript.json.");
    }

    const reflectionSrc = fs.readFileSync(sourcePath, "utf8");
    const ourSymbols = extractTopLevelDecls(reflectionSrc);
    for (const fileName of fs.readdirSync(stagingDir).filter(name => /\.(js|gs)$/i.test(name))) {
      if (fileName === "Code.js") continue;
      const fullPath = path.join(stagingDir, fileName);
      const decls = extractTopLevelDecls(fs.readFileSync(fullPath, "utf8"));
      if ([...decls].some(sym => ourSymbols.has(sym))) {
        console.log(`Removing overlapping reflection file: ${fileName}`);
        fs.unlinkSync(fullPath);
      }
    }

    fs.copyFileSync(sourcePath, path.join(stagingDir, "Code.js"));
    const finalScriptFiles = fs
      .readdirSync(stagingDir)
      .filter(name => /\.(js|gs)$/i.test(name))
      .sort()
      .map(name => path.join(stagingDir, name));

    checkCombinedSyntax(finalScriptFiles, "Reflection GAS staging");
    console.log("Reflection staging syntax check passed.");

    if (dryRun) {
      console.log("Dry run enabled; skipping clasp push and update-deployment for reflection GAS.");
      return;
    }

    assertClaspOk(runClasp(["push", "--force"], stagingDir), "clasp push (reflection)");
    assertClaspOk(
      runClasp(["update-deployment", deploymentId, "--description", description], stagingDir),
      "clasp update-deployment (reflection)"
    );
    console.log(`Updated reflection Apps Script deployment ${deploymentId} (Script ID: ${scriptId}).`);
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

function main() {
  const repoRoot = process.cwd();
  const args = parseArgs(process.argv.slice(2));
  const description = args.description || defaultDescription();

  let scriptId = args.scriptId;
  let reflectionScriptId = args.reflectionScriptId;

  if (!args.mainOnly && (!scriptId || !reflectionScriptId)) {
    const discovered = discoverScriptIds({
      main: scriptId ? "" : MAIN_DEPLOYMENT_ID,
      reflection: reflectionScriptId ? "" : REFLECTION_DEPLOYMENT_ID
    });
    if (!scriptId && discovered.main) scriptId = discovered.main;
    if (!reflectionScriptId && discovered.reflection) reflectionScriptId = discovered.reflection;
  }

  if (!scriptId) {
    console.error(
      [
        "ERROR: Could not automatically match MAIN_DEPLOYMENT_ID in clasp list-scripts.",
        `(Note: container-bound scripts attached to Google Sheets often do not appear in clasp list-scripts.)`,
        "Find your Script ID from https://script.google.com/home/all or open",
        "https://docs.google.com/spreadsheets/d/1PxQwzu_rewWFqB_liB_Um5QOLaFgtiv8Z2xBcF3XILg/edit",
        "-> Extensions -> Apps Script -> Project Settings -> Script ID,",
        "then re-run: node scripts/deploy-gas.mjs --script-id <SCRIPT_ID>"
      ].join("\n")
    );
    process.exit(1);
  }

  deployMainProject({
    repoRoot,
    scriptId,
    deploymentId: MAIN_DEPLOYMENT_ID,
    description,
    dryRun: args.dryRun
  });

  if (args.mainOnly) return;
  if (reflectionScriptId) {
    deployReflectionProject({
      repoRoot,
      scriptId: reflectionScriptId,
      deploymentId: REFLECTION_DEPLOYMENT_ID,
      description,
      dryRun: args.dryRun
    });
  } else {
    console.log("\nSkipping standalone lesson-reflection GAS deployment (no matching Script ID provided/discovered).");
  }
}

main();
