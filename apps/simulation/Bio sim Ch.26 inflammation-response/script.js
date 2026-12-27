document.addEventListener('DOMContentLoaded', () => {
    const vesselLumen = document.getElementById('vessel-lumen');
    const bloodCellsGroup = document.getElementById('blood-cells');
    const injurySite = document.getElementById('injury-site');
    const swellingOverlay = document.getElementById('swelling-overlay');
    const nerve = document.getElementById('nerve');
    const nerveEnding = document.getElementById('nerve-ending');
    const skinSurface = document.getElementById('skin-surface');
    const skinLayerFill = document.getElementById('skin-layer-fill');
    const skinPatternFill = document.getElementById('skin-pattern-fill');
    const tissueBg = document.getElementById('tissue-bg');
    const tissueHatch = document.getElementById('tissue-hatch');
    const tissueCells = document.getElementById('tissue-cells');
    const vesselWallTop = document.getElementById('vessel-wall-top');
    const vesselWallBottom = document.getElementById('vessel-wall-bottom');
    const vesselSheen = document.getElementById('vessel-sheen');
    const gapGlow = document.getElementById('gap-glow');
    const histAuraL = document.getElementById('hist-aura-l');
    const histAuraR = document.getElementById('hist-aura-r');
    const histGranulesGroup = document.getElementById('histamine-granules');
    const nerveBranch1 = document.getElementById('nerve-branch-1');
    const nerveBranch2 = document.getElementById('nerve-branch-2');
    const nerveEndingHalo = document.getElementById('nerve-ending-halo');
    const pathogens = document.getElementById('pathogens');
    const arterioleIndicator = document.getElementById('arteriole-indicator');
    const arterioleText = document.getElementById('arteriole-text');

    const loadSlider = document.getElementById('load-slider');
    const antiSlider = document.getElementById('anti-slider');
    const loadVal = document.getElementById('load-val');
    const antiVal = document.getElementById('anti-val');
    const histVal = document.getElementById('hist-val');
    const histBar = document.getElementById('hist-bar');
    const stageTitle = document.getElementById('stage-title');
    const stageDesc = document.getElementById('stage-desc');
    const mechanismDesc = document.getElementById('mechanism-desc');
    const buttons = document.querySelectorAll('.toggle-btn');
    const resetBtn = document.getElementById('reset-btn');

    let bacterialLoad = 0.6;
    let antihistamine = 0.0;
    let histamine = 0.6; // Effective histamine after antihistamine blockade
    let highlighted = null; // 'red' | 'heat' | 'swelling' | 'pain' | null
    let vesselWidth = 80;
    let swellingLevel = 0;
    let phagocytosed = 0;
    let lastMechHtml = '';
    let lastTs = 0;
    const particles = [];
    const histGranules = [];
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const mkSvg = (tag, attrs = {}) => {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        return el;
    };

    function initTissueCells() {
        const coords = [
            [50, 80, 22], [120, 100, 24], [200, 72, 20], [280, 110, 25], [350, 80, 22],
            [452, 88, 23], [522, 72, 21], [600, 110, 24], [680, 80, 22], [750, 100, 25],
            [80, 170, 23], [160, 150, 21], [240, 180, 24], [560, 150, 21], [640, 180, 24],
            [720, 160, 22], [44, 240, 22], [130, 224, 24], [220, 252, 21], [590, 224, 24],
            [670, 250, 21], [760, 232, 23]
        ];
        tissueCells.innerHTML = '';
        coords.forEach(([x, y, r], i) => {
            const g = mkSvg('g', { transform: `translate(${x}, ${y})` });
            const rx = r * (i % 2 === 0 ? 1.05 : 0.96);
            const ry = r * (i % 2 === 0 ? 0.93 : 1.04);
            g.appendChild(mkSvg('ellipse', {
                rx: rx.toFixed(1), ry: ry.toFixed(1),
                fill: 'var(--viz-cell-fill)', stroke: 'var(--viz-ink)', 'stroke-width': '0.9', opacity: '0.85'
            }));
            g.appendChild(mkSvg('line', {
                x1: (-rx * 0.65).toFixed(1), y1: (-ry * 0.3).toFixed(1),
                x2: (-rx * 0.25).toFixed(1), y2: (-ry * 0.65).toFixed(1),
                stroke: 'var(--viz-fiber)', 'stroke-width': '0.65'
            }));
            g.appendChild(mkSvg('circle', { r: (r * 0.34).toFixed(1), fill: 'var(--viz-cell-nuc)', stroke: 'var(--viz-ink)', 'stroke-width': '0.75' }));
            g.appendChild(mkSvg('circle', { cx: (-r * 0.08).toFixed(1), cy: (-r * 0.08).toFixed(1), r: (r * 0.09).toFixed(1), fill: 'var(--viz-ink)', opacity: '0.55' }));
            tissueCells.appendChild(g);
        });
    }

    function initHistamineGranules() {
        histGranulesGroup.innerHTML = '';
        const sources = [[326, 212], [478, 222]];
        for (let i = 0; i < 16; i++) {
            const [sx, sy] = sources[i % 2];
            const el = mkSvg('circle', { r: (1.8 + (i % 3) * 0.6).toFixed(1), fill: i % 2 === 0 ? 'var(--viz-red)' : 'var(--viz-ink)', opacity: '0' });
            histGranulesGroup.appendChild(el);
            histGranules.push({
                el, sx, sy,
                phase: Math.random() * Math.PI * 2,
                ang: (Math.PI * 0.25) + Math.random() * Math.PI * 0.5 + (i % 2 === 0 ? -0.25 : 0.25),
                speed: 0.35 + Math.random() * 0.35
            });
        }
    }

    function initParticles() {
        for (let i = 0; i < 34; i++) createParticle('rbc');
        for (let i = 0; i < 12; i++) createParticle('wbc');
        for (let i = 0; i < 20; i++) createParticle('plasma');
    }

    function createParticle(type) {
        const g = mkSvg('g', {});
        const r = type === 'rbc' ? 4.8 + Math.random() * 1.6 : type === 'wbc' ? 7 + Math.random() * 1.5 : 2.6;
        let bodyEl = null;
        if (type === 'rbc') {
            bodyEl = mkSvg('ellipse', { rx: (r * 1.32).toFixed(1), ry: (r * 0.85).toFixed(1), fill: 'var(--viz-red)', stroke: 'var(--viz-ink)', 'stroke-width': '0.85' });
            const dimple = mkSvg('ellipse', { rx: (r * 0.56).toFixed(1), ry: (r * 0.28).toFixed(1), fill: 'none', stroke: 'var(--viz-ink)', 'stroke-width': '0.7', opacity: '0.55' });
            g.append(bodyEl, dimple);
        } else if (type === 'wbc') {
            bodyEl = mkSvg('circle', { r: r.toFixed(1), fill: 'var(--viz-sky-top)', stroke: 'var(--viz-ink)', 'stroke-width': '1.2' });
            // Multi-lobed neutrophil nucleus
            const n1 = mkSvg('circle', { cx: (-r * 0.32).toFixed(1), cy: (-r * 0.1).toFixed(1), r: (r * 0.28).toFixed(1), fill: 'var(--viz-blue)', opacity: '0.85' });
            const n2 = mkSvg('circle', { cx: (r * 0.24).toFixed(1), cy: (-r * 0.22).toFixed(1), r: (r * 0.25).toFixed(1), fill: 'var(--viz-blue)', opacity: '0.85' });
            const n3 = mkSvg('circle', { cx: (r * 0.18).toFixed(1), cy: (r * 0.3).toFixed(1), r: (r * 0.24).toFixed(1), fill: 'var(--viz-blue)', opacity: '0.85' });
            const bridge = mkSvg('path', { d: `M${(-r * 0.2).toFixed(1)},${(-r * 0.1).toFixed(1)} Q0,${(-r * 0.2).toFixed(1)} ${(r * 0.2).toFixed(1)},${(-r * 0.15).toFixed(1)} L${(r * 0.15).toFixed(1)},${(r * 0.25).toFixed(1)}`, fill: 'none', stroke: 'var(--viz-blue)', 'stroke-width': '1.1', opacity: '0.8' });
            g.append(bodyEl, bridge, n1, n2, n3);
        } else {
            bodyEl = mkSvg('circle', { r: r.toFixed(1), fill: 'var(--viz-ochre)', stroke: 'var(--viz-ink)', 'stroke-width': '0.55', opacity: '0.78' });
            g.appendChild(bodyEl);
        }
        const x = Math.random() * 800;
        const y = 14 + Math.random() * 62;
        g.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
        bloodCellsGroup.appendChild(g);
        particles.push({ el: g, bodyEl, type, x, y, r, speedOffset: 0.8 + Math.random() * 0.45, leaked: false, opacity: 1 });
    }

    function updatePathogenOpacity() {
        if (!pathogens) return;
        const activeCount = Math.ceil(bacterialLoad * pathogens.children.length);
        const clearFactor = Math.max(0.12, 1 - phagocytosed / 12);
        Array.from(pathogens.children).forEach((b, i) => {
            b.setAttribute('opacity', i < activeCount ? clearFactor.toFixed(2) : '0.08');
        });
    }

    function updateCascade() {
        // Histamine cascade: mast cells respond to bacterial load/damage, blocked by antihistamine
        histamine = Math.max(0, bacterialLoad * (1 - antihistamine * 0.85));
        const pct = Math.round(histamine * 100);
        loadVal.textContent = `${Math.round(bacterialLoad * 100)}%`;
        antiVal.textContent = `${Math.round(antihistamine * 100)}%`;
        histVal.textContent = `${pct}%`;
        histBar.style.width = `${pct}%`;

        injurySite.setAttribute('opacity', bacterialLoad > 0.05 ? String(Math.min(1, 0.35 + bacterialLoad * 0.7)) : '0');
        updatePathogenOpacity();
        if (arterioleIndicator && arterioleText) {
            arterioleIndicator.setAttribute('opacity', histamine > 0.12 ? String(Math.min(1, 0.45 + histamine * 0.55)) : '0.35');
            arterioleText.textContent = histamine > 0.25 ? '小動脈擴張 → 微血管血流量↑' : '小動脈正常管徑 → 基準血流';
        }

        const stop1 = document.getElementById('vessel-stop-1');
        const stop2 = document.getElementById('vessel-stop-2');
        if (histamine > 0.25) {
            stop1.style.stopOpacity = highlighted === 'red' || highlighted === 'heat' ? '0.96' : '0.78';
            stop2.style.stopOpacity = '1';
        } else {
            stop1.style.stopOpacity = '0.45';
            stop2.style.stopOpacity = '0.58';
        }

        const branchInfo = {
            red: {
                t: '分支 A — 紅 (Redness)',
                d: `組織胺 ${pct}% 令小動脈平滑肌舒張，更多血液流入局部微血管網（微血管本身不主動舒張），使皮膚發紅。`
            },
            heat: {
                t: '分支 A — 熱 (Heat)',
                d: `小動脈舒張後血流量及流速上升，將深層體溫帶到傷口附近，造成局部發熱。`
            },
            swelling: {
                t: '分支 B — 腫 (Swelling)',
                d: `組織胺 ${pct}% 令微血管壁通透性上升，血漿蛋白及水分滲入組織間隙形成組織液，導致腫脹（亦助抗體與補體抵達）。`
            },
            pain: {
                t: '分支 B — 痛 (Pain)',
                d: `組織腫脹壓迫神經末梢，加上組織胺及發炎介質直接刺激痛覺感受器，引發疼痛警告。`
            }
        };

        if (highlighted && branchInfo[highlighted]) {
            stageTitle.textContent = branchInfo[highlighted].t;
            stageDesc.textContent = branchInfo[highlighted].d;
        } else if (bacterialLoad < 0.05) {
            stageTitle.textContent = '無感染／正常恆定狀態';
            stageDesc.textContent = '無細菌入侵或組織損傷，肥大細胞不釋放組織胺，血管維持正常管徑。';
        } else if (histamine < 0.2) {
            stageTitle.textContent = '抗組織胺抑制中';
            stageDesc.textContent = `抗組織胺藥阻斷了大部分受體（有效組織胺僅 ${pct}%），紅、熱、腫、痛均明顯減弱，但細菌仍需靠吞噬作用清除。`;
        } else {
            stageTitle.textContent = `發炎級聯啟動（組織胺 ${pct}%）`;
            stageDesc.textContent = '肥大細胞釋放組織胺，同步觸發 (A) 小動脈舒張（紅、熱）、(B) 微血管通透性上升（腫、痛）與 (C) 吞噬細胞穿出血管壁。';
        }

        const vasod = Math.round(histamine * 100);
        const perm = Math.round(Math.max(0, histamine - 0.1) / 0.9 * 100);
        const mechHtml =
            `<li>(A) 小動脈舒張度：<b>${vasod}%</b>（決定紅與熱）</li>` +
            `<li>(B) 微血管通透性：<b>${perm}%</b>（決定腫、痛與組織液滲出）</li>` +
            `<li>(C) 吞噬細胞穿壁 (Diapedesis) 已吞噬細菌：<b>${phagocytosed}</b></li>`;
        if (mechHtml !== lastMechHtml) {
            mechanismDesc.innerHTML = mechHtml;
            lastMechHtml = mechHtml;
        }
    }

    function animate(ts) {
        const rawDt = lastTs ? (ts - lastTs) / 1000 : 1 / 60;
        lastTs = ts || 0;
        const dt = Math.min(Math.max(rawDt, 0), 0.05);
        const scale = dt * 60;

        // Cap capillary dilation slightly so lumen stays clear of tissue label
        const targetWidth = 76 + histamine * 36;
        const flowSpeed = 1.6 + histamine * 3.8;
        const targetSwelling = Math.max(0, (histamine - 0.08) / 0.92);
        vesselWidth += (targetWidth - vesselWidth) * (1 - Math.pow(1 - 0.06, scale));
        swellingLevel += (targetSwelling - swellingLevel) * (1 - Math.pow(1 - 0.05, scale));

        const bulgeY = 50 - swellingLevel * 46;
        const now = Date.now() / 1000;
        skinSurface.setAttribute('d', `M 0 50 Q 400 ${bulgeY} 800 50`);
        skinLayerFill.setAttribute('d', `M 0 0 L 800 0 L 800 50 Q 400 ${bulgeY} 0 50 Z`);
        if (skinPatternFill) skinPatternFill.setAttribute('d', `M 0 0 L 800 0 L 800 50 Q 400 ${bulgeY} 0 50 Z`);
        tissueBg.setAttribute('d', `M 0 50 Q 400 ${bulgeY} 800 50 L 800 300 L 0 300 Z`);
        if (tissueHatch) tissueHatch.setAttribute('d', `M 0 50 Q 400 ${bulgeY} 800 50 L 800 300 L 0 300 Z`);
        swellingOverlay.setAttribute('d', `M 0 50 Q 400 ${bulgeY} 800 50 L 800 300 L 0 300 Z`);
        swellingOverlay.setAttribute('opacity', String(swellingLevel * (highlighted === 'swelling' ? 0.85 : 0.48)));

        // Glowing histamine diffusion aura pulsing from mast cells
        const auraPulse = 0.85 + Math.sin(now * 3.1) * 0.15;
        const auraOp = Math.max(0, (histamine - 0.04) * 0.82 * auraPulse);
        const auraR = (38 + histamine * 72) * auraPulse;
        [histAuraL, histAuraR].forEach(el => {
            if (!el) return;
            el.setAttribute('opacity', auraOp.toFixed(2));
            el.setAttribute('r', auraR.toFixed(1));
        });
        histGranules.forEach(g => {
            if (histamine < 0.08) {
                g.el.setAttribute('opacity', '0');
                return;
            }
            const t = (now * g.speed + g.phase) % 1;
            const dist = 16 + t * (55 + histamine * 42);
            g.el.setAttribute('cx', (g.sx + Math.cos(g.ang) * dist).toFixed(1));
            g.el.setAttribute('cy', (g.sy + Math.sin(g.ang) * dist).toFixed(1));
            g.el.setAttribute('opacity', (Math.sin(t * Math.PI) * histamine * 0.85).toFixed(2));
        });

        const lumenY = 50 - vesselWidth / 2;
        vesselLumen.setAttribute('height', vesselWidth);
        vesselLumen.setAttribute('y', lumenY);
        if (vesselSheen) vesselSheen.setAttribute('y', lumenY + 5);
        vesselWallTop.setAttribute('y', lumenY - 10);
        vesselWallBottom.setAttribute('y', lumenY + vesselWidth);

        // Highlight permeability gaps visually when swelling branch selected or histamine high
        vesselWallTop.setAttribute('stroke', highlighted === 'swelling' ? 'var(--viz-blue)' : 'var(--viz-ink)');
        vesselWallTop.setAttribute('stroke-width', highlighted === 'swelling' ? '2.2' : '1.1');
        vesselWallTop.setAttribute('stroke-dasharray', histamine > 0.25 ? '20 7' : 'none');
        if (gapGlow) {
            gapGlow.setAttribute('y', lumenY - 12);
            gapGlow.setAttribute('opacity', highlighted === 'swelling' ? '0.92' : (histamine > 0.25 ? (histamine * 0.5).toFixed(2) : '0'));
        }

        const canLeak = histamine > 0.2;
        particles.forEach(p => {
            if (p.leaked) {
                // Keep extravasated cells in tissue and let them gradually resolve instead of teleporting back
                if (histamine < 0.1) {
                    p.opacity = Math.max(0.22, p.opacity - 0.14 * dt);
                    p.el.setAttribute('opacity', p.opacity.toFixed(2));
                } else if (p.opacity < 1) {
                    p.opacity = Math.min(1, p.opacity + 0.5 * dt);
                    p.el.setAttribute('opacity', p.opacity.toFixed(2));
                }
                if (p.type === 'wbc') {
                    const dx = 400 - p.x;
                    const dy = -220 - p.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist > 14) {
                        const step = (0.7 + histamine * 0.8) * scale;
                        p.x += (dx / dist) * step;
                        p.y += (dy / dist) * step;
                    } else {
                        p.x += (Math.random() - 0.5) * 1.4 * scale;
                        p.y += (Math.random() - 0.5) * 1.4 * scale;
                        if (Math.random() < 0.015 * scale && bacterialLoad > 0.05 && histamine >= 0.1) {
                            phagocytosed++;
                            updateCascade();
                        }
                    }
                } else {
                    p.y = Math.max(-245, p.y - 0.35 * histamine * scale);
                    p.x += (Math.random() - 0.5) * 1.4 * scale;
                }
            } else {
                p.x += flowSpeed * p.speedOffset * scale;
                if (p.x > 800) {
                    p.x = -16;
                    p.y = lumenY + Math.random() * vesselWidth;
                }
                if (p.y < lumenY + 3) p.y = lumenY + 3;
                if (p.y > lumenY + vesselWidth - 3) p.y = lumenY + vesselWidth - 3;
                if (canLeak && (p.type === 'wbc' || p.type === 'plasma') && p.x > 300 && p.x < 500) {
                    const prob = (p.type === 'plasma' ? 0.012 : 0.008) * histamine * scale;
                    if (Math.random() < prob) p.leaked = true;
                }
            }
            // Sculpted diapedesis squeeze while phagocyte crosses capillary wall gap
            let sx = 1, sy = 1;
            if (p.type === 'wbc' && p.leaked && p.y > lumenY - 22 && p.y < lumenY + 12) {
                sx = 0.64;
                sy = 1.42;
            } else if (p.type === 'wbc' && p.leaked) {
                const wob = 1 + Math.sin(now * 5 + p.speedOffset * 10) * 0.08;
                sx = wob;
                sy = 1 / wob;
            }
            p.el.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${sx.toFixed(2)},${sy.toFixed(2)})`);
            if (p.type === 'rbc' && p.bodyEl) {
                p.bodyEl.setAttribute('fill', highlighted === 'heat' ? 'var(--viz-ochre)' : 'var(--viz-red)');
            }
        });

        const painActive = histamine > 0.3 || highlighted === 'pain';
        const painPulse = painActive && (highlighted === 'pain' || Math.floor(Date.now() / 240) % 2 === 0);
        if (painPulse) {
            nerve.setAttribute('stroke', 'var(--viz-red)');
            nerve.setAttribute('stroke-width', highlighted === 'pain' ? '4.5' : '3.6');
            [nerveBranch1, nerveBranch2].forEach(b => b && b.setAttribute('stroke', 'var(--viz-red)'));
            nerveEnding.setAttribute('fill', 'var(--viz-red)');
            nerveEnding.setAttribute('opacity', '1');
            nerveEnding.removeAttribute('filter');
            if (nerveEndingHalo) {
                nerveEndingHalo.setAttribute('opacity', highlighted === 'pain' ? '0.95' : '0.68');
                nerveEndingHalo.setAttribute('r', (13 + Math.sin(now * 9) * 4).toFixed(1));
            }
        } else {
            nerve.setAttribute('stroke', 'var(--viz-ochre)');
            nerve.setAttribute('stroke-width', '3.2');
            [nerveBranch1, nerveBranch2].forEach(b => b && b.setAttribute('stroke', 'var(--viz-ochre)'));
            nerveEnding.setAttribute('fill', 'var(--viz-ochre)');
            nerveEnding.setAttribute('opacity', '0.88');
            nerveEnding.removeAttribute('filter');
            if (nerveEndingHalo) nerveEndingHalo.setAttribute('opacity', '0');
        }

        requestAnimationFrame(animate);
    }

    loadSlider.addEventListener('input', () => {
        bacterialLoad = Number(loadSlider.value) / 100;
        phagocytosed = 0;
        updateCascade();
    });
    antiSlider.addEventListener('input', () => {
        antihistamine = Number(antiSlider.value) / 100;
        updateCascade();
    });
    buttons.forEach(btn => {
        btn.addEventListener('click', () => {
            const eff = btn.dataset.effect;
            highlighted = highlighted === eff ? null : eff;
            buttons.forEach(b => b.classList.toggle('active', b.dataset.effect === highlighted));
            updateCascade();
        });
    });
    resetBtn.addEventListener('click', () => {
        bacterialLoad = 0.6;
        antihistamine = 0;
        phagocytosed = 0;
        highlighted = null;
        loadSlider.value = '60';
        antiSlider.value = '0';
        const lumenY = 50 - vesselWidth / 2;
        particles.forEach(p => {
            p.leaked = false;
            p.opacity = 1;
            p.el.setAttribute('opacity', '1');
            p.y = lumenY + 4 + Math.random() * Math.max(8, vesselWidth - 8);
        });
        buttons.forEach(b => b.classList.remove('active'));
        updateCascade();
    });

    initTissueCells();
    initHistamineGranules();
    initParticles();
    updateCascade();
    requestAnimationFrame(animate);
});
