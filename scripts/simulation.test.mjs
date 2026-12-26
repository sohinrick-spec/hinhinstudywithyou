import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SIM_ROOT = path.resolve('apps/simulation');

function walkHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out.sort();
}

const read = (rel) => fs.readFileSync(path.join(SIM_ROOT, rel), 'utf8');

test('all 35 simulators + Hub exist, have single doctype, no importmap, and wire sim-shell', () => {
  const htmlFiles = walkHtml(SIM_ROOT);
  const hub = path.join(SIM_ROOT, 'index.html');
  const sims = htmlFiles.filter((f) => f !== hub);
  assert.equal(sims.length, 35, `Expected 35 simulators, found ${sims.length}`);

  const readability = read('readability.css');
  assert.match(readability, /@import\s+url\(["']sim-shell\.css["']\)/, 'readability.css must import sim-shell.css');
  assert.ok(fs.existsSync(path.join(SIM_ROOT, 'sim-shell.css')));
  assert.ok(fs.existsSync(path.join(SIM_ROOT, 'sim-shell.js')));

  for (const file of htmlFiles) {
    const rel = path.relative(SIM_ROOT, file);
    const html = fs.readFileSync(file, 'utf8');
    const doctypes = html.match(/<!doctype\s+html>/gi) || [];
    assert.equal(doctypes.length, 1, `${rel} should have exactly 1 <!DOCTYPE html>, got ${doctypes.length}`);
    assert.doesNotMatch(html, /type=["']importmap["']/i, `${rel} must not use <script type="importmap"> (breaks Vite dev)`);
    if (file !== hub) {
      assert.match(html, /sim-shell\.js/, `${rel} must load sim-shell.js`);
    }
  }
});

test('Hub index.html local links and CHAPTER_SIMULATIONS links all resolve', () => {
  const hub = read('index.html');
  const hrefs = [...hub.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const localHrefs = hrefs.filter((h) => !/^(https?:|mailto:|#|data:)/i.test(h));
  assert.ok(localHrefs.length >= 38, 'Expected Hub links including 3 extra VR themes');
  for (const raw of localHrefs) {
    const clean = decodeURIComponent(raw.split('?')[0].split('#')[0]);
    if (!clean) continue;
    assert.ok(fs.existsSync(path.join(SIM_ROOT, clean)), `Missing Hub target: ${clean}`);
  }
  assert.match(hub, /\?theme=respiratory-system/);
  assert.match(hub, /\?theme=plant-transport/);
  assert.match(hub, /\?theme=ecosystem/);
  assert.match(hub, /Bio sim Ch\.26 inflammation-response\/index\.html/);

  const utils = fs.readFileSync(path.resolve('src/utils.js'), 'utf8');
  const block = utils.match(/const CHAPTER_SIMULATIONS = \{([\s\S]*?)\n\};/);
  assert.ok(block, 'CHAPTER_SIMULATIONS block not found in src/utils.js');
  const paths = [...block[1].matchAll(/path:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(paths.length >= 30, 'Expected CHAPTER_SIMULATIONS entries');
  for (const raw of paths) {
    const clean = raw.split('?')[0];
    assert.ok(fs.existsSync(path.resolve(clean)), `Missing CHAPTER_SIMULATIONS target: ${clean}`);
  }
});

test('all 33 VR PNG textures exist on disk', () => {
  const base = path.join(SIM_ROOT, 'Bio sim Ch.6 digestive system VR/assets/themes');
  const expected = {
    'digestive-system': 8,
    'respiratory-system': 6,
    'plant-transport': 4,
    'ecosystem': 15
  };
  let total = 0;
  for (const [theme, count] of Object.entries(expected)) {
    const dir = path.join(base, theme);
    const pngs = fs.readdirSync(dir).filter((f) => f.endsWith('.png'));
    assert.equal(pngs.length, count, `${theme} expected ${count} PNGs, found ${pngs.length}`);
    total += pngs.length;
  }
  assert.equal(total, 33);
});

test('critical scientific and Vite regression guards pass', () => {
  const pupil = read('bio sim ch15 pupill and lens.html');
  const pupilMarkup = pupil.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  assert.doesNotMatch(pupilMarkup, /1 至 < 6 m/, 'Unescaped < in HTML markup breaks Vite parse5 in pupill and lens.html');

  const calvin = read('bio sim ch20_21 calvin and kerbs.html');
  assert.match(calvin, /FADH₂/);
  assert.doesNotMatch(calvin, /['"]FADH['"]/, 'FADH missing subscript ₂');

  const homeo = read('bio sim ch18 homeostasis.html');
  assert.doesNotMatch(homeo, /-\s*\.?0?\.028\s*\*\s*excess/, 'Fake insulin-independent glucose clamp must be removed');

  const dna = read('Bio sim Ch.11 ChromosomeToDNA/script.js');
  assert.match(dna, /-\s*.*Math\.sin/, 'DNA helix must use -Math.sin for right-handed B-DNA in Three.js');

  const breath = read('bio sim ch7 inhalation and exhalation.html');
  assert.doesNotMatch(breath, /Q\s+100\s+183/, 'Resting diaphragm must curve upward, not downward (Q 100 183)');

  const evo = read('bio sim ch29 Evolution.html');
  assert.doesNotMatch(evo, /平均頸長/, 'Evolution HUD should label total feeding height, not neck length alone');
  assert.match(evo, /平均取食高度/);

  const cellAtlas = read('cell-atlas-3d.html');
  assert.doesNotMatch(cellAtlas, /粒線體/);
  assert.doesNotMatch(cellAtlas, /高基氏體/);

  const vrIndex = read('Bio sim Ch.6 digestive system VR/index.html');
  assert.doesNotMatch(vrIndex, /🫀/);

  const mendel = read('bio sim ch25 mendels law chromosome mendel.html');
  assert.match(mendel, /recomb|重組率/i, 'Linked crossing-over must support recombination frequency < 50%');

  const e1Files = [
    'bio sim E1 Ch1 Osmoregulation ADH.html',
    'bio sim E1 Ch1 Osmoregulation reabsorption.html',
    'bio sim E1 Ch2 Thermoregulation .html',
    'bio sim E1 Ch3 Cardiac output and respiratory regulation.html',
    'bio sim E1 Ch4 Menstral cycle.html'
  ];
  for (const rel of e1Files) {
    const src = read(rel);
    assert.match(src, /requestAnimationFrame/, `${rel} must run on 60fps requestAnimationFrame`);
    assert.match(src, /循環播放/, `${rel} must provide continuous loop toggle`);
    assert.doesNotMatch(src, /if\s*\(\s*state\.day\s*===\s*max\(\)\s*\)\s*pause\(\)/, `${rel} must not auto-pause at cycle end`);
  }
});
