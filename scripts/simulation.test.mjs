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

test('v133 critical scientific and UI regression guards pass', () => {
  // E1 Ch2: capillaries sit in dermis (真皮淺層), never epidermis (表皮)
  const thermo = read('bio sim E1 Ch2 Thermoregulation .html');
  assert.doesNotMatch(thermo, /表皮微血管/, 'Capillaries must not be placed in the avascular epidermis');

  // Ch25 Mendel: heterozygotes must sort uppercase before lowercase (Rr / Yy, never rR / yY)
  const mendel = read('bio sim ch25 mendels law chromosome mendel.html');
  assert.doesNotMatch(mendel, /\.sort\(\)\.reverse\(\)\.join\(/, 'Allele sorting must not reverse uppercase/lowercase');

  // Ch26 DNAtoPeptideWith3D: HELIX_DEMO_TEMPLATE must translate >= 14 residues before STOP
  const dna3d = read('Bio sim ch26 DNAtoPeptideWith3D.html');
  const tplMatch = dna3d.match(/const HELIX_DEMO_TEMPLATE\s*=\s*['"]([ACGT]+)['"]/);
  assert.ok(tplMatch, 'HELIX_DEMO_TEMPLATE not found');
  const mrna = tplMatch[1].replace(/[ACGT]/g, (b) => ({ A: 'U', T: 'A', C: 'G', G: 'C' })[b]);
  const aug = mrna.indexOf('AUG');
  assert.ok(aug >= 0, 'HELIX_DEMO_TEMPLATE must contain AUG');
  let residues = 0;
  for (let i = aug; i + 2 < mrna.length; i += 3) {
    const codon = mrna.slice(i, i + 3);
    if (codon === 'UAA' || codon === 'UAG' || codon === 'UGA') break;
    residues++;
  }
  assert.ok(residues >= 14, `HELIX_DEMO_TEMPLATE should translate >= 14 residues, got ${residues}`);

  // Ch3 potato strip: underground tuber parenchyma has starch grains, not chloroplasts
  const potato = read('bio sim ch3 osmosis dialysis potato strip.html');
  assert.doesNotMatch(potato, /葉綠體/, 'Potato tuber cells must not contain chloroplasts');

  // Ch6 VR: .portal-hotspot already centers via translate(-50%,-50%), no -30px offset
  const vr = read('Bio sim Ch.6 digestive system VR/vr-viewer.js');
  assert.doesNotMatch(vr, /screenPos\.(?:x|y)\s*-\s*30\b/, 'VR hotspot position must not subtract 30px');

  // Ch11 ChromosomeToDNA: left-handed nucleosome wrap (+Math.sin) + right-handed B-DNA (-Math.sin)
  const chrom = read('Bio sim Ch.11 ChromosomeToDNA/script.js');
  assert.match(chrom, /\+\s*Math\.sin/, 'Nucleosome DNA wrap must be left-handed (+Math.sin)');
  assert.match(chrom, /-\s*.*Math\.sin/, 'B-DNA double helix must stay right-handed (-Math.sin)');

  // Ch29 Evolution: polygenic p(A) sums all 16 alleles & layout has responsive lg: breakpoints
  const evo = read('bio sim ch29 Evolution.html');
  assert.match(evo, /\/\s*\(\s*16\s*\*/, 'Polygenic p(A) must divide by 16 * N');
  assert.match(evo, /lg:grid-cols-4/, 'Evolution layout must be responsive on mobile/tablet');

  // Cell Atlas 3D: HKDSE terminology outside bundled Three.js r147
  const atlas = read('cell-atlas-3d.html');
  const atlasApp = atlas.replace(/<script>\/\*!?\s*three[\s\S]*?<\/script>/i, '').replace(/const THREE[\s\S]{100000,}?<\/script>/i, '');
  assert.doesNotMatch(atlasApp, /(?<!細)胞器/, 'Use HKDSE term 細胞器 instead of 胞器');
  assert.doesNotMatch(atlasApp, /葉綠餅/, 'Use HKDSE term 基粒 instead of 葉綠餅');
  assert.doesNotMatch(atlasApp, /過氧化體/, 'Use HKDSE term 過氧化物酶體 instead of 過氧化體');

  // E4 recombinant DNA: exact SVG pointer mapping via getScreenCTM
  const e4 = read('bio sim E4 recombinant DNA.html');
  assert.match(e4, /getScreenCTM/, 'E4 drag handler must use getScreenCTM()');

  // E1 Ch3: C0-continuous periodic Wiggers curves (no aortic +15 mmHg jump or wrap seam)
  const cardio = read('bio sim E1 Ch3 Cardiac output and respiratory regulation.html');
  const wStart = cardio.indexOf('const gauss =');
  const wEnd = cardio.indexOf('function phaseFromU');
  assert.ok(wStart > 0 && wEnd > wStart, 'wiggers() block not found in E1 Ch3');
  const wiggers = new Function(`const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));\nconst lerp = (a, b, t) => a + (b - a) * t;\n${cardio.slice(wStart, wEnd)}; return wiggers;`)();
  let maxDao = 0, maxDlvp = 0;
  let prev = wiggers(0);
  for (let i = 1; i <= 1000; i++) {
    const cur = wiggers(i / 1000);
    maxDao = Math.max(maxDao, Math.abs(cur.ao - prev.ao));
    maxDlvp = Math.max(maxDlvp, Math.abs(cur.lvp - prev.lvp));
    prev = cur;
  }
  const seam = wiggers(0);
  assert.ok(maxDao < 2, `Aortic curve discontinuity: maxDao=${maxDao}`);
  assert.ok(maxDlvp < 3, `LVP curve discontinuity: maxDlvp=${maxDlvp}`);
  assert.ok(Math.abs(prev.ao - seam.ao) < 0.2, `Aortic wrap seam mismatch: ${prev.ao} vs ${seam.ao}`);
  assert.ok(Math.abs(prev.lvp - seam.lvp) < 0.2, `LVP wrap seam mismatch: ${prev.lvp} vs ${seam.lvp}`);
});

test('E-Ink engraving theme tokens and 3D MeshToonMaterial consistency pass', () => {
  for (const rel of ['sim-shell.css', 'readability.css']) {
    const css = read(rel);
    assert.match(css, /#f5f3ea/i, `${rel} must define E-Ink paper #f5f3ea`);
    assert.match(css, /#20211e/i, `${rel} must define E-Ink charcoal #20211e`);
    assert.doesNotMatch(css, /#0c151c|#14232c/i, `${rel} must not contain legacy cool-cyan dark tokens`);
  }
  assert.match(read('sim-shell.css'), /border-radius:\s*0\b/, 'sim-shell.css must enforce sharp 0px E-Ink geometry');

  const threeSims = [
    ['Bio sim Ch.11 ChromosomeToDNA/script.js'],
    ['Bio sim Ch.28 3Dvirus/js/Scene.js', 'Bio sim Ch.28 3Dvirus/js/VirusManager.js'],
    ['Bio sim ch26 DNAtoPeptideWith3D.html'],
    ['bio sim ch3 membrane fluid mosaic model.html'],
    ['bio sim ch12 flower simulation.html'],
    ['cell-atlas-3d.html']
  ];
  for (const files of threeSims) {
    const bundle = files.map(read).join('\n');
    assert.match(bundle, /MeshToonMaterial/, `${files[0]} must use flat cel-shaded MeshToonMaterial`);
    assert.match(bundle, /0xf5f3ea/i, `${files[0]} must define E-Ink light paper stage 0xf5f3ea`);
    assert.match(bundle, /0x20211e/i, `${files[0]} must define E-Ink dark charcoal stage 0x20211e`);
  }
});
