import { useI18n } from "@/lib/I18nContext";
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RotateCcw, Play, Pause, ZoomIn, ZoomOut, Eye, Maximize2, Minimize2, Scissors, CheckCircle2, Loader2 } from "lucide-react";
import { getSpeciesVisual } from "./podaSpeciesVisuals";
import { hapticTap } from "@/lib/nativeFeatures";

const MODEL_BASE = `${import.meta.env.BASE_URL}models/podas/`;

const EXACT_GLB_BY_ID = {
  // Mondas (22 modelos únicos criados no Blender 5.2!)
  monda_cenoura: "monda_cenoura.glb",
  monda_rabanete: "monda_rabanete.glb",
  monda_beterraba: "monda_beterraba.glb",
  monda_nabo: "monda_nabo.glb",
  monda_alface: "monda_alface.glb",
  monda_espinafre: "monda_espinafre.glb",
  monda_rucula: "monda_rucula.glb",
  monda_acelga: "monda_acelga.glb",
  monda_alho: "monda_alho.glb",
  monda_alho_porro: "monda_alho_porro.glb",
  monda_cebola: "monda_cebola.glb",
  monda_tomateiro: "solanaceae.glb",
  monda_pimenteiro: "monda_pimenteiro.glb",
  monda_beringela: "monda_beringela.glb",
  monda_curgete: "monda_curgete.glb",
  monda_abobora: "monda_abobora.glb",
  monda_melao: "monda_melao.glb",
  monda_milho: "monda_milho.glb",
  monda_favas: "monda_favas.glb",
  monda_couve: "monda_couve.glb",
  monda_salsa: "monda_salsa.glb",
  monda_manjericao: "monda_manjericao.glb",
  // Podas especiais
  poda_lavanda: "lavender_mound.glb",
  poda_figueira: "fig_tree.glb",
  poda_roseira: "rose_shrub.glb",
  poda_hortensia: "hydrangea_shrub.glb",
  poda_oliveira: "olive_gnarled.glb",
  poda_oliveira_desladroamento: "olive_gnarled.glb",
  poda_vinha_inverno: "grapevine_cordon.glb",
  poda_vinha_verde: "grapevine_cordon.glb",
  poda_framboesa: "berry_canes.glb",
  poda_mirtilo: "berry_canes.glb",
  poda_laranjeira: "citrus_dome.glb",
  poda_limoeiro: "citrus_dome.glb",
  poda_clementineira: "citrus_dome.glb",
};

function pickGlbFile(visual, modelMode) {
  if (modelMode === "cut_angle") return "cut_angle_detail.glb";
  if (visual?.id && EXACT_GLB_BY_ID[visual.id]) return EXACT_GLB_BY_ID[visual.id];
  switch (visual.archetype) {
    case "citrus_dome":
      return "citrus_dome.glb";
    case "olive_gnarled":
    case "olive_suckers":
      return "olive_gnarled.glb";
    case "fig_tree":
      return "fig_tree.glb";
    case "grapevine_winter":
    case "grapevine_green":
      return "grapevine_cordon.glb";
    case "solanaceae":
      return "solanaceae.glb";
    case "berry_canes":
      return "berry_canes.glb";
    case "rose_shrub":
      return "rose_shrub.glb";
    case "hydrangea_shrub":
      return "hydrangea_shrub.glb";
    case "lavender_mound":
      return "lavender_mound.glb";
    case "root_row":
    case "allium_row":
      return "monda_cenoura.glb";
    case "brassica":
      return "monda_couve.glb";
    case "leaf_greens":
      return "monda_alface.glb";
    case "cucurbit":
      return "monda_curgete.glb";
    case "legume_cereal":
      return "monda_milho.glb";
    case "herb_bush":
      return "monda_manjericao.glb";
    default:
      return "cup_tree.glb";
  }
}

// Textura procedural de casca realista aplicada sobre a malha orgânica do Blender
function createBarkTexture(baseHex, accentHex, style = "furrowed") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const count = style === "smooth" ? 45 : style === "gnarled" ? 150 : 110;
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 256;
    const w = style === "gnarled" ? 2 + Math.random() * 5 : 1 + Math.random() * 3.2;
    ctx.strokeStyle = i % 3 === 0 ? accentHex : "rgba(255,245,230,0.09)";
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const wave = style === "gnarled" ? 18 : 6;
    ctx.bezierCurveTo(
      x + (Math.random() - 0.5) * wave, 85,
      x + (Math.random() - 0.5) * wave, 170,
      x + (Math.random() - 0.5) * wave, 256
    );
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1.5, 2.2);
  return tex;
}

function createGrassTexture(topHex) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = topHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,220,0.08)" : "rgba(0,38,0,0.14)";
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + Math.random() * 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(3, 3);
  return tex;
}

function createLabelSprite(text, {
  bgColor = "#ffffff",
  textColor = "#0f172a",
  borderColor = "#cbd5e1",
  icon = "",
  fontSize = 26,
  padding = 12
} = {}) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.font = font;
  const fullText = icon ? `${icon} ${text}` : text;
  const metrics = ctx.measureText(fullText);
  const width = Math.ceil(metrics.width + padding * 2.6);
  const height = Math.ceil(fontSize * 1.3 + padding * 1.5);

  canvas.width = width * 2;
  canvas.height = height * 2;
  ctx.scale(2, 2);

  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(2, 2, width - 4, height - 4, 13);
  } else {
    ctx.rect(2, 2, width - 4, height - 4);
  }
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = "transparent";
  ctx.font = font;
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  ctx.fillText(fullText, padding * 1.3, height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false
  });
  const sprite = new THREE.Sprite(mat);
  const scale = 0.0052;
  sprite.scale.set(width * scale, height * scale, 1);
  return sprite;
}

export default function Poda3DViewer({
  poda = null,
  diagramType = "cup_shape",
  name = "Árvore"
}) {
  const { t: i18nT } = useI18n();
  const visual = getSpeciesVisual(poda, diagramType, name);

  const rootRef = useRef(null);
  const containerRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const reqIdRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const pruneMeshesRef = useRef([]);
  const cutMarkMatsRef = useRef([]);
  const pruneMatsRef = useRef([]);
  const labelSpritesRef = useRef([]);
  const defaultCamRef = useRef({ pos: new THREE.Vector3(0.6, 3.0, 6.2), target: new THREE.Vector3(0, 1.85, 0) });

  const [modelMode, setModelMode] = useState("canopy"); // 'canopy' | 'cut_angle'
  const [showPruned, setShowPruned] = useState(false); // false = Antes (mostra o que cortar), true = Depois (poda concluída)
  const [autoRotate, setAutoRotate] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loadingModel, setLoadingModel] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const glbFile = pickGlbFile(visual, modelMode);

  // Toggle visibilidade das etiquetas
  useEffect(() => {
    labelSpritesRef.current.forEach((sp) => {
      if (sp) sp.visible = showLabels && (!sp.userData?.pruneOnly || !showPruned);
    });
  }, [showLabels, showPruned]);

  // Toggle Antes / Depois instantaneamente sobre as malhas Blender PRUNE_* e CUT_MARK_*
  useEffect(() => {
    pruneMeshesRef.current.forEach((obj) => {
      if (obj) obj.visible = !showPruned;
    });
    labelSpritesRef.current.forEach((sp) => {
      if (sp && sp.userData?.pruneOnly) {
        sp.visible = showLabels && !showPruned;
      }
    });
  }, [showPruned, showLabels]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;

    setLoadingModel(true);
    setLoadError(null);
    pruneMeshesRef.current = [];
    cutMarkMatsRef.current = [];
    pruneMatsRef.current = [];
    labelSpritesRef.current = [];

    // 1. Cena iluminada com fundo céu suave de pomar
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color("#e6f4ee");
    scene.fog = new THREE.FogExp2("#e6f4ee", 0.022);

    // 2. Câmara
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    cameraRef.current = camera;

    // 3. Renderer com ACES Filmic para máxima fidelidade dos materiais Blender
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    rendererRef.current = renderer;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.replaceChildren(renderer.domElement);

    // 4. Controlos
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 + 0.06;
    controls.minDistance = 1.6;
    controls.maxDistance = 14;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.2;

    // 5. Iluminação de estúdio botânico 3 pontos
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x365314, 1.15);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfffbeb, 2.35);
    sun.position.set(5.5, 11, 7.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0004;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 30;
    const d = 5.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbae6fd, 0.85);
    rim.position.set(-6, 5, -6);
    scene.add(rim);

    // Texturas procedurais adaptadas à espécie atual
    const barkTex = createBarkTexture(visual.barkColor, visual.barkAccent, visual.barkStyle);
    const grassTex = createGrassTexture(visual.soilTop);

    // 6. Carregar modelo GLB criado no Blender 5.2
    const loader = new GLTFLoader();
    const modelUrl = `${MODEL_BASE}${glbFile}`;

    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;

        const pruneObjects = [];
        const cutMats = [];
        const pruneMats = [];

        let cutAnchorSum = new THREE.Vector3();
        let cutAnchorCount = 0;
        let topCutPos = null;
        let keepBounds = new THREE.Box3();

        root.traverse((obj) => {
          if (!obj.isMesh) return;
          const n = obj.name || "";

          // Identificar ramos/raízes/folhas a cortar e anéis de corte
          const isPrune = n.startsWith("PRUNE_");
          const isCutMark = n.startsWith("CUT_MARK_");
          const isOliveSuckerOnly = visual.archetype === "olive_suckers";

          if (isPrune || isCutMark) {
            // Na oliveira em modo desladroamento, foca nos ladrões da raiz
            if (isOliveSuckerOnly && n.includes("Internal_Shoot")) {
              obj.visible = false;
              return;
            }
            obj.visible = !showPruned;
            pruneObjects.push(obj);

            if (isCutMark) {
              const box = new THREE.Box3().setFromObject(obj);
              const center = box.getCenter(new THREE.Vector3());
              cutAnchorSum.add(center);
              cutAnchorCount += 1;
              if (!topCutPos || center.y > topCutPos.y) topCutPos = center.clone();
            }
          } else {
            keepBounds.expandByObject(obj);
          }

          obj.castShadow = !n.startsWith("GROUND_") && !n.startsWith("GUIDE_");
          obj.receiveShadow = true;

          // Ajustar materiais por espécie & garantir DoubleSide em folhas
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const updatedMats = mats.map((m) => {
            if (!m) return m;
            const mat = m.clone();
            const matName = mat.name || "";

            // Preserva materiais metálicos/ergonómicos das tesouras de poda 3D criadas no Blender
            if (matName.includes("SHEAR_BLADE") || matName.includes("SHEAR_PIVOT")) {
              mat.metalness = 0.88;
              mat.roughness = 0.22;
            } else if (matName.includes("SHEAR_HANDLE")) {
              mat.roughness = 0.42;
            } else if (matName.includes("MAT_LEAF") && !matName.includes("PRUNE")) {
              mat.side = THREE.DoubleSide;
              if (!glbFile.startsWith("monda_") && glbFile !== "lavender_mound.glb") {
                const isLight = matName.includes("LIGHT") || matName.includes("HI") || matName.includes("SILVER");
                mat.color.set(isLight ? visual.leafLight : visual.leafColor);
              }
              mat.roughness = 0.44;
            } else if (matName.includes("PRUNE_LEAF")) {
              mat.side = THREE.DoubleSide;
              mat.color.set("#f87171");
              mat.emissive.set("#b91c1c");
              mat.emissiveIntensity = 0.25;
              pruneMats.push(mat);
            } else if (matName.includes("PRUNE_BRANCH") || matName.includes("PRUNE_ROOT")) {
              mat.color.set("#dc2626");
              mat.emissive.set("#991b1b");
              mat.emissiveIntensity = 0.45;
              mat.roughness = 0.3;
              pruneMats.push(mat);
            } else if (matName.includes("CUT_RING")) {
              mat.color.set("#facc15");
              mat.emissive.set("#f59e0b");
              mat.emissiveIntensity = 1.6;
              mat.roughness = 0.2;
              cutMats.push(mat);
            } else if (!glbFile.startsWith("monda_") && glbFile !== "lavender_mound.glb" && (matName.includes("FRUIT") || matName.includes("OLIVE") || matName.includes("GRAPE") || matName.includes("TOMATO") || matName.includes("CARROT") || matName.includes("ROSE_BLOOM") || matName.includes("HYD_BLOOM"))) {
              mat.color.set(visual.fruitColor);
              mat.roughness = 0.26;
              mat.metalness = 0.04;
            } else if (matName.includes("MAT_STALK") || matName.includes("MAT_ROOT_BODY") || matName.includes("MAT_ROOT_CAP")) {
              mat.roughness = 0.42;
            } else if (matName.includes("MAT_BED_WOOD")) {
              if (!mat.map) {
                mat.map = barkTex;
                mat.color.set("#ffffff");
              }
              mat.roughness = 0.88;
            } else if (matName.includes("MAT_SOIL")) {
              mat.roughness = 0.95;
            } else if (matName.includes("BARK") || matName.includes("WOOD") || matName.includes("CANE") || matName.includes("HYD_STEM")) {
              if (!mat.map) {
                mat.map = barkTex;
                mat.color.set("#ffffff");
              } else if (!glbFile.startsWith("monda_")) {
                mat.color.set(visual.barkColor);
              }
              mat.roughness = 0.88;
            } else if (matName.includes("GRASS")) {
              if (!mat.map) {
                mat.map = grassTex;
                mat.color.set("#ffffff");
              }
              mat.roughness = 0.86;
            }
            return mat;
          });

          obj.material = Array.isArray(obj.material) ? updatedMats : updatedMats[0];
        });

        scene.add(root);
        pruneMeshesRef.current = pruneObjects;
        cutMarkMatsRef.current = cutMats;
        pruneMatsRef.current = pruneMats;

        // Auto-enquadrar câmara perfeitamente ao modelo carregado
        const fullBox = new THREE.Box3().setFromObject(root);
        const size = fullBox.getSize(new THREE.Vector3());
        const center = fullBox.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 1);

        const target = new THREE.Vector3(center.x, center.y * 0.96, center.z);
        const dist = modelMode === "cut_angle" ? maxDim * 2.15 : maxDim * 1.48;
        const pos = new THREE.Vector3(
          center.x + (modelMode === "cut_angle" ? 0.3 : 0.65),
          center.y + size.y * (modelMode === "cut_angle" ? 0.16 : 0.22),
          center.z + dist
        );
        camera.position.copy(pos);
        controls.target.copy(target);
        controls.update();
        defaultCamRef.current = { pos: pos.clone(), target: target.clone() };

        // Etiquetas inteligentes ancoradas nas posições reais do modelo Blender
        const sprites = [];
        if (modelMode === "cut_angle") {
          const s1 = createLabelSprite("CORTE A 45° (Bisel)", { bgColor: "#15803d", textColor: "#fff", borderColor: "#22c55e", icon: "✅" });
          s1.position.set(0.0, size.y * 1.12, 0);
          scene.add(s1);
          sprites.push(s1);
          const s2 = createLabelSprite("Gema exterior (5 mm)", { bgColor: "#ecfdf5", textColor: "#047857", borderColor: "#6ee7b7", icon: "🌿" });
          s2.position.set(1.45, size.y * 0.85, 0);
          scene.add(s2);
          sprites.push(s2);
          const s3 = createLabelSprite("Água escorre fora", { bgColor: "#f0f9ff", textColor: "#0369a1", borderColor: "#7dd3fc", icon: "💧" });
          s3.position.set(-1.35, size.y * 0.56, 0);
          scene.add(s3);
          sprites.push(s3);
        } else {
          if (cutAnchorCount > 0) {
            const cutLabelPos = topCutPos
              ? new THREE.Vector3(topCutPos.x, Math.min(fullBox.max.y + 0.25, topCutPos.y + 0.72), topCutPos.z)
              : cutAnchorSum.divideScalar(cutAnchorCount).add(new THREE.Vector3(0, 0.7, 0));
            const lCut = createLabelSprite("CORTAR NO ANEL AMARELO", { bgColor: "#dc2626", textColor: "#fff", borderColor: "#facc15", icon: "✂️" });
            lCut.position.copy(cutLabelPos);
            lCut.userData = { pruneOnly: true };
            lCut.visible = showLabels && !showPruned;
            scene.add(lCut);
            sprites.push(lCut);
          }

          const lKeep = createLabelSprite(`MANTER: ${visual.displayName}`, { bgColor: "#15803d", textColor: "#fff", borderColor: "#22c55e", icon: "🌿" });
          lKeep.position.set(fullBox.max.x * 0.68, fullBox.max.y * 0.68, fullBox.max.z * 0.45);
          lKeep.visible = showLabels;
          scene.add(lKeep);
          sprites.push(lKeep);
        }

        labelSpritesRef.current = sprites;
        setLoadingModel(false);
      },
      undefined,
      (err) => {
        if (disposed) return;
        console.error("[Poda3DViewer] Erro ao carregar modelo GLB:", modelUrl, err);
        setLoadError("Não foi possível carregar o modelo 3D.");
        setLoadingModel(false);
      }
    );

    const clock = new THREE.Clock();
    function animate() {
      reqIdRef.current = requestAnimationFrame(animate);
      controls.update();
      const t = clock.getElapsedTime();
      // Pulso luminoso suave nos ramos a cortar e nos anéis amarelos de corte
      const pInt = 0.28 + 0.30 * Math.sin(t * 3.6);
      for (const m of pruneMatsRef.current) m.emissiveIntensity = pInt;
      const cInt = 1.2 + 0.85 * Math.sin(t * 4.5);
      for (const m of cutMarkMatsRef.current) m.emissiveIntensity = cInt;
      renderer.render(scene, camera);
    }
    animate();

    const handleResize = () => {
      if (!container || !camera || !renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    window.addEventListener("resize", handleResize);

    return () => {
      disposed = true;
      ro.disconnect();
      window.removeEventListener("resize", handleResize);
      if (reqIdRef.current) cancelAnimationFrame(reqIdRef.current);
      controls.dispose();
      renderer.dispose();
      barkTex.dispose();
      grassTex.dispose();
    };
  }, [glbFile, modelMode, autoRotate, visual.id, visual.fruitColor, visual.leafColor, visual.barkColor]);

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setIsFullscreen(false); };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isFullscreen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isFullscreen]);

  const toggleFullscreen = () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      rootRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
  };

  function handleResetFront() {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.copy(defaultCamRef.current.pos);
    controlsRef.current.target.copy(defaultCamRef.current.target);
    controlsRef.current.update();
  }

  function handleViewTop() {
    if (!cameraRef.current || !controlsRef.current) return;
    const t = defaultCamRef.current.target;
    cameraRef.current.position.set(t.x, t.y + 6.5, t.z + 0.2);
    controlsRef.current.target.copy(t);
    controlsRef.current.update();
  }

  function handleZoom(factor) {
    if (!cameraRef.current || !controlsRef.current) return;
    const dir = cameraRef.current.position.clone().sub(controlsRef.current.target);
    dir.multiplyScalar(factor);
    cameraRef.current.position.copy(controlsRef.current.target.clone().add(dir));
    controlsRef.current.update();
  }

  return (
    <div
      ref={rootRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-[9999] bg-stone-950 flex flex-col p-3 sm:p-5 w-screen h-screen overflow-hidden"
          : "bg-white rounded-3xl border border-stone-200 overflow-hidden shadow-sm space-y-3 p-4 sm:p-5 relative"
      }
    >
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center font-extrabold text-sm shadow-md shadow-emerald-200">
            3D
          </div>
          <div>
            <h4 className={`font-extrabold text-sm sm:text-base leading-tight ${isFullscreen ? "text-white" : "text-stone-800"}`}>
              {i18nT(name || visual.displayName)} — {i18nT("Modelo 3D Blender")}
            </h4>
            <p className={`text-[11px] sm:text-xs ${isFullscreen ? "text-stone-400" : "text-stone-500"}`}>
              {i18nT("Anéis amarelos marcam o ponto exato da tesoura · Gira em 360°")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className={`flex items-center gap-1 p-1 rounded-2xl border ${isFullscreen ? "bg-stone-900 border-stone-800" : "bg-stone-100 border-stone-200"}`}>
            <button
              type="button"
              onClick={() => { hapticTap("medium"); setShowPruned(false); }}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all ${!showPruned ? "bg-rose-600 text-white shadow-sm" : isFullscreen ? "text-stone-300" : "text-stone-600"}`}
            >
              <Scissors className="w-3 h-3" />
              <span>{i18nT("Antes")}</span>
            </button>
            <button
              type="button"
              onClick={() => { hapticTap("medium"); setShowPruned(true); }}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all ${showPruned ? "bg-emerald-600 text-white shadow-sm" : isFullscreen ? "text-stone-300" : "text-stone-600"}`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{i18nT("Depois")}</span>
            </button>
          </div>

          <div className={`flex items-center gap-1 p-1 rounded-2xl border ${isFullscreen ? "bg-stone-900 border-stone-800" : "bg-stone-100 border-stone-200"}`}>
            <button onClick={() => setModelMode("canopy")} className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all ${modelMode === "canopy" ? "bg-emerald-600 text-white shadow-sm" : isFullscreen ? "text-stone-300" : "text-stone-600"}`}>
              {i18nT("🌳 Planta")}
            </button>
            <button onClick={() => setModelMode("cut_angle")} className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all ${modelMode === "cut_angle" ? "bg-emerald-600 text-white shadow-sm" : isFullscreen ? "text-stone-300" : "text-stone-600"}`}>
              {i18nT("📐 45°")}
            </button>
          </div>

          <button onClick={toggleFullscreen} className={`px-3 py-1.5 rounded-2xl text-[11px] font-bold flex items-center gap-1 shadow-md ${isFullscreen ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? i18nT("Sair") : i18nT("Tela Toda")}</span>
          </button>
        </div>
      </div>

      {/* Canvas 3D */}
      <div className={isFullscreen ? "relative flex-1 w-full rounded-2xl overflow-hidden border border-stone-800" : "relative w-full h-80 sm:h-96 rounded-3xl overflow-hidden border border-emerald-100 shadow-inner bg-emerald-50/50"}>
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing touch-none" />

        {loadingModel && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-50/80 backdrop-blur-sm z-20 gap-2 text-emerald-900">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
            <span className="text-xs font-bold">{i18nT("A carregar modelo 3D...")}</span>
          </div>
        )}

        {loadError && (
          <div className="absolute inset-0 flex items-center justify-center bg-rose-50/90 z-20 p-4 text-center text-xs font-bold text-rose-700">
            {i18nT(loadError)}
          </div>
        )}

        {/* Botões rápidos */}
        <div className="absolute top-3 right-3 flex flex-col gap-1.5 z-10">
          <button onClick={() => setAutoRotate(!autoRotate)} className={`p-2 rounded-2xl shadow-md border text-xs font-bold ${autoRotate ? "bg-emerald-600 text-white border-emerald-700" : "bg-white/95 text-stone-700 border-stone-200"}`} title={i18nT("Girar")}>
            {autoRotate ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button onClick={handleResetFront} className="p-2 rounded-2xl bg-white/95 text-stone-700 shadow-md border border-stone-200" title={i18nT("Frente")}>
            <RotateCcw className="w-4 h-4" />
          </button>
          <button onClick={handleViewTop} className="p-2 rounded-2xl bg-white/95 text-emerald-700 shadow-md border border-stone-200" title={i18nT("De Cima")}>
            <Eye className="w-4 h-4" />
          </button>
          <button onClick={() => handleZoom(0.82)} className="p-2 rounded-2xl bg-white/95 text-stone-700 shadow-md border border-stone-200" title={i18nT("Aproximar")}>
            <ZoomIn className="w-4 h-4" />
          </button>
          <button onClick={() => handleZoom(1.22)} className="p-2 rounded-2xl bg-white/95 text-stone-700 shadow-md border border-stone-200" title={i18nT("Afastar")}>
            <ZoomOut className="w-4 h-4" />
          </button>
          <button onClick={() => setShowLabels(!showLabels)} className={`p-2 rounded-2xl shadow-md border text-[10px] font-bold ${showLabels ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-white/95 text-stone-500 border-stone-200"}`}>
            🏷️
          </button>
        </div>

        {/* Legenda clara */}
        <div className="absolute bottom-3 left-3 right-3 pointer-events-none flex justify-center">
          <div className="bg-white/94 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-stone-200 shadow-lg flex flex-wrap items-center justify-center gap-2 text-[10px] sm:text-[11px] font-bold pointer-events-auto">
            <span className="flex items-center gap-1.5 text-rose-700 bg-rose-50 px-2 py-0.5 rounded-xl border border-rose-200">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              {i18nT("Vermelho = Remover")}
            </span>
            <span className="flex items-center gap-1.5 text-amber-800 bg-amber-50 px-2 py-0.5 rounded-xl border border-amber-300">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-600" />
              {i18nT("✂️ Anel amarelo = Corte")}
            </span>
            <span className="flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-xl border border-emerald-200">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              {i18nT("Verde = Manter")}
            </span>
          </div>
        </div>
      </div>

      {/* Ajuda compacta */}
      <div className={`rounded-2xl p-3 border text-xs flex items-center gap-2.5 ${isFullscreen ? "bg-stone-900 border-stone-800 text-stone-300" : "bg-emerald-50/70 border-emerald-200/80 text-emerald-950"}`}>
        <span className="text-lg">💡</span>
        <span>
          {i18nT("Os ramos a vermelho nascem exatamente do ponto de inserção correto — corta no ")}
          <b>{i18nT("anel amarelo")}</b>{" "}
          {i18nT("e alterna em «Antes / Depois» para veres a copa ideal.")}
        </span>
      </div>
    </div>
  );
}
