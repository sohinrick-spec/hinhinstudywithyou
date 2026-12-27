const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
};

const bloodCellsGroup = document.getElementById('blood-cells');
const flowLinesGroup = document.getElementById('flow-lines');
const thrombusGroup = document.getElementById('thrombus');
const stentGroup = document.getElementById('stent-group');
const endoTop = document.getElementById('endo-top');
const endoTopBase = document.getElementById('endo-top-base');
const endoTopHi = document.getElementById('endo-top-hi');
const endoBot = document.getElementById('endo-bot');
const endoBotBase = document.getElementById('endo-bot-base');
const endoBotHi = document.getElementById('endo-bot-hi');
const plaqueTopCore = document.getElementById('plaque-top-core');
const plaqueBotCore = document.getElementById('plaque-bot-core');
const plaqueTopCap = document.getElementById('plaque-top-cap');
const plaqueTopCapHi = document.getElementById('plaque-top-cap-hi');
const plaqueBotCap = document.getElementById('plaque-bot-cap');
const plaqueBotCapHi = document.getElementById('plaque-bot-cap-hi');
const foamTop = document.getElementById('foam-top');
const foamBot = document.getElementById('foam-bot');
const plaqueLabel = document.getElementById('plaque-label');
const clinicalOverlay = document.getElementById('clinical-overlay');
const clinicalText = document.getElementById('clinical-text');
const description = document.getElementById('stage-description');

const buttons = {
    normal: document.getElementById('btn-normal'),
    'fatty-streak': document.getElementById('btn-fatty-streak'),
    atherosclerosis: document.getElementById('btn-atherosclerosis'),
    thrombosis: document.getElementById('btn-thrombosis')
};

const slLdl = document.getElementById('sl-ldl');
const slSmoke = document.getElementById('sl-smoke');
const slHtn = document.getElementById('sl-htn');
const slEx = document.getElementById('sl-ex');
const chkStent = document.getElementById('chk-stent');

const VESSEL_W = 840;
const INTIMA_TOP_Y = 96;
const INTIMA_BOT_Y = 334;
const LUMEN_FULL_H = INTIMA_BOT_Y - INTIMA_TOP_Y; // 238
const PLAQUE_X0 = 200;
const PLAQUE_X1 = 620;
const PLAQUE_MID = 410;

let stage = 'normal';
let targetPlaqueH = 0;
let currentPlaqueH = 0;
let clotFormed = false;
let thrombusTimer = null;
let thrombusBaseTop = INTIMA_TOP_Y;
let lastTs = 0;
let pulseT = 0;
let cells = [];

function getRiskFactor() {
    const ldl = +slLdl.value / 100;
    const smoke = +slSmoke.value / 100;
    const htn = +slHtn.value / 100;
    return 0.45 * ldl + 0.3 * smoke + 0.25 * htn;
}

function getEffectivePlaqueH() {
    const risk = getRiskFactor();
    let base = 0;
    if (stage === 'normal') base = 0;
    else if (stage === 'fatty-streak') base = 20 + risk * 16;
    else if (stage === 'atherosclerosis') base = 66 + risk * 28;
    else if (stage === 'thrombosis') base = 74 + risk * 26;
    // Angioplasty & stent flattens plaque radially back toward the wall
    if (chkStent.checked && base > 0) base *= 0.24;
    return base;
}

function getLumenBoundsAt(x) {
    if (x <= PLAQUE_X0 || x >= PLAQUE_X1 || currentPlaqueH < 0.5) {
        return { top: INTIMA_TOP_Y, bot: INTIMA_BOT_Y, h: LUMEN_FULL_H };
    }
    const t = (x - PLAQUE_X0) / (PLAQUE_X1 - PLAQUE_X0);
    const intr = 4 * t * (1 - t) * currentPlaqueH;
    const top = INTIMA_TOP_Y + intr;
    const bot = INTIMA_BOT_Y - intr * 0.85;
    return { top, bot, h: Math.max(24, bot - top) };
}

class RBC {
    constructor() {
        this.g = mk('g', {});
        this.body = mk('ellipse', { rx: 9.5, ry: 5.8, class: 'rbc' });
        this.dimple = mk('ellipse', { cx: 0, cy: 0.2, rx: 4.5, ry: 2.3, fill: 'url(#rbcDimpleGrad)' });
        this.spec = mk('path', { d: 'M-5,-2.8 Q0,-4.8 4.8,-2.6', fill: 'none', stroke: 'rgba(255,241,242,0.7)', 'stroke-width': 1.1, 'stroke-linecap': 'round' });
        this.g.append(this.body, this.dimple, this.spec);
        bloodCellsGroup.appendChild(this.g);
        this.reset(true);
    }
    reset(randX) {
        this.x = randX ? Math.random() * VESSEL_W : -18;
        this.frac = 0.08 + Math.random() * 0.84; // normalized radial lane inside lumen
        this.baseSpeed = 2.0 + Math.random() * 0.9;
        this.tiltSeed = Math.random() * Math.PI * 2;
        this.stopped = false;
    }
    update(scale = 1) {
        const b = getLumenBoundsAt(this.x);
        const areaRatio = Math.pow(b.h / LUMEN_FULL_H, 2); // cylindrical artery: A2/A1 = (d2/d1)^2
        let vMult = Math.min(8, 1 / Math.max(0.125, areaRatio));
        // Thrombosis severely impedes downstream flow unless stented
        if (clotFormed && !chkStent.checked) {
            if (this.x > 330 && this.x < 465) {
                vMult *= 0.14;
                if (this.frac > 0.15 && this.frac < 0.72) this.stopped = Math.random() < 0.06 * scale || this.stopped;
            } else if (this.x <= 330) {
                vMult *= 0.32;
            } else {
                vMult *= 0.45;
            }
        } else {
            this.stopped = false;
        }

        const exBoost = 1 + (+slEx.value / 100) * 0.65;
        if (!this.stopped) this.x += this.baseSpeed * vMult * exBoost * scale;
        if (this.x > VESSEL_W + 20) this.reset(false);

        const nb = getLumenBoundsAt(this.x);
        const y = nb.top + 8 + this.frac * Math.max(8, nb.h - 16);
        const stretch = 1 + Math.min(0.42, (vMult - 1) * 0.18);
        const wobble = this.stopped ? 0 : Math.sin(pulseT * 1.4 + this.tiltSeed) * 6;
        this.g.setAttribute('transform', `translate(${this.x.toFixed(1)},${y.toFixed(1)}) rotate(${wobble.toFixed(1)}) scale(${stretch.toFixed(2)},${(1 / Math.sqrt(stretch)).toFixed(2)})`);
        this.g.setAttribute('opacity', this.stopped ? '0.68' : '0.96');
    }
}

function buildFoamCells() {
    foamTop.innerHTML = '';
    foamBot.innerHTML = '';
    const mkFoam = (cx, cy, r) => {
        const g = mk('g', {});
        g.appendChild(mk('circle', { cx: cx.toFixed(1), cy: cy.toFixed(1), r: r.toFixed(1), class: 'foam' }));
        g.appendChild(mk('circle', { cx: (cx - 1.6).toFixed(1), cy: (cy - 1.5).toFixed(1), r: (r * 0.34).toFixed(1), fill: '#fef9c3', opacity: 0.82 }));
        g.appendChild(mk('circle', { cx: (cx + 1.8).toFixed(1), cy: (cy + 1.4).toFixed(1), r: (r * 0.24).toFixed(1), fill: '#fffbeb', opacity: 0.7 }));
        return g;
    };
    for (let i = 0; i < 16; i++) {
        const x = 252 + (i / 15) * 316 + (Math.random() - 0.5) * 14;
        const rTop = 5 + (i % 2) * 1.2;
        const rBot = 4.8 + ((i + 1) % 2) * 1.2;
        foamTop.appendChild(mkFoam(x, INTIMA_TOP_Y + 11 + (i % 3) * 9, rTop));
        foamBot.appendChild(mkFoam(x, INTIMA_BOT_Y - 11 - (i % 3) * 8, rBot));
    }
    // Subtle cholesterol crystal glints inside atheroma core
    for (let i = 0; i < 6; i++) {
        const cx = 330 + i * 32;
        foamTop.appendChild(mk('path', { d: `M${cx - 6},${INTIMA_TOP_Y + 28} L${cx + 5},${INTIMA_TOP_Y + 20}`, stroke: 'rgba(255,255,255,0.6)', 'stroke-width': 1.1, 'stroke-linecap': 'round' }));
        foamBot.appendChild(mk('path', { d: `M${cx - 5},${INTIMA_BOT_Y - 26} L${cx + 6},${INTIMA_BOT_Y - 19}`, stroke: 'rgba(255,255,255,0.6)', 'stroke-width': 1.1, 'stroke-linecap': 'round' }));
    }
}

function buildStent() {
    stentGroup.innerHTML = '';
    const y0 = INTIMA_TOP_Y + 16;
    const y1 = INTIMA_BOT_Y - 14;
    const step = 28;
    for (let x = 230; x <= 590; x += step) {
        const midY = (y0 + y1) / 2;
        // Back diamond lattice struts (depth cue)
        stentGroup.appendChild(mk('path', {
            d: `M${x},${y0} L${x + 14},${midY} L${x + step},${y0} M${x},${y1} L${x + 14},${midY} L${x + step},${y1}`,
            fill: 'none', stroke: '#0c4a6e', 'stroke-width': 4.4, 'stroke-linejoin': 'round', opacity: 0.45
        }));
        // Brushed metallic struts
        stentGroup.appendChild(mk('path', {
            d: `M${x},${y0} L${x + 14},${midY} L${x + step},${y0} M${x},${y1} L${x + 14},${midY} L${x + step},${y1}`,
            fill: 'none', stroke: 'url(#stentStrutGrad)', 'stroke-width': 2.6, 'stroke-linejoin': 'round', opacity: 0.88
        }));
        // Specular bevel catchlight
        stentGroup.appendChild(mk('path', {
            d: `M${x + 1},${y0} L${x + 14},${midY} L${x + step - 1},${y0}`,
            fill: 'none', stroke: 'rgba(240,249,255,0.75)', 'stroke-width': 0.9, 'stroke-linejoin': 'round'
        }));
    }
    stentGroup.appendChild(mk('rect', { x: 226, y: y0 - 3, width: 392, height: 6, rx: 3, fill: 'url(#stentMetalGrad)', stroke: '#075985', 'stroke-width': 0.8 }));
    stentGroup.appendChild(mk('rect', { x: 226, y: y1 - 3, width: 392, height: 6, rx: 3, fill: 'url(#stentMetalGrad)', stroke: '#075985', 'stroke-width': 0.8 }));
    stentGroup.appendChild(mk('line', { x1: 229, y1: y0 - 1.2, x2: 615, y2: y0 - 1.2, stroke: 'rgba(255,255,255,0.75)', 'stroke-width': 1 }));
    stentGroup.appendChild(mk('line', { x1: 229, y1: y1 - 1.2, x2: 615, y2: y1 - 1.2, stroke: 'rgba(255,255,255,0.75)', 'stroke-width': 1 }));
}

function buildThrombus() {
    thrombusGroup.innerHTML = '';
    thrombusGroup.setAttribute('transform', 'translate(0,0)');
    const cx = 448;
    const b = getLumenBoundsAt(cx);
    thrombusBaseTop = b.top;
    const cy = b.top + 8;

    // Subtle rupture crimson halo at exposed fibrous cap crack
    thrombusGroup.appendChild(mk('ellipse', {
        cx, cy: cy + 2, rx: 30, ry: 12,
        fill: 'rgba(220,38,38,0.45)', filter: 'url(#ruptureGlow)'
    }));

    // Platelet plug body extending from ruptured endothelial cap into lumen
    const plugH = Math.min(b.h * 0.78, 72);
    for (let i = 0; i < 36; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rx = 56 * Math.sqrt(Math.random());
        const ry = (plugH * 0.52) * Math.sqrt(Math.random());
        thrombusGroup.appendChild(mk('circle', {
            cx: (cx + Math.cos(ang) * rx).toFixed(1),
            cy: (cy + plugH * 0.42 + Math.sin(ang) * ry).toFixed(1),
            r: (4.1 + Math.random() * 2.9).toFixed(1),
            class: 'platelet'
        }));
    }
    // Cross-linked fibrin mesh with subtle shadow for depth (NOT a white X!)
    for (let i = 0; i < 12; i++) {
        const x1 = cx - 54 + i * 10;
        const y1 = cy + (i % 2 === 0 ? 4 : plugH * 0.76);
        const x2 = cx - 44 + ((i + 4) % 12) * 10;
        const y2 = cy + (i % 2 === 0 ? plugH * 0.85 : 10);
        const d = `M${x1},${y1} Q${cx},${cy + plugH * 0.45} ${x2},${y2}`;
        thrombusGroup.appendChild(mk('path', { d, class: 'fibrin-shadow' }));
        thrombusGroup.appendChild(mk('path', { d, class: 'fibrin' }));
    }
    // Rupture crack marker on fibrous cap with legible pill backdrop
    const labelY = Math.max(122, cy + 4);
    thrombusGroup.appendChild(mk('rect', {
        x: cx - 104, y: labelY - 12, width: 208, height: 17, rx: 8.5,
        fill: 'rgba(255,251,235,0.92)', stroke: 'rgba(185,28,28,0.45)', 'stroke-width': 0.9
    }));
    const ruptureTxt = mk('text', {
        x: cx, y: labelY, 'text-anchor': 'middle',
        fill: '#7f1d1d', 'font-size': '10.8', 'font-weight': '800'
    });
    ruptureTxt.textContent = '斑塊破裂 → 血小板栓塞＋纖維蛋白網';
    thrombusGroup.appendChild(ruptureTxt);
}

function updateFlowLines(offset) {
    flowLinesGroup.innerHTML = '';
    const lanes = [0.22, 0.5, 0.78];
    lanes.forEach(frac => {
        let d = '';
        for (let x = 0; x <= VESSEL_W; x += 28) {
            const b = getLumenBoundsAt(x);
            const y = b.top + 8 + frac * Math.max(10, b.h - 16);
            d += `${x === 0 ? 'M' : 'L'}${x},${y.toFixed(1)} `;
        }
        const p = mk('path', { d, class: 'flow-stream', 'stroke-dashoffset': (-offset).toFixed(1) });
        flowLinesGroup.appendChild(p);
    });
}

function renderGeometry(h, pulsePx) {
    const topBase = INTIMA_TOP_Y - pulsePx;
    const botBase = INTIMA_BOT_Y + pulsePx;
    const ctrl = h * 2;
    const ctrlBot = h * 0.85 * 2;

    if (h > 1) {
        plaqueTopCore.setAttribute('opacity', '1');
        plaqueBotCore.setAttribute('opacity', '1');
        plaqueTopCore.setAttribute('d', `M${PLAQUE_X0},${topBase} Q${PLAQUE_MID},${topBase + ctrl} ${PLAQUE_X1},${topBase} Z`);
        plaqueBotCore.setAttribute('d', `M${PLAQUE_X0},${botBase} Q${PLAQUE_MID},${botBase - ctrlBot} ${PLAQUE_X1},${botBase} Z`);

        const showCap = h > 30;
        const broke = stage === 'thrombosis' && clotFormed && !chkStent.checked;
        const capTopD = broke
            ? `M${PLAQUE_X0},${topBase + 2} Q320,${topBase + ctrl * 0.9 - 2} 422,${topBase + h * 0.85 - 2} M476,${topBase + h * 0.82 - 2} Q550,${topBase + ctrl * 0.55 - 2} ${PLAQUE_X1},${topBase + 2}`
            : `M${PLAQUE_X0},${topBase + 2} Q${PLAQUE_MID},${topBase + ctrl - 2} ${PLAQUE_X1},${topBase + 2}`;
        const capBotD = `M${PLAQUE_X0},${botBase - 2} Q${PLAQUE_MID},${botBase - ctrlBot + 2} ${PLAQUE_X1},${botBase - 2}`;
        plaqueTopCap.setAttribute('opacity', showCap ? '1' : '0');
        plaqueTopCapHi.setAttribute('opacity', showCap ? '1' : '0');
        plaqueBotCap.setAttribute('opacity', showCap ? '1' : '0');
        plaqueBotCapHi.setAttribute('opacity', showCap ? '1' : '0');
        plaqueTopCap.setAttribute('d', capTopD);
        plaqueTopCapHi.setAttribute('d', capTopD);
        plaqueBotCap.setAttribute('d', capBotD);
        plaqueBotCapHi.setAttribute('d', capBotD);

        foamTop.setAttribute('opacity', Math.min(1, (h - 10) / 35).toFixed(2));
        foamBot.setAttribute('opacity', Math.min(1, (h - 10) / 35).toFixed(2));
        foamTop.setAttribute('transform', `translate(0, ${Math.min(h * 0.14, 10).toFixed(1)})`);
        foamBot.setAttribute('transform', `translate(0, ${(-Math.min(h * 0.12, 8)).toFixed(1)})`);

        // Endothelium curves OVER the plaque (proving plaque forms INSIDE tunica intima!)
        const topD = broke
            ? `M0,${topBase} L${PLAQUE_X0},${topBase} Q320,${topBase + ctrl * 0.9} 422,${topBase + h * 0.85} M476,${topBase + h * 0.82} Q550,${topBase + ctrl * 0.55} ${PLAQUE_X1},${topBase} L840,${topBase}`
            : `M0,${topBase} L${PLAQUE_X0},${topBase} Q${PLAQUE_MID},${topBase + ctrl} ${PLAQUE_X1},${topBase} L840,${topBase}`;
        const botD = `M0,${botBase} L${PLAQUE_X0},${botBase} Q${PLAQUE_MID},${botBase - ctrlBot} ${PLAQUE_X1},${botBase} L840,${botBase}`;
        endoTop.setAttribute('d', topD);
        endoTopBase.setAttribute('d', topD);
        endoTopHi.setAttribute('d', topD);
        endoTopHi.setAttribute('transform', 'translate(0,-1.4)');
        endoBot.setAttribute('d', botD);
        endoBotBase.setAttribute('d', botD);
        endoBotHi.setAttribute('d', botD);
        endoBotHi.setAttribute('transform', 'translate(0,1.4)');

        plaqueLabel.setAttribute('opacity', '1');
        plaqueLabel.setAttribute('y', Math.max(114, topBase + h * 0.55).toFixed(1));
    } else {
        plaqueTopCore.setAttribute('opacity', '0');
        plaqueBotCore.setAttribute('opacity', '0');
        plaqueTopCap.setAttribute('opacity', '0');
        plaqueTopCapHi.setAttribute('opacity', '0');
        plaqueBotCap.setAttribute('opacity', '0');
        plaqueBotCapHi.setAttribute('opacity', '0');
        foamTop.setAttribute('opacity', '0');
        foamBot.setAttribute('opacity', '0');
        const flatTop = `M0,${topBase} L840,${topBase}`;
        const flatBot = `M0,${botBase} L840,${botBase}`;
        endoTop.setAttribute('d', flatTop);
        endoTopBase.setAttribute('d', flatTop);
        endoTopHi.setAttribute('d', flatTop);
        endoTopHi.setAttribute('transform', 'translate(0,-1.4)');
        endoBot.setAttribute('d', flatBot);
        endoBotBase.setAttribute('d', flatBot);
        endoBotHi.setAttribute('d', flatBot);
        endoBotHi.setAttribute('transform', 'translate(0,1.4)');
        plaqueLabel.setAttribute('opacity', '0');
    }

    stentGroup.setAttribute('opacity', chkStent.checked ? '1' : '0');
}

function updateHudAndText() {
    document.getElementById('v-ldl').textContent = `${slLdl.value}%`;
    document.getElementById('v-smoke').textContent = `${slSmoke.value}%`;
    document.getElementById('v-htn').textContent = `${slHtn.value}%`;
    document.getElementById('v-ex').textContent = `${slEx.value}%`;

    // Use targetPlaqueH so stent toggle immediately reflects restored circular A2/A1 lumen ratio & velocity
    const midH = Math.max(24, LUMEN_FULL_H - targetPlaqueH * 1.85);
    const areaRatio = Math.pow(midH / LUMEN_FULL_H, 2);
    const areaPct = Math.round(areaRatio * 100);
    const velMult = Math.min(8, 1 / Math.max(0.125, areaRatio)).toFixed(2);
    const risk = getRiskFactor();
    const bp = Math.round(115 + risk * 40 + (100 - areaPct) * 0.55);
    const stiffText = (100 - areaPct) > 40 ? '動脈僵硬↓' : ((100 - areaPct) > 15 ? '彈性略降' : '高彈性');

    document.getElementById('hud-area').textContent = `${areaPct}%`;
    document.getElementById('hud-vel').textContent = clotFormed && !chkStent.checked ? '嚴重受阻' : `${velMult}×`;
    document.getElementById('hud-bp').textContent = `${bp} mmHg · ${stiffText}`;

    const demand = +slEx.value;
    const supply = clotFormed && !chkStent.checked ? 10 : areaPct;
    const o2El = document.getElementById('hud-o2');
    if (clotFormed && !chkStent.checked) {
        o2El.textContent = '嚴重缺血（心肌梗塞）';
        o2El.style.color = 'var(--accent)';
        clinicalOverlay.setAttribute('opacity', '1');
        clinicalText.textContent = '心肌梗塞 (MI)：血栓阻塞，心肌細胞壞死！';
    } else if (supply < demand * 0.85) {
        o2El.textContent = '供不應求（心絞痛）';
        o2El.style.color = 'var(--warn)';
        clinicalOverlay.setAttribute('opacity', '1');
        clinicalText.textContent = '心絞痛 (Angina)：運動需氧↑，狹窄動脈供氧不足';
    } else {
        o2El.textContent = '供氧充足';
        o2El.style.color = 'var(--ok)';
        clinicalOverlay.setAttribute('opacity', '0');
    }

    if (chkStent.checked && stage !== 'normal') {
        description.innerHTML = '<strong>血管成形術及支架 (Stent)：</strong>氣囊導管撐開狹窄動脈，金屬支架把粥樣斑塊壓回血管壁內膜，恢復管腔面積、降低狹窄流速並改善下游心肌供氧。';
    } else if (stage === 'normal') {
        description.innerHTML = '<strong>正常動脈：</strong>由<strong>外膜</strong>、<strong>中膜（平滑肌＋彈性纖維）</strong>及<strong>內膜＋單層內皮層</strong>組成。管腔平滑，血流順暢。';
    } else if (stage === 'fatty-streak') {
        description.innerHTML = '<strong>脂肪條紋：</strong>LDL 膽固醇滲入受損內皮層下方，被巨噬細胞吞噬形成<strong>泡沫細胞</strong>，積聚於內膜之中，仍覆蓋於內皮層下。';
    } else if (stage === 'atherosclerosis') {
        description.innerHTML = '<strong>粥樣斑塊形成：</strong>脂質核心與纖維帽令管腔收窄（面積 A₂↓）。按連續性方程 <strong>A₁v₁ = A₂v₂</strong>，紅血球通過狹窄處明顯加速，血壓上升，且血管彈性減弱。提高「運動需氧量」可誘發<strong>心絞痛</strong>。';
    } else {
        description.innerHTML = '<strong>斑塊破裂與血栓形成：</strong>纖維帽破裂暴露內皮下脂質核心，引發<strong>血小板聚集</strong>並啟動凝血形成<strong>纖維蛋白網</strong>（血栓），阻斷冠狀動脈血流導致下游缺血與<strong>心肌梗塞</strong>。勾選「支架治療」觀察恢復血流的效果。';
    }
}

function setStage(next) {
    if (thrombusTimer) { clearTimeout(thrombusTimer); thrombusTimer = null; }
    stage = next;
    chkStent.disabled = (next === 'normal');
    if (next === 'normal') chkStent.checked = false;
    Object.entries(buttons).forEach(([k, b]) => b.classList.toggle('active', k === next));
    targetPlaqueH = getEffectivePlaqueH();
    thrombusGroup.innerHTML = '';
    clotFormed = false;
    thrombusGroup.setAttribute('opacity', '0');

    if (next === 'thrombosis' && !chkStent.checked) {
        thrombusTimer = setTimeout(() => {
            thrombusTimer = null;
            if (stage === 'thrombosis' && !chkStent.checked) {
                clotFormed = true;
                buildThrombus();
                thrombusGroup.setAttribute('opacity', '1');
                updateHudAndText();
            }
        }, 450);
    }
    updateHudAndText();
}

function animate(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.0167;
    if (ts) lastTs = ts;
    const scale = dt / 0.01667;
    targetPlaqueH = getEffectivePlaqueH();
    currentPlaqueH += (targetPlaqueH - currentPlaqueH) * (1 - Math.pow(0.92, scale));
    // Wall elasticity decreases as plaque grows
    const stiffFactor = Math.max(0.25, 1 - currentPlaqueH / 120);
    pulseT += 0.055 * scale;
    const pulsePx = Math.sin(pulseT) * 2.5 * stiffFactor;

    renderGeometry(currentPlaqueH, pulsePx);
    if (clotFormed && !chkStent.checked) {
        const dy = getLumenBoundsAt(448).top - thrombusBaseTop;
        thrombusGroup.setAttribute('transform', `translate(0,${dy.toFixed(1)})`);
    }
    updateFlowLines(pulseT * 18);
    cells.forEach(c => c.update(scale));
    requestAnimationFrame(animate);
}

// Init
buildFoamCells();
buildStent();
for (let i = 0; i < 42; i++) cells.push(new RBC());

Object.entries(buttons).forEach(([k, b]) => b.addEventListener('click', () => setStage(k)));
[slLdl, slSmoke, slHtn, slEx].forEach(el => el.addEventListener('input', () => {
    targetPlaqueH = getEffectivePlaqueH();
    if (clotFormed && !chkStent.checked) {
        const dy = getLumenBoundsAt(448).top - thrombusBaseTop;
        thrombusGroup.setAttribute('transform', `translate(0,${dy.toFixed(1)})`);
    }
    updateHudAndText();
}));
chkStent.addEventListener('change', () => {
    if (thrombusTimer) { clearTimeout(thrombusTimer); thrombusTimer = null; }
    if (chkStent.checked) {
        clotFormed = false;
        thrombusGroup.setAttribute('opacity', '0');
    } else if (stage === 'thrombosis') {
        clotFormed = true;
        buildThrombus();
        thrombusGroup.setAttribute('opacity', '1');
    }
    targetPlaqueH = getEffectivePlaqueH();
    updateHudAndText();
});

setStage('normal');
requestAnimationFrame(animate);
