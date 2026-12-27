import { Scene } from './Scene.js';
import { CapsidProteinManager } from './CapsidProteinManager.js';
import { GeneticMaterialManager } from './GeneticMaterialManager.js';
import { ConfigurationManager } from './ConfigurationManager.js';
import { ClippingManager } from './ClippingManager.js';
import { EnvelopeManager } from './EnvelopeManager.js';
import { SpikeProteinManager } from './SpikeProteinManager.js';
import { LabelManager } from './LabelManager.js';

const INFO = {
    enveloped: {
        title: '套膜二十面體型（如皰疹／黃病毒科）',
        body: '外層為取自宿主細胞膜的磷脂雙層套膜，上嵌糖蛋白刺突以識別宿主受體；本模型內部為二十面體衣殼與核酸（註：冠狀病毒與流感病毒實際具螺旋狀核衣殼，HIV 具圓錐狀衣殼，並非此二十面體套膜型）。'
    },
    icosahedral: {
        title: '無包膜二十面體腺病毒 (Naked Icosahedral)',
        body: '沒有脂質包膜，由幾何對稱的蛋白質衣殼（二十面體）直接保護雙鏈 DNA，頂點伸出纖維蛋白協助附著宿主細胞，對乾燥與清潔劑抵抗力較強。'
    },
    phage: {
        title: '噬菌體 (Bacteriophage)',
        body: '專一感染細菌的病毒：具二十面體頭部（含雙鏈 DNA）、可收縮的尾鞘、尾板及尾絲，像注射器般將遺傳物質注入細菌體內。'
    },
    spike: { title: '刺突蛋白 / Spike Protein', body: '位於包膜表面（糖蛋白），專一識別並結合宿主細胞膜上的受體，啟動入侵過程。' },
    envelope: { title: '包膜 / Lipid Envelope', body: '由宿主細胞膜芽生形成之磷脂雙層，包裹衣殼；對酒精與肥皂敏感，易被破壞而令病毒失活。' },
    capsid: { title: '蛋白質衣殼 / Capsid', body: '由許多蛋白質亞基（衣殼粒 capsomere）組成，保護內部的核酸免受宿主酵素降解。' },
    genetic: { title: '遺傳物質 / Genetic Material', body: '可以是 DNA 或 RNA（單鏈或雙鏈），攜帶合成新病毒蛋白所需的全部遺傳訊息。' }
};

export class VirusManager {
    constructor(canvasId = 'virusCanvas') {
        this.configManager = new ConfigurationManager();
        this.scene = new Scene(canvasId);
        this.clippingManager = new ClippingManager({ helpers: false, planeConstant: 2 });
        this.labelManager = new LabelManager(this.scene.getCamera(), this.scene.getRenderer());
        this.morphology = 'enveloped';
        this.labelsVisible = true;

        this.initializeComponents();
        this.setupEventListeners();
    }

    initializeComponents() {
        this.capsidManager = new CapsidProteinManager(this.configManager.getConfig('capsid'));
        this.geneticManager = new GeneticMaterialManager(this.configManager.getConfig('genetic'));
        const envelopeConfig = this.configManager.getConfig('envelope');
        this.envelopeManager = new EnvelopeManager(envelopeConfig);
        this.spikeManager = new SpikeProteinManager({
            ...this.configManager.getConfig('spike'),
            surfaceRadius: envelopeConfig.radius
        });

        this.capsidStructure = this.capsidManager.createCapsidStructure();
        this.geneticMaterial = this.geneticManager.createGeneticMaterial();
        this.envelopeStructure = this.envelopeManager.createEnvelope();
        this.spikeProteins = this.spikeManager.createSpikes();
        this.enhanceEnvelopedMaterials();
        this.icoGroup = this.buildIcosahedralVirus();
        this.phageGroup = this.buildBacteriophage();

        this.scene.add(this.capsidStructure);
        this.scene.add(this.geneticMaterial);
        this.scene.add(this.envelopeStructure);
        this.scene.add(this.spikeProteins);
        this.scene.add(this.icoGroup);
        this.scene.add(this.phageGroup);

        this.applyClippingToAll(true);
        this.setMorphology('enveloped');
        this.scene.animate(() => this.update());
    }

    enhanceEnvelopedMaterials() {
        const slider = document.getElementById('opacitySlider');
        const initOpacity = slider ? parseFloat(slider.value) : 0.85;

        const envelopeMat = new THREE.MeshPhysicalMaterial({
            color: 0xeab308,
            emissive: 0x422006,
            emissiveIntensity: 0.14,
            roughness: 0.24,
            metalness: 0.04,
            clearcoat: 0.72,
            clearcoatRoughness: 0.16,
            transparent: true,
            opacity: initOpacity,
            depthWrite: initOpacity >= 0.98,
            side: THREE.DoubleSide,
            clipShadows: true,
            clipIntersection: false
        });
        this.envelopeStructure.traverse(child => {
            if (child.isMesh) {
                child.material?.dispose?.();
                child.material = envelopeMat;
            }
        });

        const spikeStalkMat = new THREE.MeshPhysicalMaterial({
            color: 0xea580c,
            emissive: 0x7c2d12,
            emissiveIntensity: 0.18,
            roughness: 0.34,
            metalness: 0.1,
            clearcoat: 0.45,
            clearcoatRoughness: 0.22,
            transparent: initOpacity < 0.99,
            opacity: initOpacity
        });
        const spikeHeadMat = new THREE.MeshPhysicalMaterial({
            color: 0xf97316,
            emissive: 0x9a3412,
            emissiveIntensity: 0.24,
            roughness: 0.24,
            metalness: 0.14,
            clearcoat: 0.68,
            clearcoatRoughness: 0.15,
            transparent: initOpacity < 0.99,
            opacity: initOpacity
        });
        const disposedSpikeMats = new Set();
        this.spikeProteins.traverse(child => {
            if (!child.isMesh) return;
            if (child.material && !disposedSpikeMats.has(child.material)) {
                disposedSpikeMats.add(child.material);
                child.material.dispose?.();
            }
            child.material = child.geometry?.type === 'CylinderGeometry' ? spikeStalkMat : spikeHeadMat;
        });

        const capsomereMat = new THREE.MeshPhysicalMaterial({
            color: 0x34d399,
            emissive: 0x065f46,
            emissiveIntensity: 0.16,
            roughness: 0.28,
            metalness: 0.16,
            clearcoat: 0.45,
            clearcoatRoughness: 0.22,
            side: THREE.FrontSide,
            clipShadows: true
        });
        const capsidShellMat = new THREE.MeshPhysicalMaterial({
            color: 0x64748b,
            emissive: 0x1e293b,
            emissiveIntensity: 0.12,
            roughness: 0.34,
            metalness: 0.18,
            flatShading: true,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            side: THREE.DoubleSide,
            clipShadows: true
        });
        this.capsidStructure.traverse(child => {
            if (!child.isMesh) return;
            child.material?.dispose?.();
            child.material = child.isInstancedMesh ? capsomereMat : capsidShellMat;
        });

        if (this.geneticMaterial?.isMesh) {
            this.geneticMaterial.material?.dispose?.();
            this.geneticMaterial.material = new THREE.MeshPhysicalMaterial({
                color: 0xf43f5e,
                emissive: 0x881337,
                emissiveIntensity: 0.3,
                roughness: 0.26,
                metalness: 0.12,
                clearcoat: 0.52,
                clearcoatRoughness: 0.18,
                side: THREE.DoubleSide
            });
        }
    }

    buildIcosahedralVirus() {
        const group = new THREE.Group();
        const geo = new THREE.IcosahedronGeometry(1.15, 0);
        const mat = new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            emissive: 0x0c4a6e,
            emissiveIntensity: 0.18,
            flatShading: true,
            roughness: 0.28,
            metalness: 0.16,
            clearcoat: 0.48,
            clearcoatRoughness: 0.2,
            transparent: true,
            opacity: 0.93,
            side: THREE.DoubleSide
        });
        const capsid = new THREE.Mesh(geo, mat);
        group.add(capsid);

        // Coiled dsDNA inside icosahedral capsid so clipped cross-section is never hollow
        const icoDnaMat = new THREE.MeshPhysicalMaterial({
            color: 0xf43f5e,
            emissive: 0x9f1239,
            emissiveIntensity: 0.4,
            roughness: 0.24,
            metalness: 0.12,
            clearcoat: 0.52
        });
        group.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.42, 0.065, 80, 12), icoDnaMat));

        const edgeMat = new THREE.LineBasicMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.48,
            clippingPlanes: [this.clippingManager.getPlane()]
        });
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));

        // Vertex penton bases & fiber spikes on naked icosahedral capsid
        const pos = geo.attributes.position;
        const seen = new Set();
        const pentonMat = new THREE.MeshPhysicalMaterial({
            color: 0x0284c7,
            emissive: 0x082f49,
            emissiveIntensity: 0.18,
            roughness: 0.28,
            metalness: 0.24,
            clearcoat: 0.52
        });
        const fMat = new THREE.MeshPhysicalMaterial({
            color: 0xf59e0b,
            emissive: 0x78350f,
            emissiveIntensity: 0.22,
            roughness: 0.24,
            metalness: 0.22,
            clearcoat: 0.62,
            clearcoatRoughness: 0.16
        });
        const pentonGeo = new THREE.SphereGeometry(0.11, 14, 12);
        const stalkGeo = new THREE.CylinderGeometry(0.026, 0.034, 0.55, 10);
        const knobGeo = new THREE.SphereGeometry(0.082, 16, 16);
        for (let i = 0; i < pos.count; i++) {
            const v = new THREE.Vector3().fromBufferAttribute(pos, i);
            const key = `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const dir = v.clone().normalize();
            const penton = new THREE.Mesh(pentonGeo, pentonMat);
            penton.position.copy(dir.clone().multiplyScalar(1.13));
            const stalk = new THREE.Mesh(stalkGeo, fMat);
            stalk.position.copy(dir.clone().multiplyScalar(1.15 + 0.275));
            stalk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            const knob = new THREE.Mesh(knobGeo, fMat);
            knob.position.copy(dir.clone().multiplyScalar(1.15 + 0.58));
            group.add(penton, stalk, knob);
        }
        group.visible = false;
        return group;
    }

    buildBacteriophage() {
        const group = new THREE.Group();
        const headMat = new THREE.MeshPhysicalMaterial({
            color: 0x10b981,
            emissive: 0x064e3b,
            emissiveIntensity: 0.2,
            flatShading: true,
            roughness: 0.26,
            metalness: 0.18,
            clearcoat: 0.52,
            clearcoatRoughness: 0.18,
            transparent: true,
            opacity: 0.86,
            side: THREE.DoubleSide
        });
        const dnaMat = new THREE.MeshPhysicalMaterial({
            color: 0xf43f5e,
            emissive: 0x9f1239,
            emissiveIntensity: 0.42,
            roughness: 0.24,
            metalness: 0.12,
            clearcoat: 0.55
        });
        const sheathMat = new THREE.MeshPhysicalMaterial({
            color: 0x0ea5e9,
            emissive: 0x0c4a6e,
            emissiveIntensity: 0.16,
            roughness: 0.24,
            metalness: 0.46,
            clearcoat: 0.56,
            clearcoatRoughness: 0.18
        });
        const baseMat = new THREE.MeshPhysicalMaterial({
            color: 0x059669,
            emissive: 0x064e3b,
            emissiveIntensity: 0.16,
            roughness: 0.26,
            metalness: 0.42,
            clearcoat: 0.48
        });
        const fiberMat = new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            emissive: 0x075985,
            emissiveIntensity: 0.14,
            roughness: 0.28,
            metalness: 0.38,
            clearcoat: 0.42
        });

        const headGeo = new THREE.IcosahedronGeometry(0.75, 0);
        const head = new THREE.Mesh(headGeo, headMat);
        head.scale.set(0.9, 1.15, 0.9);
        head.position.set(0, 1.15, 0);
        const headEdges = new THREE.LineSegments(
            new THREE.EdgesGeometry(headGeo),
            new THREE.LineBasicMaterial({
                color: 0xa7f3d0,
                transparent: true,
                opacity: 0.48,
                clippingPlanes: [this.clippingManager.getPlane()]
            })
        );
        headEdges.scale.copy(head.scale);
        headEdges.position.copy(head.position);

        const dna = new THREE.Mesh(new THREE.TorusKnotGeometry(0.3, 0.052, 64, 12), dnaMat);
        dna.position.set(0, 1.15, 0);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.13, 18), baseMat);
        collar.position.set(0, 0.28, 0);
        const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 1.2, 20), sheathMat);
        sheath.position.set(0, -0.36, 0);
        const ringGeo = new THREE.TorusGeometry(0.17, 0.022, 10, 24);
        for (let r = 0; r < 6; r++) {
            const ring = new THREE.Mesh(ringGeo, fiberMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.set(0, 0.1 - r * 0.185, 0);
            group.add(ring);
        }
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.37, 0.13, 6), baseMat);
        base.position.set(0, -0.98, 0);
        group.add(head, headEdges, dna, collar, sheath, base);

        const upperGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 10);
        const lowerGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 10);
        const jointGeo = new THREE.SphereGeometry(0.04, 12, 12);
        const pinGeo = new THREE.ConeGeometry(0.032, 0.14, 8);
        const upAxis = new THREE.Vector3(0, 1, 0);
        const addLegSegment = (p1, p2, geo) => {
            const dir = p2.clone().sub(p1);
            const seg = new THREE.Mesh(geo, fiberMat);
            seg.scale.set(1, dir.length(), 1);
            seg.position.copy(p1).addScaledVector(dir, 0.5);
            seg.quaternion.setFromUnitVectors(upAxis, dir.normalize());
            group.add(seg);
        };
        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const c = Math.cos(ang), s = Math.sin(ang);
            const socket = new THREE.Vector3(c * 0.33, -0.99, s * 0.33);
            const knee = new THREE.Vector3(c * 0.88, -1.16, s * 0.88);
            const foot = new THREE.Vector3(c * 0.95, -1.96, s * 0.95);
            addLegSegment(socket, knee, upperGeo);
            const joint = new THREE.Mesh(jointGeo, sheathMat);
            joint.position.copy(knee);
            addLegSegment(knee, foot, lowerGeo);
            const pin = new THREE.Mesh(pinGeo, baseMat);
            pin.rotation.x = Math.PI;
            pin.position.set(c * 0.26, -1.1, s * 0.26);
            group.add(joint, pin);
        }
        group.visible = false;
        return group;
    }

    setInfo(key) {
        const d = INFO[key] || INFO[this.morphology];
        const t = document.getElementById('infoTitle');
        const b = document.getElementById('infoBody');
        if (t) t.textContent = d.title;
        if (b) b.textContent = d.body;
    }

    rebuildLabels() {
        this.labelManager.clearLabels();
        if (this.morphology === 'enveloped') {
            this.labelManager.addLabel(this.spikeProteins, '刺突蛋白 (Spike Protein)', new THREE.Vector3(1.9, 1.2, 0), new THREE.Vector3(1.25, 0.9, 0), () => this.setInfo('spike'));
            this.labelManager.addLabel(this.envelopeStructure, '包膜 (Envelope)', new THREE.Vector3(-2.0, 0.9, 0), new THREE.Vector3(-1.3, 0.6, 0), () => this.setInfo('envelope'));
            this.labelManager.addLabel(this.capsidStructure, '蛋白質衣殼 (Capsid)', new THREE.Vector3(1.9, -0.7, 0), new THREE.Vector3(0.8, -0.35, 0), () => this.setInfo('capsid'));
            this.labelManager.addLabel(this.geneticMaterial, '遺傳物質 (RNA)', new THREE.Vector3(-1.85, -1.0, 0), new THREE.Vector3(-0.3, -0.3, 0), () => this.setInfo('genetic'));
        } else if (this.morphology === 'icosahedral') {
            this.labelManager.addLabel(this.icoGroup, '蛋白質衣殼 (Icosahedral Capsid)', new THREE.Vector3(1.85, 0.85, 0), new THREE.Vector3(0.9, 0.4, 0), () => this.setInfo('capsid'));
            this.labelManager.addLabel(this.icoGroup, '纖維刺突 (Fiber Spike)', new THREE.Vector3(-1.85, 1.05, 0), new THREE.Vector3(-1.05, 0.7, 0), () => this.setInfo('spike'));
        } else {
            this.labelManager.addLabel(this.phageGroup, '頭部衣殼與 DNA (Head)', new THREE.Vector3(1.6, 1.25, 0), new THREE.Vector3(0.55, 1.15, 0), () => this.setInfo('capsid'));
            this.labelManager.addLabel(this.phageGroup, '尾鞘 (Tail Sheath)', new THREE.Vector3(-1.5, -0.25, 0), new THREE.Vector3(-0.18, -0.35, 0), () => this.setInfo('phage'));
            this.labelManager.addLabel(this.phageGroup, '尾絲 (Tail Fibers)', new THREE.Vector3(1.6, -1.45, 0), new THREE.Vector3(0.9, -1.4, 0), () => this.setInfo('phage'));
        }
        this.labelManager.setVisibility(this.labelsVisible);
    }

    setMorphology(mode) {
        this.morphology = mode;
        const isEnv = mode === 'enveloped';
        this.capsidStructure.visible = isEnv && this.configManager.getState().isCapsidVisible;
        this.geneticMaterial.visible = isEnv && this.configManager.getState().isGeneticMaterialVisible;
        this.envelopeStructure.visible = isEnv && this.configManager.getState().isEnvelopeVisible;
        // Couple spikes visibility directly to envelope in enveloped mode so spikes never float in mid-air
        this.spikeProteins.visible = isEnv && this.configManager.getState().isEnvelopeVisible && this.configManager.getState().isSpikeVisible;
        this.icoGroup.visible = mode === 'icosahedral';
        this.phageGroup.visible = mode === 'phage';

        document.querySelectorAll('.morph-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.morph === mode));
        ['toggleEnvelope', 'toggleSpike', 'toggleCapsid', 'toggleGeneticMaterial', 'opacitySlider'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.disabled = !isEnv;
        });
        this.setInfo(mode);
        this.rebuildLabels();
        this.syncButtons();
    }

    syncButtons() {
        const s = this.configManager.getState();
        document.getElementById('toggleCapsid')?.classList.toggle('active', s.isCapsidVisible);
        document.getElementById('toggleGeneticMaterial')?.classList.toggle('active', s.isGeneticMaterialVisible);
        document.getElementById('toggleEnvelope')?.classList.toggle('active', s.isEnvelopeVisible);
        document.getElementById('toggleSpike')?.classList.toggle('active', s.isEnvelopeVisible && s.isSpikeVisible);
        document.getElementById('toggleLabels')?.classList.toggle('active', this.labelsVisible);
    }

    setupEventListeners() {
        document.querySelectorAll('.morph-btn').forEach(btn => {
            btn.addEventListener('click', () => this.setMorphology(btn.dataset.morph));
        });
        document.getElementById('toggleSpike')?.addEventListener('click', () => this.toggleSpikeVisibility());
        document.getElementById('toggleEnvelope')?.addEventListener('click', () => this.toggleEnvelopeVisibility());
        document.getElementById('toggleCapsid')?.addEventListener('click', () => this.toggleCapsidVisibility());
        document.getElementById('toggleGeneticMaterial')?.addEventListener('click', () => this.toggleGeneticVisibility());
        document.getElementById('toggleLabels')?.addEventListener('click', () => {
            this.labelsVisible = !this.labelsVisible;
            this.labelManager.setVisibility(this.labelsVisible);
            this.syncButtons();
        });
        document.getElementById('infoToggle')?.addEventListener('click', (e) => {
            const card = document.getElementById('infoCard');
            if (!card) return;
            const exp = card.classList.toggle('expanded');
            e.currentTarget.setAttribute('aria-expanded', String(exp));
            e.currentTarget.textContent = exp ? '收起 ▴' : '展開 ▾';
        });
    }

    update() {
        if (this.morphology === 'enveloped') {
            const state = this.configManager.getState();
            this.capsidStructure.visible = state.isCapsidVisible;
            this.geneticMaterial.visible = state.isGeneticMaterialVisible;
            this.envelopeStructure.visible = state.isEnvelopeVisible;
            // Spikes MUST hide when envelope is hidden
            this.spikeProteins.visible = state.isEnvelopeVisible && state.isSpikeVisible;
        }
        this.labelManager.update();
    }

    applyClippingToAll(enabled) {
        this.clippingManager.applyToMesh(this.capsidStructure, enabled);
        this.clippingManager.applyToMesh(this.geneticMaterial, enabled);
        this.clippingManager.applyToMesh(this.envelopeStructure, enabled);
        this.clippingManager.applyToMesh(this.spikeProteins, enabled);
        this.clippingManager.applyToMesh(this.icoGroup, enabled);
        this.clippingManager.applyToMesh(this.phageGroup, enabled);
    }

    adjustClippingPlane(value) {
        this.clippingManager.setPlaneConstant(value);
    }

    toggleCapsidVisibility() {
        this.configManager.toggleCapsidVisibility();
        this.setInfo('capsid');
        this.syncButtons();
    }

    toggleGeneticVisibility() {
        this.configManager.toggleGeneticMaterialVisibility();
        this.setInfo('genetic');
        this.syncButtons();
    }

    toggleEnvelopeVisibility() {
        const isVisible = this.configManager.toggleEnvelopeVisibility();
        if (this.envelopeStructure) this.envelopeStructure.visible = isVisible;
        if (this.spikeProteins) this.spikeProteins.visible = isVisible && this.configManager.getState().isSpikeVisible;
        this.setInfo('envelope');
        this.syncButtons();
    }

    toggleSpikeVisibility() {
        this.configManager.toggleSpikeVisibility();
        this.setInfo('spike');
        this.syncButtons();
    }

    setOpacity(opacity) {
        this.envelopeManager.setOpacity(opacity);
        this.spikeManager.setOpacity(opacity);
        this.envelopeStructure?.traverse(child => {
            if (child.isMesh && child.material) {
                child.material.depthWrite = opacity >= 0.98;
            }
        });
        this.spikeProteins?.traverse(child => {
            if (child.isMesh && child.material) {
                const nextTransparent = opacity < 0.99;
                if (child.material.transparent !== nextTransparent) {
                    child.material.transparent = nextTransparent;
                    child.material.needsUpdate = true;
                }
                child.material.opacity = opacity;
            }
        });
    }
}
