const MODEL_URL = "./assets/moonland-bear.glb";

const viewport = document.getElementById("viewer-viewport");
const viewerCard = document.getElementById("viewer-card");
const loaderOverlay = document.getElementById("viewer-loader");
const progressFill = document.getElementById("progress-fill");
const loaderTitle = document.getElementById("loader-title");
const loaderSub = document.getElementById("loader-sub");
const fallbackPanel = document.getElementById("viewer-fallback");
const fallbackNote = document.getElementById("fallback-note");
const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");

const viewButtons = Array.from(document.querySelectorAll("[data-view]"));
const btnAutoRotate = document.getElementById("btn-autorotate");
const btnWireframe = document.getElementById("btn-wireframe");
const btnReset = document.getElementById("btn-reset");
const btnBgToggle = document.getElementById("btn-bg-toggle");
const btnFullscreen = document.getElementById("btn-fullscreen");

const lightbox = document.getElementById("lightbox");
const btnOpenLightbox = document.getElementById("btn-open-lightbox");
const btnCloseLightbox = document.getElementById("btn-close-lightbox");

function setStatus(label, stateClass = "") {
  statusText.textContent = label;
  statusDot.className = `status-dot ${stateClass}`.trim();
}

function showFallback(reason) {
  loaderOverlay.classList.add("hidden");
  fallbackPanel.hidden = false;
  if (reason) fallbackNote.textContent = reason;
  setStatus("静态六视角预览模式", "fallback");
}

/* Lightbox controls */
function openLightbox() {
  lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  lightbox.hidden = true;
  document.body.style.overflow = "";
}

btnOpenLightbox?.addEventListener("click", openLightbox);
btnCloseLightbox?.addEventListener("click", closeLightbox);
lightbox?.addEventListener("click", (event) => {
  if (event.target === lightbox) closeLightbox();
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !lightbox.hidden) closeLightbox();
});

/* Background theme toggle */
btnBgToggle?.addEventListener("click", () => {
  const isStudio = viewerCard.classList.toggle("theme-studio");
  btnBgToggle.setAttribute("aria-pressed", String(isStudio));
  btnBgToggle.textContent = isStudio ? "浅色展台" : "暗色展台";
});

/* Fullscreen toggle */
btnFullscreen?.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await viewerCard.requestFullscreen();
      btnFullscreen.textContent = "退出全屏";
    } else {
      await document.exitFullscreen();
      btnFullscreen.textContent = "全屏";
    }
  } catch {
    // Fullscreen may be blocked in embedded contexts
  }
});

document.addEventListener("fullscreenchange", () => {
  btnFullscreen.textContent = document.fullscreenElement ? "退出全屏" : "全屏";
});

async function initViewer() {
  let THREE, OrbitControls, GLTFLoader, RoomEnvironment;

  try {
    [
      THREE,
      { OrbitControls },
      { GLTFLoader },
      { RoomEnvironment },
    ] = await Promise.all([
      import("three"),
      import("three/addons/controls/OrbitControls.js"),
      import("three/addons/loaders/GLTFLoader.js"),
      import("three/addons/environments/RoomEnvironment.js"),
    ]);
  } catch (err) {
    console.warn("Three.js CDN unavailable:", err);
    showFallback("无法连接 Three.js 模块资源，已展示本地六视角高清渲染参考图。");
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch (err) {
    console.warn("WebGL unavailable:", err);
    showFallback("当前浏览器未启用 WebGL，已展示本地六视角高清渲染参考图。");
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(
    36,
    viewport.clientWidth / Math.max(viewport.clientHeight, 1),
    0.05,
    50
  );
  camera.position.set(0.32, 0.22, 2.05);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 0.85;
  controls.maxDistance = 4.6;
  controls.maxPolarAngle = Math.PI * 0.88;
  controls.target.set(0, 0.02, 0);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.25;

  /* Studio three-point lighting */
  const hemiLight = new THREE.HemisphereLight(0xfffaf2, 0xc9d2e0, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff7ea, 1.35);
  keyLight.position.set(2.4, 3.6, 3.0);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbe8ff, 0.55);
  fillLight.position.set(-2.8, 1.2, -1.8);
  scene.add(fillLight);

  /* Soft contact shadow disk underneath the bear */
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const ctx = shadowCanvas.getContext("2d");
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, "rgba(22, 35, 59, 0.28)");
  grad.addColorStop(0.55, "rgba(22, 35, 59, 0.11)");
  grad.addColorStop(1, "rgba(22, 35, 59, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowDisk = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.y = -0.5;
  scene.add(shadowDisk);

  /* Smooth spherical camera preset interpolation */
  const CAMERA_PRESETS = {
    front: new THREE.Vector3(0.0, 0.12, 2.05),
    iso: new THREE.Vector3(1.32, 0.42, 1.52),
    right: new THREE.Vector3(2.05, 0.12, 0.0),
    back: new THREE.Vector3(0.0, 0.12, -2.05),
    left: new THREE.Vector3(-2.05, 0.12, 0.0),
  };

  let transitionTargetSpherical = null;
  const defaultTarget = new THREE.Vector3(0, 0.02, 0);
  const currentSpherical = new THREE.Spherical();
  const offsetVec = new THREE.Vector3();

  function setActiveViewButton(viewName) {
    viewButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });
  }

  function moveToPreset(viewName) {
    const preset = CAMERA_PRESETS[viewName];
    if (!preset) return;
    const targetSph = new THREE.Spherical().setFromVector3(
      preset.clone().sub(defaultTarget)
    );
    transitionTargetSpherical = targetSph;
    setActiveViewButton(viewName);
  }

  viewButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      moveToPreset(btn.dataset.view);
    });
  });

  btnAutoRotate.addEventListener("click", () => {
    controls.autoRotate = !controls.autoRotate;
    btnAutoRotate.classList.toggle("active", controls.autoRotate);
    btnAutoRotate.setAttribute("aria-pressed", String(controls.autoRotate));
  });

  btnReset.addEventListener("click", () => {
    controls.target.copy(defaultTarget);
    moveToPreset("front");
  });

  controls.addEventListener("start", () => {
    transitionTargetSpherical = null;
  });

  const modelMaterials = [];
  let wireframeEnabled = false;

  btnWireframe.addEventListener("click", () => {
    wireframeEnabled = !wireframeEnabled;
    btnWireframe.classList.toggle("active", wireframeEnabled);
    btnWireframe.setAttribute("aria-pressed", String(wireframeEnabled));
    modelMaterials.forEach((mat) => {
      mat.wireframe = wireframeEnabled;
    });
  });

  /* Load GLB model */
  setStatus("正在下载 3D 模型…");
  const loader = new GLTFLoader();

  loader.load(
    MODEL_URL,
    (gltf) => {
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());

      // Recenter horizontally and place feet cleanly on shadow plane
      root.position.sub(center);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 1.05 / maxDim;
      root.scale.setScalar(scale);

      const scaledBox = new THREE.Box3().setFromObject(root);
      shadowDisk.position.y = scaledBox.min.y - 0.008;

      root.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          mats.forEach((mat) => {
            modelMaterials.push(mat);
          });
        }
      });

      scene.add(root);
      progressFill.style.width = "100%";
      loaderOverlay.classList.add("hidden");
      setStatus("3D 模型已就绪 · 可拖拽旋转", "ready");
      moveToPreset("front");
    },
    (xhr) => {
      if (xhr.lengthComputable && xhr.total > 0) {
        const pct = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
        progressFill.style.width = `${Math.max(8, pct)}%`;
        loaderTitle.textContent = `正在加载 3D 模型 (${pct}%)`;
        const mb = (xhr.loaded / (1024 * 1024)).toFixed(1);
        loaderSub.textContent = `已加载 ${mb} MB / 12.35 MB`;
      }
    },
    (error) => {
      console.error("Failed to load GLB:", error);
      showFallback(
        "3D 模型加载失败（如通过 file:// 直接打开，请通过本地 HTTP 服务或 GitHub Pages 访问），当前显示静态六视角参考图。"
      );
    }
  );

  /* Resize handling */
  const resizeObserver = new ResizeObserver(() => {
    const w = viewport.clientWidth;
    const h = Math.max(viewport.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(viewport);

  /* Animation loop */
  function animate() {
    requestAnimationFrame(animate);
    if (transitionTargetSpherical) {
      controls.target.lerp(defaultTarget, 0.14);
      offsetVec.copy(camera.position).sub(controls.target);
      currentSpherical.setFromVector3(offsetVec);

      let deltaTheta = transitionTargetSpherical.theta - currentSpherical.theta;
      while (deltaTheta > Math.PI) deltaTheta -= Math.PI * 2;
      while (deltaTheta < -Math.PI) deltaTheta += Math.PI * 2;

      currentSpherical.theta += deltaTheta * 0.14;
      currentSpherical.phi +=
        (transitionTargetSpherical.phi - currentSpherical.phi) * 0.14;
      currentSpherical.radius +=
        (transitionTargetSpherical.radius - currentSpherical.radius) * 0.14;

      offsetVec.setFromSpherical(currentSpherical);
      camera.position.copy(controls.target).add(offsetVec);

      if (
        Math.abs(deltaTheta) < 0.008 &&
        Math.abs(transitionTargetSpherical.phi - currentSpherical.phi) <
          0.008 &&
        Math.abs(transitionTargetSpherical.radius - currentSpherical.radius) <
          0.008
      ) {
        offsetVec.setFromSpherical(transitionTargetSpherical);
        camera.position.copy(defaultTarget).add(offsetVec);
        controls.target.copy(defaultTarget);
        transitionTargetSpherical = null;
      }
    }
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
}

initViewer();
