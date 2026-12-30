import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { version: appVersion } = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')
);

const CORE_MODULES = [
  'src/config.js',
  'src/utils.js',
  'src/api.js',
  'src/toast.js',
  'src/concepts.js', 'src/room-catalog.js', 'src/room-shop.js', 'src/exploration.js', 'src/learning.js', 'src/answer-rules.js', 'src/answer-log.js', 'src/submissions.js', 'src/hooks.js',
  'src/components.js',
  'src/campaign-rules.js', 'src/campaign.js',
  'src/screens-home.js',
  'src/screens-practice.js',
  'src/screens-result.js',
  'src/mistbud-sync.js', 'src/mistbud.js',
  'src/app.js'
];

const SHARED_CORE_EXPORTS = [
  'CONFIG', 'ALL_CHAPTERS', 'CLASS_DIST_BINS', 'FORM_TABS', 'ACHIEVEMENT_TIERS', 'LEVEL_TITLES', 'SHOP_ITEMS',
  'recordAnswer', 'useAnswerSession', 'flushAnswers', 'QuestionReport', 'OptionFeedback', 'ERROR_TAGS', 'SPACED_REP_DAYS', 'reviewDueAt', 'api', 'postMainApi_', 'postCheckedMainApi_', 'useToast',
  'formatText', 'formatTime', 'formatScopeShort', 'parseScopeChapters', 'shortenName', 'getCanonicalName', 'getStudentForm', 'isTeacher',
  'findUser', 'getLevelInfo', 'getHKDateString', 'getWeekStartHK', 'calculateActiveStreak', 'chapterSettings',
  'getQuestionId', 'isDseQuestion', 'resolveOptions', 'resolveCorrectIndex', 'isQuestionComplete',
  'computeDailyTrend', 'computeChapterStats', 'parseScoreTotal', 'extractRecordDateStr',
  'buildStudentFormMap', 'resolveStudentForm', 'normalizeNameForMatch',
  'getSimulationsForCategory', 'LoadingImage', 'PlayerAvatar', 'KPICard', 'DonutChart', 'RadarChart',
  'LineChart', 'BarChart', 'MasteryMatrix', 'ChapterMasteryGrid', 'CollapsibleSection',
  'DailyTrendChart', 'QuestionScopeSelector', 'StatsScreen', 'petRoomCatalog',
  'EvolvedPet', 'companionForm', 'shuffleArray', 'preloadImage', 'playQuizSound'
];

const LAZY_CHUNKS = {
  'virtual:hinhin-teacher': {
    resolved: path.resolve(__dirname, 'src/__lazy_teacher__.jsx'),
    source: 'src/screens-teacher.js',
    exports: 'export default TeacherStatsScreen;'
  },
  'virtual:hinhin-assignments': {
    resolved: path.resolve(__dirname, 'src/__lazy_assignments__.jsx'),
    source: 'src/assignment-screens.js',
    exports: 'export { AssignmentAdminScreen, AssignmentReportScreen };'
  },
  'virtual:hinhin-arena': {
    resolved: path.resolve(__dirname, 'src/__lazy_arena__.jsx'),
    source: 'src/screen-arena.js',
    exports: 'export default PetArena;'
  },
  'virtual:hinhin-flashcards': {
    resolved: path.resolve(__dirname, 'src/__lazy_flashcards__.jsx'),
    source: 'src/screen-flashcards.js',
    exports: 'export default FlashcardDeckScreen;'
  },
  'virtual:hinhin-review-shop': {
    resolved: path.resolve(__dirname, 'src/__lazy_review_shop__.jsx'),
    source: 'src/screens-review-shop.js',
    exports: 'export { WrongBookScreen, ShopScreen };'
  }
};

const STATIC_COPY_PATHS = [
  'assets',
  'src/cat-room-art',
  'src/ui-theme.css',
  'src/ui-theme.js',
  'src/avatar-display.js',
  'apps/simulation',
  // The Apps Script and setup notes in this directory are not web assets.
  'apps/lesson-reflection/index.html',
  'version.json',
  'manifest.webmanifest',
  'sw.js'
];

function hinhinAppPlugin(villagePreview, output) {
  const virtualCoreId = 'virtual:hinhin-app';
  const resolvedCoreId = path.resolve(__dirname, 'src/__hinhin_app_entry__.jsx');
  const watchedCore = new Set(CORE_MODULES.map((rel) => path.resolve(__dirname, rel)));
  const lazyByResolved = new Map(Object.values(LAZY_CHUNKS).map((c) => [c.resolved, c]));
  const lazyBySource = new Map(Object.values(LAZY_CHUNKS).map((c) => [path.resolve(__dirname, c.source), c]));

  return {
    name: 'hinhin-app-bundle',
    resolveId(id) {
      if (id === virtualCoreId) return resolvedCoreId;
      if (LAZY_CHUNKS[id]) return LAZY_CHUNKS[id].resolved;
    },
    load(id) {
      if (id === resolvedCoreId) {
        const chunks = [
          "import React from 'react';",
          "import ReactDOM from 'react-dom/client';",
          "import { createPortal } from 'react-dom';",
          "import { motion as _motion, AnimatePresence as _AnimatePresence } from 'framer-motion';",
          'window.Motion = { motion: _motion, AnimatePresence: _AnimatePresence };'
        ];
        for (const rel of CORE_MODULES) {
          const abs = path.resolve(__dirname, rel);
          this.addWatchFile(abs);
          chunks.push(`\n/* ===== ${rel} ===== */\n` + fs.readFileSync(abs, 'utf8'));
        }
        chunks.push(
          `\nglobalThis.__HINHIN_CORE__ = { ${SHARED_CORE_EXPORTS.join(', ')} };`
        );
        return chunks.join('\n');
      }

      const lazy = lazyByResolved.get(id);
      if (lazy) {
        const abs = path.resolve(__dirname, lazy.source);
        this.addWatchFile(abs);
        return [
          "import React, { useState, useEffect, useMemo, useRef, useCallback, useContext, createContext, memo } from 'react';",
          "import { motion, AnimatePresence } from 'framer-motion';",
          `const { ${SHARED_CORE_EXPORTS.join(', ')} } = globalThis.__HINHIN_CORE__;`,
          `\n/* ===== ${lazy.source} ===== */\n` + fs.readFileSync(abs, 'utf8'),
          `\n${lazy.exports}`
        ].join('\n');
      }
    },
    handleHotUpdate({ file, server }) {
      const abs = path.resolve(file);
      if (watchedCore.has(abs)) {
        const mod = server.moduleGraph.getModuleById(resolvedCoreId);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
        return [];
      }
      const lazy = lazyBySource.get(abs);
      if (lazy) {
        const mod = server.moduleGraph.getModuleById(lazy.resolved);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
        return [];
      }
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, output);
      if (!fs.existsSync(outDir)) return;
      for (const rel of [...STATIC_COPY_PATHS,'apps/mistbud']) {
        const src = path.resolve(__dirname, rel);
        if (!fs.existsSync(src)) continue;
        const dest = path.resolve(outDir, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.cpSync(src, dest, { recursive: true });
      }
      // A hashed manifest under assets/ would scope the installed app to assets/.
      const indexPath = path.join(outDir, 'index.html');
      const index = fs.readFileSync(indexPath, 'utf8').replace(
        /\.\/assets\/manifest-[\w-]+\.webmanifest/, './manifest.webmanifest'
      );
      fs.writeFileSync(indexPath, index);
      const outAssetsDir = path.join(outDir, 'assets');
      const builtAssets = fs.existsSync(outAssetsDir)
        ? fs.readdirSync(outAssetsDir).filter((f) => /\.(?:js|css)$/i.test(f)).map((f) => './assets/' + f)
        : [];
      const shell = [...new Set([
        './index.html', './apps/flipped-classroom/index.html', './manifest.webmanifest',
        './assets/hin-hin-icon.jpg', './assets/study-flask.svg', './src/avatar-display.js',
        './assets/past-paper-mcq/questions.json', './assets/past-paper-mcq/image-corrections.json',
        ...Array.from(index.matchAll(/(?:href|src)="(\.\/assets\/[^"]+\.(?:js|css))"/g), m => m[1]),
        ...builtAssets
      ])];
      const worker = path.join(outDir, 'sw.js');
      fs.writeFileSync(worker, fs.readFileSync(worker,'utf8')
        .replace("const BUILD_VERSION = 'v1';", 'const BUILD_VERSION = ' + JSON.stringify(appVersion) + ';')
        .replace('const SHELL = [];', 'const SHELL = ' + JSON.stringify(shell) + ';'));
    }
  };
}

export default defineConfig(({mode}) => {
  // The published build always uses the dated school-account gate. Keep the
  // separate, allowlisted teacher build out of the Pages output.
  const villagePreview = mode === 'mistbud-preview';
  const output = villagePreview ? 'dist-mistbud-preview' : 'dist';
  return {
  base: './',
  plugins: [hinhinAppPlugin(villagePreview, output), react()],
  define: {
    __MISTBUD_PREVIEW__: JSON.stringify(villagePreview),
    __MISTBUD_RELEASE__: JSON.stringify(!villagePreview),
    __APP_VERSION__: JSON.stringify(appVersion)
  },
  build: {
    outDir: output,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        flippedClassroom: path.resolve(__dirname, 'apps/flipped-classroom/index.html')
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/framer-motion')) {
            return 'motion-vendor';
          }
        }
      }
    }
  }
  };
});
