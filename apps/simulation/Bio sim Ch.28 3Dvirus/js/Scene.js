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
        if ('ACESFilmicToneMapping' in THREE) {
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.12;
        }
        if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
            renderer.outputColorSpace = THREE.SRGBColorSpace;
        } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
            renderer.outputEncoding = THREE.sRGBEncoding;
        }
        renderer.localClippingEnabled = true;

        new MutationObserver(() => this.syncTheme()).observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class']
        });
    }

    syncTheme() {
        const { scene, renderer } = this.sceneElements;
        const dark = document.documentElement.classList.contains('dark');
        const bgHex = dark ? 0x0a131f : 0xe9f1f4;
        renderer.setClearColor(bgHex, 1);
        scene.background = new THREE.Color(bgHex);
        if (this.lights?.hemisphere) {
            this.lights.hemisphere.color.setHex(dark ? 0xdbeafe : 0xf0f9ff);
            this.lights.hemisphere.groundColor.setHex(dark ? 0x0f172a : 0x94a3b8);
            this.lights.hemisphere.intensity = dark ? 0.68 : 0.88;
        }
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
            hemisphere: new THREE.HemisphereLight(0xf0f9ff, 0x1e293b, 0.78),
            key: new THREE.DirectionalLight(0xfffbeb, 1.38),
            rim: new THREE.DirectionalLight(0x38bdf8, 0.95),
            fill: new THREE.DirectionalLight(0xbae6fd, 0.42)
        };

        lights.key.position.set(6, 8, 7);
        lights.rim.position.set(-7, 4, -6);
        lights.fill.position.set(-4, -6, 5);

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
