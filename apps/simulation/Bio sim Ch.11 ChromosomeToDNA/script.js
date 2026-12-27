// --- 基本設定 ---
let scene, camera, renderer, controls;
let container, infoLevelText, loadingElement;

// --- 統一的數據模型 ---
const dnaStructure = {
    chromosome: {
        curve: null,      // 染色體的主曲線
        length: 50,       // 染色體長度
        group: null       // Three.js組對象
    },
    nucleosomes: {
        count: 13,         // 核小體數量（間隔 > 3.2，避免重疊）
        positions: [],    // 核小體局部位置數組
        items: [],        // 核小體 Group 參考（用於 getWorldPosition）
        group: null       // Three.js組對象
    },
    dna: {
        positions: [],    // DNA雙螺旋在各核小體位置的映射
        group: null       // Three.js組對象
    }
};

// --- 狀態變數 ---
let currentLevel = 'chromosome'; // 'chromosome', 'nucleosome', 'dna'
const zoomThresholds = {
    toNucleosome: 15, // 從染色體縮放到此距離時，切換到核小體
    toDna: 3,         // 從核小體縮放到此距離時，切換到 DNA
};
let isTransitioning = false; // 防止過渡動畫期間觸發新的過渡

// --- E-Ink Engraving 3-step toon gradient + theme-synced outlines ---
const toonData = new Uint8Array([148,148,148,255, 212,212,212,255, 255,255,255,255]);
const toonGrad = new THREE.DataTexture(toonData, 3, 1, THREE.RGBAFormat);
toonGrad.minFilter = toonGrad.magFilter = THREE.NearestFilter;
toonGrad.generateMipmaps = false;
toonGrad.needsUpdate = true;

const isDarkTheme = () => document.documentElement.classList.contains('dark');
const getInkHex = () => isDarkTheme() ? 0xf5f3ea : 0x20211e;
const outlineMats = [];
const inkSwapMats = [];
const textSprites = [];

function makeOutlineMat() {
    const mat = new THREE.MeshBasicMaterial({ color: getInkHex(), side: THREE.BackSide });
    outlineMats.push(mat);
    return mat;
}
function addHull(parent, geo, mat, sx = 1.05, sy = sx, sz = sx) {
    const hull = new THREE.Mesh(geo, mat);
    hull.scale.set(sx, sy, sz);
    hull.userData.isOutline = true;
    parent.add(hull);
    return hull;
}
function toonMat(color) {
    return new THREE.MeshToonMaterial({ color, gradientMap: toonGrad });
}
function syncTheme() {
    const dark = isDarkTheme();
    const bgHex = dark ? 0x20211e : 0xf5f3ea;
    const inkHex = dark ? 0xf5f3ea : 0x20211e;
    if (scene) {
        scene.background = new THREE.Color(bgHex);
        if (scene.fog) scene.fog.color.setHex(bgHex);
    }
    outlineMats.forEach(m => m.color.setHex(inkHex));
    inkSwapMats.forEach(m => m.color.setHex(inkHex));
    textSprites.forEach(sp => drawTextSpriteCanvas(sp.userData.canvas, sp.userData.text, sp.userData.accent));
}

// --- 初始化 ---
function init() {
    container = document.getElementById('container');
    infoLevelText = document.getElementById('level-text');
    loadingElement = document.getElementById('loading');

    // 場景（E-Ink 紙張／炭黑紙背景 + 輕微同色霧化）
    scene = new THREE.Scene();
    const bgHex = isDarkTheme() ? 0x20211e : 0xf5f3ea;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.0055);

    // 相機（依 #container 實際尺寸計算，避免頂欄 38px 裁切）
    const sz = getContainerSize();
    camera = new THREE.PerspectiveCamera(75, sz.w / sz.h, 0.1, 1000);
    camera.position.z = 50; // 初始相機距離

    // 渲染器（Retina DPR + NoToneMapping 保持精確 E-Ink 印刷色階）
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(sz.w, sz.h);
    renderer.toneMapping = THREE.NoToneMapping;
    container.appendChild(renderer.domElement);

    // 中性平行光＋環境光（移除霓虹冷色輪廓光）
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.65);
    keyLight.position.set(14, 22, 18);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.25);
    fillLight.position.set(-14, -10, -14);
    scene.add(fillLight);

    // 控制器
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; // 啟用阻尼效果，讓旋轉更平滑
    controls.dampingFactor = 0.1;
    controls.screenSpacePanning = true; // 螢幕空間平移（右鍵/雙指）
    controls.minDistance = 0.5; // 最小縮放距離
    controls.maxDistance = 100; // 最大縮放距離
    controls.target.set(0, 0, 0); // 控制器對準場景中心

    // --- 創建模型 ---
    createChromosome();
    createNucleosomes();
    createDNA();
    syncTheme();
    new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    // 初始隱藏非染色體層級
    dnaStructure.nucleosomes.group.visible = false;
    dnaStructure.dna.group.visible = false;

    // --- 事件監聽 ---
    window.addEventListener('resize', onWindowResize, false);
    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(onWindowResize).observe(container);
    }
    controls.addEventListener('change', onControlsChange); // 監聽控制器變化 (包含縮放)

    // --- 隱藏載入提示 ---
    loadingElement.style.display = 'none';

    // --- 初始界面更新 ---
    updateInfo();

    // --- 開始動畫循環 ---
    animate();
}

// --- 創建高解析銳角紙本精靈標籤 (5' / 3' / 着絲點 / 端粒) ---
function drawTextSpriteCanvas(c, text, accent) {
    const dark = isDarkTheme();
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = dark ? '#20211e' : '#f5f3ea';
    g.fillRect(10, 12, c.width - 20, c.height - 24);
    g.lineWidth = 6;
    g.strokeStyle = accent || (dark ? '#f5f3ea' : '#20211e');
    g.strokeRect(10, 12, c.width - 20, c.height - 24);
    g.font = 'bold 64px "Public Sans", "Noto Sans TC", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = dark ? '#f5f3ea' : '#20211e';
    g.fillText(text, c.width / 2, c.height / 2 + 2);
    if (c._tex) c._tex.needsUpdate = true;
}

function createTextSprite(text, accent) {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 128;
    const tex = new THREE.CanvasTexture(c);
    c._tex = tex;
    drawTextSpriteCanvas(c, text, accent);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.75, 0.30, 1);
    sp.userData = { canvas: c, text, accent };
    textSprites.push(sp);
    return sp;
}

// --- 創建中期染色體 (兩條姊妹染色單體 + 着絲點 + 端粒) ---
function createChromosome() {
    dnaStructure.chromosome.group = new THREE.Group();
    const outlineMat = makeOutlineMat();

    const chromatidMatA = toonMat(0xd8d5c8);
    const chromatidMatB = toonMat(0xcbc8ba);
    const centromereMat = toonMat(0x2b5c78);
    const telomereMat = toonMat(0xb5453a);
    const telCapGeo = new THREE.SphereGeometry(1.82, 24, 24);

    const height = dnaStructure.chromosome.length; // 50
    const halfH = height * 0.42;

    const makeChromatid = (sideSign, mat) => {
        const pts = [];
        for (let i = 0; i <= 40; i++) {
            const t = i / 40;
            const y = (t - 0.5) * halfH * 2;
            const norm = Math.abs(y) / halfH;
            const x = sideSign * (1.2 + Math.pow(norm, 1.35) * 6.5);
            const z = sideSign * Math.sin(t * Math.PI * 2) * 0.45;
            pts.push(new THREE.Vector3(x, y, z));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 1.65, 20, false), mat);
        tube.add(Object.assign(new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 1.75, 20, false), outlineMat), { userData: { isOutline: true } }));
        dnaStructure.chromosome.group.add(tube);

        [pts[0], pts[pts.length - 1]].forEach(tip => {
            const cap = new THREE.Mesh(telCapGeo, telomereMat);
            cap.position.copy(tip);
            addHull(cap, telCapGeo, outlineMat, 1.055);
            dnaStructure.chromosome.group.add(cap);
        });
        return curve;
    };

    const curveA = makeChromatid(-1, chromatidMatA);
    makeChromatid(1, chromatidMatB);
    dnaStructure.chromosome.curve = curveA;

    const cenGeo = new THREE.TorusGeometry(2.0, 0.72, 20, 40);
    const cenMesh = new THREE.Mesh(cenGeo, centromereMat);
    cenMesh.rotation.y = Math.PI / 2;
    cenMesh.add(Object.assign(new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.80, 20, 40), outlineMat), { userData: { isOutline: true } }));
    dnaStructure.chromosome.group.add(cenMesh);

    const lblCen = createTextSprite('着絲點', '#2b5c78');
    lblCen.scale.set(9.5, 3.8, 1);
    lblCen.position.set(0, -1.5, 4.2);
    dnaStructure.chromosome.group.add(lblCen);

    const lblTel = createTextSprite('端粒', '#b5453a');
    lblTel.scale.set(8.0, 3.2, 1);
    lblTel.position.set(9.2, halfH, 2.0);
    dnaStructure.chromosome.group.add(lblTel);

    scene.add(dnaStructure.chromosome.group);
}

// --- 創建核小體 (組蛋白八聚體 8 個亞基 + 連接組蛋白 H1 + 左手超螺旋環繞 ~1.65 圈 / ~147 bp) ---
function createNucleosomes() {
    dnaStructure.nucleosomes.group = new THREE.Group();
    dnaStructure.nucleosomes.positions = [];
    dnaStructure.nucleosomes.items = [];
    const outlineMat = makeOutlineMat();

    const histoneMats = [0xe6e4da, 0xd8d5c8, 0x9c9b92, 0xcbc8ba].map(toonMat); // H2A, H2B, H3, H4 各兩份
    const h1Mat = toonMat(0x2b5c78);
    const dnaMaterial = toonMat(0xb5453a);
    const subunitGeo = new THREE.SphereGeometry(0.46, 18, 16);
    const h1Geo = new THREE.CylinderGeometry(0.24, 0.24, 1.05, 14);

    const dnaPoints = [];
    const nucleosomeCount = dnaStructure.nucleosomes.count;
    const radius = 1.32;
    const endAngle = Math.PI * 2 * 1.65;
    const dyadAngle = Math.atan2(Math.sin(endAngle), 1 + Math.cos(endAngle));
    let prevExitPt = null;

    for (let i = 0; i < nucleosomeCount; i++) {
        const nucleosome = new THREE.Group();
        const t = i / (nucleosomeCount - 1);
        const basePosition = dnaStructure.chromosome.curve.getPoint(t);
        dnaStructure.nucleosomes.positions.push(basePosition.clone());

        // 8 個組蛋白亞基 (2 層 × 4 個) 構成八聚體核心
        for (let layer = 0; layer < 2; layer++) {
            const yOff = layer === 0 ? -0.34 : 0.34;
            for (let k = 0; k < 4; k++) {
                const ang = (k / 4) * Math.PI * 2 + layer * (Math.PI / 4);
                const sub = new THREE.Mesh(subunitGeo, histoneMats[k]);
                sub.position.set(Math.cos(ang) * 0.48, yOff, Math.sin(ang) * 0.48);
                addHull(sub, subunitGeo, outlineMat, 1.06);
                nucleosome.add(sub);
            }
        }
        // 連接組蛋白 H1 鎖定於 DNA 進出雙端 (dyad) 處
        const h1 = new THREE.Mesh(h1Geo, h1Mat);
        h1.position.set(Math.cos(dyadAngle) * 1.12, 0, Math.sin(dyadAngle) * 1.12);
        h1.rotation.y = -dyadAngle;
        addHull(h1, h1Geo, outlineMat, 1.12, 1.03, 1.12);
        nucleosome.add(h1);

        const wrappingPoints = 18;
        const entryPt = new THREE.Vector3(basePosition.x + radius, basePosition.y - 0.45, basePosition.z);
        if (prevExitPt) {
            for (let s = 1; s < 5; s++) {
                dnaPoints.push(new THREE.Vector3().lerpVectors(prevExitPt, entryPt, s / 5));
            }
        }
        for (let j = 0; j < wrappingPoints; j++) {
            const frac = j / (wrappingPoints - 1);
            const angle = frac * endAngle;
            const heightOffset = frac * 0.9 - 0.45;
            // Three.js 右手座標系：y 遞增配 +Math.sin(θ) 為左手超螺旋（約 1.65 圈 / ~147 bp）
            const pt = new THREE.Vector3(
                basePosition.x + Math.cos(angle) * radius,
                basePosition.y + heightOffset,
                basePosition.z + Math.sin(angle) * radius
            );
            dnaPoints.push(pt);
            if (j === wrappingPoints - 1) prevExitPt = pt.clone();
        }

        nucleosome.position.copy(basePosition);
        dnaStructure.nucleosomes.items.push(nucleosome);
        dnaStructure.nucleosomes.group.add(nucleosome);
    }

    const dnaCurve = new THREE.CatmullRomCurve3(dnaPoints);
    const dnaTube = new THREE.Mesh(new THREE.TubeGeometry(dnaCurve, 420, 0.14, 12, false), dnaMaterial);
    dnaTube.add(Object.assign(new THREE.Mesh(new THREE.TubeGeometry(dnaCurve, 420, 0.168, 12, false), outlineMat), { userData: { isOutline: true } }));
    dnaStructure.nucleosomes.group.add(dnaTube);
    scene.add(dnaStructure.nucleosomes.group);
}

// --- 創建右手 B-DNA 雙股螺旋（具大溝/小溝、A–T/G–C 配色與 5'/3' 標籤） ---
function createDNA() {
    dnaStructure.dna.group = new THREE.Group();
    const outlineMat = makeOutlineMat();

    const strandMaterial1 = toonMat(0xb5453a);
    const strandMaterial2 = toonMat(0x2b5c78);

    const BASE_COLORS = { A: 0xb5453a, T: 0x9a6b16, G: 0x356e4d, C: 0x2b5c78 };
    const baseMaterials = {};
    Object.keys(BASE_COLORS).forEach(b => {
        baseMaterials[b] = toonMat(BASE_COLORS[b]);
    });
    const COMP = { A: 'T', T: 'A', G: 'C', C: 'G' };
    const HBONDS = { A: 2, T: 2, G: 3, C: 3 };
    const seq = ['A','T','G','C','C','G','T','A','G','A','C','T','A','G','C','T','G','C','A','T','C','G','T','A','A','G','C','T'];

    // B-DNA 比例：直徑 2 nm / 螺距 3.4 nm（ratio ≈ 1.70）、約 10.5 bp/圈 (28 bp / 2.67 圈 ≈ 10.49)
    const radius = 0.58;
    const turns = 2.67;
    const height = turns * 1.7 * (radius * 2); // ~5.26
    const segments = 60;
    const tubeRadius = 0.082;
    const baseRadius = 0.04;
    // 約 140° (2.44 rad) 相位差以清楚區分大溝 (major groove) 與小溝 (minor groove)
    const STRAND_OFFSET = 2.44;

    const points1 = [];
    const points2 = [];
    const basePositions = [];
    const totalSteps = Math.round(segments * turns);
    const bpIndices = new Map();
    seq.forEach((b, k) => bpIndices.set(Math.round((k / (seq.length - 1)) * totalSteps), b));

    for (let i = 0; i <= totalSteps; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const y = (i / totalSteps) * height - height / 2;

        // Three.js 為右手座標系：使用 -Math.sin(θ) 繪製真實的右手 B-DNA 雙螺旋
        const x1 = Math.cos(angle) * radius;
        const z1 = -Math.sin(angle) * radius;
        points1.push(new THREE.Vector3(x1, y, z1));

        const x2 = Math.cos(angle + STRAND_OFFSET) * radius;
        const z2 = -Math.sin(angle + STRAND_OFFSET) * radius;
        points2.push(new THREE.Vector3(x2, y, z2));

        if (bpIndices.has(i)) {
            basePositions.push({
                p1: new THREE.Vector3(x1, y, z1),
                p2: new THREE.Vector3(x2, y, z2),
                b1: bpIndices.get(i)
            });
        }
    }

    const curve1 = new THREE.CatmullRomCurve3(points1);
    const curve2 = new THREE.CatmullRomCurve3(points2);
    const s1 = new THREE.Mesh(new THREE.TubeGeometry(curve1, totalSteps, tubeRadius, 14, false), strandMaterial1);
    s1.add(Object.assign(new THREE.Mesh(new THREE.TubeGeometry(curve1, totalSteps, tubeRadius * 1.18, 14, false), outlineMat), { userData: { isOutline: true } }));
    const s2 = new THREE.Mesh(new THREE.TubeGeometry(curve2, totalSteps, tubeRadius, 14, false), strandMaterial2);
    s2.add(Object.assign(new THREE.Mesh(new THREE.TubeGeometry(curve2, totalSteps, tubeRadius * 1.18, 14, false), outlineMat), { userData: { isOutline: true } }));
    dnaStructure.dna.group.add(s1, s2);

    const hBondMat = new THREE.MeshBasicMaterial({ color: getInkHex() });
    inkSwapMats.push(hBondMat);
    const hBeadGeo = new THREE.SphereGeometry(0.022, 10, 10);

    basePositions.forEach(pos => {
        const b1 = pos.b1;
        const b2 = COMP[b1];
        const vec = new THREE.Vector3().subVectors(pos.p2, pos.p1);
        const totalLen = vec.length();
        const dir = vec.clone().normalize();
        const halfLen = totalLen * 0.42;

        const baseGeo = new THREE.CylinderGeometry(baseRadius, baseRadius, halfLen, 12);
        const m1 = new THREE.Mesh(baseGeo, baseMaterials[b1]);
        m1.position.copy(pos.p1).addScaledVector(dir, halfLen * 0.5);
        m1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        addHull(m1, baseGeo, outlineMat, 1.24, 1.0, 1.24);
        dnaStructure.dna.group.add(m1);

        const m2 = new THREE.Mesh(baseGeo, baseMaterials[b2]);
        m2.position.copy(pos.p2).addScaledVector(dir, -halfLen * 0.5);
        m2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        addHull(m2, baseGeo, outlineMat, 1.24, 1.0, 1.24);
        dnaStructure.dna.group.add(m2);

        // 氫鍵：A–T 兩條，G–C 三條（與鹼基對共平面排列）
        const nBonds = HBONDS[b1];
        const mid = pos.p1.clone().addScaledVector(dir, totalLen * 0.5);
        const perp = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
        for (let k = 0; k < nBonds; k++) {
            const off = (k - (nBonds - 1) / 2) * 0.055;
            const bead = new THREE.Mesh(hBeadGeo, hBondMat);
            bead.position.copy(mid).addScaledVector(perp, off);
            dnaStructure.dna.group.add(bead);
        }
    });

    const l5a = createTextSprite("5'", '#b5453a');
    l5a.position.copy(points1[points1.length - 1]).add(new THREE.Vector3(0.32, 0.35, 0));
    const l3a = createTextSprite("3'", '#b5453a');
    l3a.position.copy(points1[0]).add(new THREE.Vector3(0.32, -0.35, 0));
    const l3b = createTextSprite("3'", '#2b5c78');
    l3b.position.copy(points2[points2.length - 1]).add(new THREE.Vector3(-0.32, 0.35, 0));
    const l5b = createTextSprite("5'", '#2b5c78');
    l5b.position.copy(points2[0]).add(new THREE.Vector3(-0.32, -0.35, 0));
    dnaStructure.dna.group.add(l5a, l3a, l3b, l5b);

    dnaStructure.dna.positions = [{
        nucleosomeIndex: 0,
        position: new THREE.Vector3(0, 0, 0),
        segment: dnaStructure.dna.group
    }];

    scene.add(dnaStructure.dna.group);
}

// --- 處理縮放和層級切換 ---
function onControlsChange() {
    if (isTransitioning) return; // 如果正在過渡，則不進行檢查

    const distance = camera.position.distanceTo(controls.target);
    // console.log("Distance:", distance); // 調試用

    // --- 判斷縮放方向和層級 ---

    // Zoom In
    if (distance < zoomThresholds.toNucleosome && currentLevel === 'chromosome') {
        // 找到染色體上最接近目標點的位置
        const targetPoint = findClosestPointOnChromosome(controls.target);
        transitionToLevel('nucleosome', targetPoint);
    } else if (distance < zoomThresholds.toDna && currentLevel === 'nucleosome') {
        // 找到最接近目標點的核小體
        const closestNucleosome = findClosestNucleosome(controls.target);
        transitionToLevel('dna', closestNucleosome.position);
    }
    // Zoom Out
    else if (distance > zoomThresholds.toNucleosome && currentLevel === 'nucleosome') {
        transitionToLevel('chromosome', new THREE.Vector3(0, 0, 0));
    } else if (distance > zoomThresholds.toDna && currentLevel === 'dna') {
        // 找到對應DNA片段的核小體位置
        const nucleosomePosition = findNucleosomeForDNA(controls.target);
        transitionToLevel('nucleosome', nucleosomePosition);
    }
}

// 找到染色體曲線上最接近目標點的位置
function findClosestPointOnChromosome(targetPoint) {
    // 用於搜索曲線上最接近點的分段數
    const divisions = 100;
    let closestPoint = null;
    let minDistance = Infinity;
    
    // 沿曲線搜索最接近的點
    for (let i = 0; i <= divisions; i++) {
        const t = i / divisions;
        const pointOnCurve = dnaStructure.chromosome.curve.getPoint(t);
        const distance = pointOnCurve.distanceTo(targetPoint);
        
        if (distance < minDistance) {
            minDistance = distance;
            closestPoint = pointOnCurve;
        }
    }
    
    return closestPoint || new THREE.Vector3(0, 0, 0);
}

// 找到最接近目標點的核小體（以旋轉後的世界座標計算）
function findClosestNucleosome(targetPoint) {
    dnaStructure.nucleosomes.group.updateMatrixWorld(true);
    let closestIndex = 0;
    let minDistance = Infinity;
    const tmp = new THREE.Vector3();
    const bestPos = new THREE.Vector3();

    dnaStructure.nucleosomes.items.forEach((item, index) => {
        item.getWorldPosition(tmp);
        const distance = tmp.distanceTo(targetPoint);
        if (distance < minDistance) {
            minDistance = distance;
            closestIndex = index;
            bestPos.copy(tmp);
        }
    });

    return { index: closestIndex, position: bestPos };
}

// 找到對應DNA片段的核小體世界座標
function findNucleosomeForDNA(targetPoint) {
    return findClosestNucleosome(targetPoint).position;
}

// --- 層級切換動畫 ---
function transitionToLevel(targetLevel, targetPoint) {
    if (isTransitioning || currentLevel === targetLevel) return;
    isTransitioning = true;
    console.log(`Transitioning from ${currentLevel} to ${targetLevel}`);

    const duration = 1.0; // 動畫持續時間 (秒)
    let targetGroupToShow, targetGroupToHide;
    let zoomLevel;
    let targetControlsTarget = targetPoint.clone(); // 新的觀察目標點

    // 確定要顯示/隱藏的群組和目標相機位置/縮放級別
    if (targetLevel === 'nucleosome') {
        targetGroupToShow = dnaStructure.nucleosomes.group;
        if (currentLevel === 'chromosome') {
            targetGroupToHide = dnaStructure.chromosome.group;
            zoomLevel = (zoomThresholds.toNucleosome + zoomThresholds.toDna) / 2; // 設置到核小體層級的典型距離
        } else { // 從 DNA 返回
            targetGroupToHide = dnaStructure.dna.group;
            zoomLevel = (zoomThresholds.toNucleosome + zoomThresholds.toDna) / 2;
        }
    } else if (targetLevel === 'dna') {
        targetGroupToShow = dnaStructure.dna.group;
        targetGroupToHide = dnaStructure.nucleosomes.group;
        zoomLevel = zoomThresholds.toDna / 2; // 设置到DNA层级的典型距离
        
        // 找到最接近的核小体作为DNA的目标位置
        const closestNucleosome = findClosestNucleosome(targetPoint);
        
        // 将DNA定位到该核小体位置
        dnaStructure.dna.group.position.copy(closestNucleosome.position);
        targetControlsTarget = closestNucleosome.position.clone();
    } else { // targetLevel === 'chromosome'
        targetGroupToShow = dnaStructure.chromosome.group;
        targetGroupToHide = currentLevel === 'nucleosome' ? 
                           dnaStructure.nucleosomes.group : 
                           dnaStructure.dna.group;
        targetControlsTarget = new THREE.Vector3(0, 0, 0);
        zoomLevel = (zoomThresholds.toNucleosome + controls.maxDistance) / 3; // 設置到染色體層級的典型距離
    }

    // 計算目標相機位置：保持當前方向，但調整距離
    const cameraDirection = camera.position.clone().sub(controls.target).normalize();
    const targetCameraPosition = targetControlsTarget.clone().add(cameraDirection.multiplyScalar(zoomLevel));

    // 確保目標群組可見以進行淡入
    targetGroupToShow.visible = true;
    prepareGroupForTransition(targetGroupToShow, 0); // 初始透明度為0
    prepareGroupForTransition(targetGroupToHide, 1); // 初始透明度為1

    // 使用 GSAP 創建動畫
    gsap.timeline({
        onComplete: () => {
            currentLevel = targetLevel;
            targetGroupToHide.visible = false; // 動畫結束後徹底隱藏舊群組
            isTransitioning = false;
            updateInfo();
            refreshNavigation();
            console.log(`Transition complete. Current level: ${currentLevel}`);
            // 恢復不透明狀態避免 WebGL alpha 排序閃爍
            restoreGroupOpacity(targetGroupToShow);
            restoreGroupOpacity(targetGroupToHide);
        }
    })
    .to(camera.position, { // 相機位置動畫
        x: targetCameraPosition.x,
        y: targetCameraPosition.y,
        z: targetCameraPosition.z,
        duration: duration,
        ease: "power2.inOut"
    }, 0)
    .to(controls.target, { // 控制器目標點動畫
        x: targetControlsTarget.x,
        y: targetControlsTarget.y,
        z: targetControlsTarget.z,
        duration: duration,
        ease: "power2.inOut",
        onUpdate: () => controls.update() // 持續更新控制器
    }, 0)
    .to({}, { // 群組淡出動畫
        duration: duration * 0.5,
        onUpdate: function() {
            const progress = this.progress();
            updateGroupOpacity(targetGroupToHide, 1 - progress);
        },
        ease: "power1.in"
    }, 0)
    .to({}, { // 群組淡入動畫
        duration: duration * 0.7,
        delay: duration * 0.3,
        onUpdate: function() {
            const progress = this.progress();
            updateGroupOpacity(targetGroupToShow, progress);
        },
        ease: "power1.out"
    }, 0);
}

// 準備群組進行透明度過渡（含文字精靈）
function prepareGroupForTransition(group, initialOpacity) {
    group.traverse(child => {
        if ((child.isMesh || child.isSprite) && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach(mat => {
                if (!mat.transparent) {
                    mat.transparent = true;
                    mat.needsUpdate = true;
                }
                mat.opacity = initialOpacity;
            });
        }
    });
}

// 動畫結束後關閉一般網格的 transparent，避免排序錯誤（保留 Sprite 透明通道）
function restoreGroupOpacity(group) {
    group.traverse(child => {
        if ((child.isMesh || child.isSprite) && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach(mat => {
                mat.opacity = 1;
                if (!child.isSprite && mat.transparent) {
                    mat.transparent = false;
                    mat.needsUpdate = true;
                }
            });
        }
    });
}

// 更新群組透明度（含文字精靈）
function updateGroupOpacity(group, opacity) {
    group.traverse(child => {
        if ((child.isMesh || child.isSprite) && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach(mat => { mat.opacity = opacity; });
        }
    });
}

// --- 更新介面訊息 ---
function updateInfo() {
    let levelName = '';
    switch (currentLevel) {
        case 'chromosome': levelName = '染色體 (Chromosome)'; break;
        case 'nucleosome': levelName = '核小體 (Nucleosome)'; break;
        case 'dna': levelName = 'DNA 雙股螺旋'; break;
    }
    infoLevelText.textContent = levelName;
}

// --- 容器尺寸與視窗調整 ---
function getContainerSize() {
    return {
        w: Math.max(1, container.clientWidth || window.innerWidth),
        h: Math.max(1, container.clientHeight || window.innerHeight)
    };
}

function onWindowResize() {
    const { w, h } = getContainerSize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
}

// --- 動畫循環 ---
function animate() {
    requestAnimationFrame(animate);

    // 更新控制器 (如果啟用了阻尼，這一步是必須的)
    if (controls.enabled) {
        controls.update();
    }

    // 添加模型的自旋轉等動畫，根據當前層級選擇性地應用
    if (currentLevel === 'nucleosome' && dnaStructure.nucleosomes.group.visible) {
        dnaStructure.nucleosomes.group.rotation.y += 0.002;
        dnaStructure.nucleosomes.group.rotation.x += 0.001;
    }
    
    if (currentLevel === 'dna' && dnaStructure.dna.group.visible) {
        dnaStructure.dna.group.rotation.y += 0.003;
    }

    renderer.render(scene, camera);
}

// --- 啟動 ---
init();
let desiredLevel=null
function refreshNavigation(){
 document.querySelectorAll('[data-zoom]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.zoom===currentLevel)))
 if(!desiredLevel||isTransitioning)return
 if(desiredLevel===currentLevel){desiredLevel=null;return}
 if(currentLevel==='chromosome')transitionToLevel('nucleosome',findClosestPointOnChromosome(controls.target))
 else if(currentLevel==='dna')transitionToLevel('nucleosome',findNucleosomeForDNA(controls.target))
 else if(desiredLevel==='dna')transitionToLevel('dna',findClosestNucleosome(controls.target).position)
 else transitionToLevel('chromosome',new THREE.Vector3(0,0,0))
}
document.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>{desiredLevel=b.dataset.zoom;refreshNavigation()})
const packToggle=document.getElementById('pack-toggle'),packCard=document.getElementById('pack-card');
if(packToggle&&packCard){
 const syncPack=()=>{const collapsed=window.innerWidth<=640;packCard.classList.toggle('collapsed',collapsed);packToggle.setAttribute('aria-expanded',String(!collapsed));};
 syncPack();
 packToggle.onclick=()=>{const c=packCard.classList.toggle('collapsed');packToggle.setAttribute('aria-expanded',String(!c));};
}
refreshNavigation()
