import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { parseSync, transformFileSync, traverse } from "@babel/core";

const fail = message => { console.error("FAIL:", message); process.exitCode = 1; };

const index = fs.readFileSync("index.html", "utf8");
if (!index.includes('src="/src/main.jsx"')) {
  fail("index.html should load the Vite entry module /src/main.jsx");
}
if (index.includes("@babel/standalone") || index.includes("cdn.tailwindcss.com")) {
  fail("index.html should not load runtime Babel or Tailwind CDN");
}

const frontendModules = [
  "src/config.js",
  "src/avatar-display.js",
  "src/utils.js",
  "src/api.js",
  "src/toast.js",
  "src/concepts.js", "src/room-catalog.js", "src/room-shop.js", "src/exploration.js", "src/learning.js", "src/answer-rules.js", "src/answer-log.js", "src/submissions.js", "src/hooks.js",
  "src/components.js",
  "src/campaign-rules.js", "src/campaign.js",
  "src/screens-home.js",
  "src/screen-arena.js",
  "src/world-boss.jsx",
  "src/boss-art.jsx",
  "src/screen-flashcards.js",
  "src/screens-practice.js",
  "src/screens-teacher.js",
  "src/screens-review-shop.js",
  "src/screens-result.js",
  "src/assignment-screens.js",
  "src/mistbud-sync.js", "src/mistbud.js",
  "src/app.js",
  "apps/flipped-classroom/main.jsx"
];

for (const src of frontendModules) {
  if (!fs.existsSync(src)) {
    fail(`Missing frontend script: ${src}`);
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

// Verify every core symbol referenced by React.lazy chunks is exported in vite.config.js
try {
  const viteCfg = fs.readFileSync("vite.config.js", "utf8");
  const exportBlock = viteCfg.match(/const SHARED_CORE_EXPORTS = \[([\s\S]*?)\];/);
  const exported = new Set(
    exportBlock ? [...exportBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]) : []
  );
  const reactImported = new Set([
    "React", "useState", "useEffect", "useMemo", "useRef", "useCallback", "useContext",
    "createContext", "memo", "motion", "AnimatePresence"
  ]);
  const coreFiles = [
    "src/config.js",
  "src/avatar-display.js", "src/utils.js", "src/api.js", "src/toast.js", "src/concepts.js", "src/room-catalog.js", "src/room-shop.js", "src/exploration.js", "src/learning.js", "src/answer-rules.js", "src/answer-log.js", "src/submissions.js", "src/hooks.js",
    "src/campaign-rules.js", "src/campaign.js",
    "src/components.js", "src/screens-home.js", "src/screens-practice.js",
    "src/screens-result.js", "src/mistbud-sync.js", "src/mistbud.js", "src/app.js"
  ];
  const coreAst = parseSync(coreFiles.map(f => fs.readFileSync(f, "utf8")).join("\n"), {
    babelrc: false, configFile: false, presets: ["@babel/preset-react"], sourceType: "module"
  });
  // The JSX test harness combines modules, so it can mask missing imports.
  // Check the actual app scope against the symbols exported by the art module.
  const artAst = parseSync(fs.readFileSync("src/boss-art.jsx", "utf8"), {
    babelrc: false, configFile: false, presets: ["@babel/preset-react"], sourceType: "module"
  });
  const artNames = new Set();
  traverse(artAst, {
    ExportNamedDeclaration(p) {
      for (const name of Object.keys(p.getBindingIdentifiers())) artNames.add(name);
    }
  });
  traverse(coreAst, {
    Program(p) {
      for (const name of Object.keys(p.scope.globals)) {
        if (artNames.has(name)) fail("Missing boss-art import in app core: " + name);
      }
    }
  });
  const coreDefs = new Set();
  for (const node of coreAst.program.body) {
    if (node.type === "FunctionDeclaration" && node.id) coreDefs.add(node.id.name);
    if (node.type === "VariableDeclaration") {
      for (const d of node.declarations) {
        if (d.id.type === "Identifier") coreDefs.add(d.id.name);
        if (d.id.type === "ObjectPattern") {
          for (const p of d.id.properties) if (p.value?.type === "Identifier") coreDefs.add(p.value.name);
        }
      }
    }
  }
  for (const lazyFile of ["src/screen-arena.js", "src/screen-flashcards.js", "src/screens-teacher.js", "src/assignment-screens.js", "src/screens-review-shop.js"]) {
    const ast = parseSync(fs.readFileSync(lazyFile, "utf8"), {
      babelrc: false, configFile: false, presets: ["@babel/preset-react"], sourceType: "module"
    });
    const missing = new Set();
    traverse(ast, {
      ReferencedIdentifier(p) {
        const name = p.node.name;
        if (!p.scope.hasBinding(name) && coreDefs.has(name) && !reactImported.has(name) && !exported.has(name)) {
          missing.add(name);
        }
      }
    });
    if (missing.size > 0) {
      fail(`Lazy chunk ${lazyFile} references unexported core symbols: ${[...missing].join(", ")}`);
    }
  }
} catch (error) {
  fail(`Lazy chunk symbol audit failed: ${error.message}`);
}

const backendPath = "backend/MainBackend_Unified.gs";
if (!fs.existsSync(backendPath)) {
  fail(`Missing backend source: ${backendPath}`);
} else {
  const backend = fs.readFileSync(backendPath, "utf8");
  const appSessions = fs.readFileSync("backend/AppSessions.gs", "utf8");
  const petRoom = fs.readFileSync("backend/PetRoom.gs", "utf8");
  const flashcardsGs = fs.readFileSync("backend/Flashcards.gs", "utf8");
  const syntax = spawnSync(process.execPath, ["--check"], {
    input: [fs.readFileSync("src/room-catalog.js","utf8"), fs.readFileSync("src/campaign-rules.js","utf8"), backend, appSessions, fs.readFileSync("backend/AnswerLog.gs","utf8"), petRoom, flashcardsGs, fs.readFileSync("backend/WorldBoss.gs","utf8")].join("\n"),
    encoding: "utf8"
  });
  if (syntax.status !== 0) fail(`Backend syntax check failed: ${syntax.stderr || syntax.stdout}`);

  if (fs.existsSync("apps/lesson-reflection/Code.gs")) {
    const reflectionCode = fs.readFileSync("apps/lesson-reflection/Code.gs", "utf8");
    const reflectionSyntax = spawnSync(process.execPath, ["--check"], {
      input: reflectionCode,
      encoding: "utf8"
    });
    if (reflectionSyntax.status !== 0) {
      fail(`Lesson reflection syntax check failed: ${reflectionSyntax.stderr || reflectionSyntax.stdout}`);
    }
  }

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
  if (!(post.indexOf("if (action !== 'get_assignment_report'") < post.indexOf("lock.tryLock(10000)"))) fail("read-only assignment reports should run before taking the write lock");
  if (!post.includes("action !== 'get_lesson_reflections'")) fail("get_lesson_reflections should stay outside the write lock");
  if (!backend.includes("function handleGetLessonReflections_(doc, verifiedUser, payload)") || !backend.includes("verifiedUser.isTeacher")) fail("get_lesson_reflections must require verified teacher or admin authorization");
  if (!post.includes('return handlePetRoom_(userSheet, payload,') || post.indexOf('lock.tryLock(10000)') > post.indexOf("action === 'pet_room'")) fail("Pet room writes must use the shared quiz wallet lock");
  if (!petRoom.includes('!user.sub') || !petRoom.includes('state.subject === user.sub')) fail("Pet room must use verified Google account ownership");
  if (!recurring.includes("if (!lock.tryLock(30000))")) fail("Recurring assignment job must stop when the lock is unavailable");
  if (!recurring.includes(".setValues(newRows)") || recurring.includes(".appendRow(")) fail("Recurring assignments should write rows in one batch");
  if (recurring.includes("Utilities.sleep(")) fail("Recurring assignments should not sleep between sheet writes");
}

if (!process.exitCode) console.log(`Checks passed (${frontendModules.length} frontend modules and main backend)`);
