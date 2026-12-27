import { ConfigurationManager } from './ConfigurationManager.js';

export class Scene {
    constructor(canvasId) {
        this.sceneElements = this.initializeScene(canvasId);
        this.setupRenderer();
        this.setupControls();
        this.setupLighting();
        this.syncTheme();
        this.setupEventListeners();
    }

    initializeScene(canvasId) {
        return {
            scene: new THREE.Scene(),
            camera: new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000),
            renderer: new THREE.WebGLRenderer({
                canvas: document.getElementById(canvasId),
                antialias: true,
                powerPreference: 'high-performance'
            })
        };
    }

    setupRenderer() {
        const { renderer } = this.sceneElements;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.localClippingEnabled = true;

        new MutationObserver(() => this.syncTheme()).observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class']
        });
    }

    syncTheme() {
        const { scene, renderer } = this.sceneElements;
        const dark = document.documentElement.classList.contains('dark');
        const bgHex = dark ? 0x20211e : 0xf5f3ea;
        renderer.setClearColor(bgHex, 1);
        scene.background = new THREE.Color(bgHex);
        if (!scene.fog) scene.fog = new THREE.Fog(bgHex, 9, 24);
        else scene.fog.color.setHex(bgHex);
        if (this.outlineMaterials) {
            const inkHex = dark ? 0xf5f3ea : 0x20211e;
            this.outlineMaterials.forEach(m => m.color.setHex(inkHex));
        }
    }

    registerOutlineMaterial(mat) {
        if (!this.outlineMaterials) this.outlineMaterials = [];
        this.outlineMaterials.push(mat);
        const dark = document.documentElement.classList.contains('dark');
        mat.color.setHex(dark ? 0xf5f3ea : 0x20211e);
        return mat;
    }

    setupControls() {
        const configManager = new ConfigurationManager();
        const sceneConfig = configManager.getConfig('scene');

        const { camera, renderer } = this.sceneElements;
        this.controls = new THREE.OrbitControls(camera, renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = sceneConfig.controls.dampingFactor;
        this.controls.screenSpacePanning = false;
        this.controls.minDistance = sceneConfig.controls.minDistance;
        this.controls.maxDistance = sceneConfig.controls.maxDistance;
        camera.position.set(sceneConfig.cameraPosition.x, sceneConfig.cameraPosition.y, sceneConfig.cameraPosition.z);
    }

    setupLighting() {
        const { scene } = this.sceneElements;
        const lights = {
            ambient: new THREE.AmbientLight(0xffffff, 0.72),
            key: new THREE.DirectionalLight(0xffffff, 0.65),
            fill: new THREE.DirectionalLight(0xffffff, 0.25)
        };

        lights.key.position.set(6, 8, 7);
        lights.fill.position.set(-5, -6, -5);

        Object.values(lights).forEach(light => scene.add(light));
        this.lights = lights;
    }

    setupEventListeners() {
        window.addEventListener('resize', this.handleResize.bind(this), false);
    }

    handleResize() {
        const { camera, renderer } = this.sceneElements;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
    }

    add(object) {
        this.sceneElements.scene.add(object);
    }

    animate(callback) {
        const { scene, camera, renderer } = this.sceneElements;

        const animate = () => {
            requestAnimationFrame(animate);
            this.controls.update();
            if (callback) callback();
            renderer.render(scene, camera);
        };

        animate();
    }

    getScene() {
        return this.sceneElements.scene;
    }

    getCamera() {
        return this.sceneElements.camera;
    }

    getRenderer() {
        return this.sceneElements.renderer;
    }

    getControls() {
        return this.controls;
    }

    getLights() {
        return this.lights;
    }
}
