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

// --- 初始化 ---
function init() {
    container = document.getElementById('container');
    infoLevelText = document.getElementById('level-text');
    loadingElement = document.getElementById('loading');

    // 場景（深藍黑分子攝影棚背景 + 輕微深度霧化）
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1222);
    scene.fog = new THREE.FogExp2(0x0b1222, 0.0065);

    // 相機（依 #container 實際尺寸計算，避免頂欄 38px 裁切）
    const sz = getContainerSize();
    camera = new THREE.PerspectiveCamera(75, sz.w / sz.h, 0.1, 1000);
    camera.position.z = 50; // 初始相機距離

    // 渲染器（Retina DPR + ACESFilmic 色調映射 + sRGB 色彩空間安全相容）
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(sz.w, sz.h);
    if ('ACESFilmicToneMapping' in THREE) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
    }
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
        renderer.outputEncoding = THREE.sRGBEncoding;
    }
    container.appendChild(renderer.domElement);

    // 三點分子攝影棚光源（柔和半球補光 + 暖白主光 + 冷青輪廓光）
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.68);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    keyLight.position.set(14, 22, 18);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-16, 10, -18);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.35);
    fillLight.position.set(-10, -14, 12);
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

// --- 創建高解析文字精靈標籤 (5' / 3' 等) ---
function createTextSprite(text, color) {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 128;
    const g = c.getContext('2d');
    g.font = 'bold 72px "Noto Sans TC", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(2, 6, 23, 0.85)';
    g.shadowBlur = 10;
    g.fillStyle = color;
    g.fillText(text, 160, 64);
    const tex = new THREE.CanvasTexture(c);
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.75, 0.30, 1);
    return sp;
}

// --- 創建中期染色體 (兩條姊妹染色單體 + 着絲點 + 端粒) ---
function createChromosome() {
    dnaStructure.chromosome.group = new THREE.Group();

    const chromatidMatA = new THREE.MeshPhysicalMaterial({
        color: 0x3b82f6, emissive: 0x172554, emissiveIntensity: 0.24,
        roughness: 0.3, metalness: 0.14, clearcoat: 0.38, clearcoatRoughness: 0.24
    });
    const chromatidMatB = new THREE.MeshPhysicalMaterial({
        color: 0x60a5fa, emissive: 0x1e3a8a, emissiveIntensity: 0.24,
        roughness: 0.3, metalness: 0.14, clearcoat: 0.38, clearcoatRoughness: 0.24
    });
    const centromereMat = new THREE.MeshPhysicalMaterial({
        color: 0xa78bfa, emissive: 0x5b21b6, emissiveIntensity: 0.34,
        roughness: 0.24, metalness: 0.28, clearcoat: 0.55, clearcoatRoughness: 0.18
    });
    const telomereMat = new THREE.MeshPhysicalMaterial({
        color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.34,
        roughness: 0.26, metalness: 0.18, clearcoat: 0.48, clearcoatRoughness: 0.2
    });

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
        const tubeGeo = new THREE.TubeGeometry(curve, 72, 1.65, 20, false);
        dnaStructure.chromosome.group.add(new THREE.Mesh(tubeGeo, mat));

        [pts[0], pts[pts.length - 1]].forEach(tip => {
            const cap = new THREE.Mesh(new THREE.SphereGeometry(1.82, 24, 24), telomereMat);
            cap.position.copy(tip);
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
    dnaStructure.chromosome.group.add(cenMesh);

    const lblCen = createTextSprite('着絲點', '#ddd6fe');
    lblCen.scale.set(9.5, 3.8, 1);
    lblCen.position.set(0, -1.5, 4.2);
    dnaStructure.chromosome.group.add(lblCen);

    const lblTel = createTextSprite('端粒', '#fecdd3');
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

    const histoneSpecs = [
        { color: 0xfacc15, emissive: 0x713f12 },
        { color: 0xf59e0b, emissive: 0x78350f },
        { color: 0x34d399, emissive: 0x064e3b },
        { color: 0x10b981, emissive: 0x065f46 }
    ]; // H2A, H2B, H3, H4 各兩份
    const histoneMats = histoneSpecs.map(s => new THREE.MeshPhysicalMaterial({
        color: s.color, emissive: s.emissive, emissiveIntensity: 0.16,
        roughness: 0.32, metalness: 0.12, clearcoat: 0.32, clearcoatRoughness: 0.25
    }));
    const h1Mat = new THREE.MeshPhysicalMaterial({
        color: 0xa78bfa, emissive: 0x4c1d95, emissiveIntensity: 0.24,
        roughness: 0.28, metalness: 0.22, clearcoat: 0.45, clearcoatRoughness: 0.2
    });
    const dnaMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e, emissive: 0x881337, emissiveIntensity: 0.24,
        roughness: 0.3, metalness: 0.16, clearcoat: 0.4, clearcoatRoughness: 0.22
    });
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
                nucleosome.add(sub);
            }
        }
        // 連接組蛋白 H1 鎖定於 DNA 進出雙端 (dyad) 處
        const h1 = new THREE.Mesh(h1Geo, h1Mat);
        h1.position.set(Math.cos(dyadAngle) * 1.12, 0, Math.sin(dyadAngle) * 1.12);
        h1.rotation.y = -dyadAngle;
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
    const dnaGeometry = new THREE.TubeGeometry(dnaCurve, 420, 0.14, 12, false);
    dnaStructure.nucleosomes.group.add(new THREE.Mesh(dnaGeometry, dnaMaterial));
    scene.add(dnaStructure.nucleosomes.group);
}

// --- 創建右手 B-DNA 雙股螺旋（具大溝/小溝、A–T/G–C 配色與 5'/3' 標籤） ---
function createDNA() {
    dnaStructure.dna.group = new THREE.Group();

    const strandMaterial1 = new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e, emissive: 0x881337, emissiveIntensity: 0.24,
        roughness: 0.28, metalness: 0.18, clearcoat: 0.48, clearcoatRoughness: 0.18
    });
    const strandMaterial2 = new THREE.MeshPhysicalMaterial({
        color: 0x3b82f6, emissive: 0x1e3a8a, emissiveIntensity: 0.24,
        roughness: 0.28, metalness: 0.18, clearcoat: 0.48, clearcoatRoughness: 0.18
    });

    const BASE_COLORS = { A: 0xef4444, T: 0xf59e0b, G: 0x22c55e, C: 0x38bdf8 };
    const BASE_EMISSIVE = { A: 0x7f1d1d, T: 0x78350f, G: 0x14532d, C: 0x0c4a6e };
    const baseMaterials = {};
    Object.keys(BASE_COLORS).forEach(b => {
        baseMaterials[b] = new THREE.MeshStandardMaterial({
            color: BASE_COLORS[b], emissive: BASE_EMISSIVE[b], emissiveIntensity: 0.22,
            roughness: 0.32, metalness: 0.14
        });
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
    dnaStructure.dna.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve1, totalSteps, tubeRadius, 14, false), strandMaterial1));
    dnaStructure.dna.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve2, totalSteps, tubeRadius, 14, false), strandMaterial2));

    const hBondMat = new THREE.MeshStandardMaterial({
        color: 0xf0fdfa, emissive: 0x5eead4, emissiveIntensity: 0.85,
        roughness: 0.2, metalness: 0.05
    });
    const hBeadGeo = new THREE.SphereGeometry(0.024, 10, 10);

    basePositions.forEach(pos => {
        const b1 = pos.b1;
        const b2 = COMP[b1];
        const vec = new THREE.Vector3().subVectors(pos.p2, pos.p1);
        const totalLen = vec.length();
        const dir = vec.clone().normalize();
        const halfLen = totalLen * 0.42;

        const m1 = new THREE.Mesh(
            new THREE.CylinderGeometry(baseRadius, baseRadius, halfLen, 12),
            baseMaterials[b1]
        );
        m1.position.copy(pos.p1).addScaledVector(dir, halfLen * 0.5);
        m1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        dnaStructure.dna.group.add(m1);

        const m2 = new THREE.Mesh(
            new THREE.CylinderGeometry(baseRadius, baseRadius, halfLen, 12),
            baseMaterials[b2]
        );
        m2.position.copy(pos.p2).addScaledVector(dir, -halfLen * 0.5);
        m2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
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

    const l5a = createTextSprite("5'", '#fda4af');
    l5a.position.copy(points1[points1.length - 1]).add(new THREE.Vector3(0.32, 0.35, 0));
    const l3a = createTextSprite("3'", '#fda4af');
    l3a.position.copy(points1[0]).add(new THREE.Vector3(0.32, -0.35, 0));
    const l3b = createTextSprite("3'", '#93c5fd');
    l3b.position.copy(points2[points2.length - 1]).add(new THREE.Vector3(-0.32, 0.35, 0));
    const l5b = createTextSprite("5'", '#93c5fd');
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
