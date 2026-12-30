import { useI18n } from "@/lib/I18nContext";
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw, Play, Pause, ZoomIn, ZoomOut, Eye, Maximize2, Minimize2, Scissors, CheckCircle2 } from "lucide-react";
import { getSpeciesVisual } from "./podaSpeciesVisuals";

// --- TEXTURAS PROCEDURAIS (Casca realista, solo fértil e relva) ---
function createBarkTexture(baseHex, accentHex, style = "furrowed") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const count = style === "smooth" ? 35 : style === "gnarled" ? 130 : 90;
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 256;
    const w = style === "gnarled" ? 2 + Math.random() * 5 : 1 + Math.random() * 3;
    ctx.strokeStyle = i % 3 === 0 ? accentHex : "rgba(255,245,230,0.08)";
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const wave = style === "gnarled" ? 16 : 5;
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
  tex.repeat.set(1, 2);
  return tex;
}

function createGrassTexture(topHex) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = topHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 450; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.08)" : "rgba(0,40,0,0.12)";
    ctx.beginPath();
    ctx.arc(x, y, 2 + Math.random() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createLabelSprite(text, {
  bgColor = "#ffffff",
  textColor = "#0f172a",
  borderColor = "#cbd5e1",
  icon = "",
  fontSize = 28,
  padding = 13
} = {}) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.font = font;
  const fullText = icon ? `${icon} ${text}` : text;
  const metrics = ctx.measureText(fullText);
  const width = Math.ceil(metrics.width + padding * 2.8);
  const height = Math.ceil(fontSize * 1.3 + padding * 1.6);

  canvas.width = width * 2;
  canvas.height = height * 2;
  ctx.scale(2, 2);

  ctx.shadowColor = "rgba(0,0,0,0.22)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  const r = 13;
  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(2, 2, width - 4, height - 4, r);
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = "transparent";
  ctx.font = font;
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  ctx.fillText(fullText, padding * 1.4, height / 2 + 1);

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

// Geometria de folha botânica realista (extrudada/curvada)
function createLeafGeometry(shape = "ovate") {
  const s = new THREE.Shape();
  if (shape === "lanceolate" || shape === "needle") {
    const w = shape === "needle" ? 0.032 : 0.068;
    s.moveTo(0, 0);
    s.quadraticCurveTo(w, 0.14, 0, 0.34);
    s.quadraticCurveTo(-w, 0.14, 0, 0);
  } else if (shape === "lobed") {
    s.moveTo(0, 0);
    s.bezierCurveTo(0.14, 0.04, 0.22, 0.14, 0.12, 0.2);
    s.bezierCurveTo(0.18, 0.28, 0.08, 0.36, 0, 0.3);
    s.bezierCurveTo(-0.08, 0.36, -0.18, 0.28, -0.12, 0.2);
    s.bezierCurveTo(-0.22, 0.14, -0.14, 0.04, 0, 0);
  } else {
    const w = shape === "broad" || shape === "rosette" ? 0.16 : 0.11;
    s.moveTo(0, 0);
    s.bezierCurveTo(w, 0.05, w * 1.15, 0.2, 0, 0.32);
    s.bezierCurveTo(-w * 1.15, 0.2, -w, 0.05, 0, 0);
  }
  const geo = new THREE.ShapeGeometry(s, 8);
  // Leve curvatura 3D para parecer viva e não chapada
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(y * 5) * 0.03 - Math.abs(x) * 0.12);
  }
  geo.computeVertexNormals();
  return geo;
}

// Ramo orgânico curvo e cónico com TubeGeometry
function createTaperedBranch(points, rStart, rEnd, material, radialSegments = 10, tubularSegments = 16) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const ringVerts = radialSegments + 1;
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const r = rStart + (rEnd - rStart) * Math.pow(t, 0.85);
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(idx, center.x + vx * r, center.y + vy * r, center.z + vz * r);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, curve };
}

// Fruto/flor 3D específico da espécie
function createFruitMesh(visual, scale = 1) {
  const g = new THREE.Group();
  const s = scale * (visual.fruitScale || 1);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visual.fruitColor),
    roughness: 0.28,
    metalness: 0.06
  });
  const secMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(visual.fruitSecondary || visual.fruitColor),
    roughness: 0.35
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 0.9 });

  switch (visual.fruitType) {
    case "pear":
    case "fig":
    case "quince": {
      const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), mat);
      bottom.scale.set(1, 0.95, 1);
      bottom.position.y = -0.05;
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), mat);
      top.scale.set(0.9, 1.25, 0.9);
      top.position.y = 0.07;
      g.add(bottom, top);
      break;
    }
    case "grape": {
      for (let row = 0; row < 4; row++) {
        const count = 4 - row;
        for (let i = 0; i < count; i++) {
          const berry = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), mat);
          const ang = (i / Math.max(1, count)) * Math.PI * 2 + row * 0.6;
          const rad = count > 1 ? 0.068 * (count / 3.2) : 0;
          berry.position.set(Math.cos(ang) * rad, -row * 0.088, Math.sin(ang) * rad);
          berry.castShadow = true;
          g.add(berry);
        }
      }
      break;
    }
    case "cherry": {
      [-0.08, 0.08].forEach((x) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), mat);
        b.position.set(x, -0.14, 0);
        g.add(b);
        const st = createTaperedBranch([new THREE.Vector3(x, -0.07, 0), new THREE.Vector3(0, 0.14, 0)], 0.01, 0.01, stemMat, 5, 4);
        g.add(st.mesh);
      });
      break;
    }
    case "lemon":
    case "olive":
    case "almond":
    case "plum": {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), mat);
      m.scale.set(0.85, 1.25, 0.85);
      m.rotation.z = 0.25;
      m.castShadow = true;
      g.add(m);
      break;
    }
    case "raspberry":
    case "blueberry": {
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), i % 2 === 0 ? mat : secMat);
        const ang = (i / 6) * Math.PI * 2;
        b.position.set(Math.cos(ang) * 0.055, (i % 2) * -0.05, Math.sin(ang) * 0.055);
        g.add(b);
      }
      break;
    }
    case "rose": {
      const outer = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), secMat);
      outer.scale.set(1.1, 0.72, 1.1);
      const inner = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 1), mat);
      inner.position.y = 0.04;
      g.add(outer, inner);
      break;
    }
    case "hydrangea": {
      const dome = new THREE.Group();
      for (let i = 0; i < 12; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), i % 2 === 0 ? mat : new THREE.MeshStandardMaterial({ color: visual.fruitHighlight, roughness: 0.4 }));
        const phi = Math.acos(1 - 2 * ((i + 0.5) / 12));
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        p.position.set(Math.sin(phi) * Math.cos(theta) * 0.14, Math.cos(phi) * 0.12, Math.sin(phi) * Math.sin(theta) * 0.14);
        dome.add(p);
      }
      g.add(dome);
      break;
    }
    case "lavender": {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 8), mat);
      spike.position.y = 0.17;
      g.add(spike);
      break;
    }
    case "courgette": {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.42, 12), mat);
      c.rotation.z = Math.PI / 2.6;
      g.add(c);
      break;
    }
    case "pumpkin": {
      for (let i = 0; i < 6; i++) {
        const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), mat);
        lobe.scale.set(0.75, 0.72, 1.05);
        lobe.rotation.y = (i / 6) * Math.PI * 2;
        g.add(lobe);
      }
      break;
    }
    case "melon": {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), mat);
      m.scale.set(1.18, 0.92, 1);
      g.add(m);
      break;
    }
    case "eggplant": {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), mat);
      b.scale.set(0.85, 1.55, 0.85);
      b.position.y = -0.1;
      g.add(b);
      break;
    }
    case "pepper": {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), mat);
      p.position.y = -0.06;
      g.add(p);
      break;
    }
    case "corn": {
      const cob = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.44, 12), mat);
      cob.rotation.z = -0.25;
      g.add(cob);
      break;
    }
    case "chestnut": {
      const burr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), secMat);
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), mat);
      nut.position.set(0.06, -0.03, 0.08);
      g.add(burr, nut);
      break;
    }
    default: {
      // Maçã, laranja, pêssego, tomate, damasco, clementina
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), mat);
      fruit.scale.set(1, 0.92, 1);
      fruit.castShadow = true;
      g.add(fruit);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 6), stemMat);
      stem.position.y = 0.14;
      g.add(stem);
      break;
    }
  }
  g.scale.setScalar(s);
  return g;
}

// Tesoura de poda 3D (bypass) + anel luminoso no ponto de corte
function createShearsMarker(pos, rotationY = 0) {
  const g = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.18 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.018), bladeMat);
  b1.rotation.z = Math.PI / 4.2;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.018), bladeMat);
  b2.rotation.z = -Math.PI / 4.2;
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), handleMat);
  r1.position.set(-0.17, -0.17, 0);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), handleMat);
  r2.position.set(0.17, -0.17, 0);
  const cutRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.028, 10, 24),
    new THREE.MeshBasicMaterial({ color: 0xff2222 })
  );
  cutRing.rotation.x = Math.PI / 2;
  g.add(b1, b2, r1, r2, cutRing);
  g.position.copy(pos);
  g.rotation.y = rotationY;
  return g;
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
  const prunedGroupRef = useRef(null);

  const [modelMode, setModelMode] = useState("canopy"); // 'canopy' | 'cut_angle'
  const [showPruned, setShowPruned] = useState(false); // false = Antes (mostra o que cortar), true = Depois (limpo)
  const [autoRotate, setAutoRotate] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Atualizar visibilidade das etiquetas
  useEffect(() => {
    if (!sceneRef.current) return;
    sceneRef.current.traverse((obj) => {
      if (obj instanceof THREE.Sprite) obj.visible = showLabels;
    });
  }, [showLabels]);

  // Atualizar visibilidade dos ramos a remover ("Antes" vs "Depois")
  useEffect(() => {
    if (prunedGroupRef.current) {
      prunedGroupRef.current.visible = !showPruned;
    }
  }, [showPruned]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;

    // 1. Cena iluminada com céu natural de pomar
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(visual.skyBottom || "#ecfdf5");
    scene.fog = new THREE.FogExp2(visual.skyBottom || "#ecfdf5", 0.026);

    // 2. Câmara
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    cameraRef.current = camera;
    if (modelMode === "cut_angle") {
      camera.position.set(0.3, 2.7, 5.4);
    } else {
      camera.position.set(0.8, 3.8, 7.6);
    }

    // 3. Renderer com tone mapping suave
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    rendererRef.current = renderer;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.replaceChildren(renderer.domElement);

    // 4. Controlos
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 + 0.04;
    controls.minDistance = 1.9;
    controls.maxDistance = 15;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.25;
    controls.target.set(0, modelMode === "cut_angle" ? 1.5 : 2.1, 0);
    controls.update();

    // 5. Iluminação realista de 3 pontos (Céu/Relva + Sol + Contraluz)
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x3f6212, 1.15);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff7ed, 2.1);
    sun.position.set(6, 13, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xbae6fd, 0.75);
    rim.position.set(-7, 6, -6);
    scene.add(rim);

    // 6. Canteiro de pomar com texturas procedurais
    const barkTex = createBarkTexture(visual.barkColor, visual.barkAccent, visual.barkStyle);
    const grassTex = createGrassTexture(visual.soilTop);

    const orchardBed = new THREE.Group();
    scene.add(orchardBed);
    const soilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.75, 0.45, 40),
      new THREE.MeshStandardMaterial({ color: visual.soilEarth, roughness: 0.96 })
    );
    soilMesh.position.y = -0.22;
    soilMesh.receiveShadow = true;
    orchardBed.add(soilMesh);

    const grassMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(4.42, 4.42, 0.06, 40),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.85 })
    );
    grassMesh.position.y = 0.01;
    grassMesh.receiveShadow = true;
    orchardBed.add(grassMesh);

    // Pedras naturais e tufos de erva
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.78 });
    for (let i = 0; i < 9; i++) {
      const sGeo = new THREE.DodecahedronGeometry(0.11 + (i % 3) * 0.04, 1);
      sGeo.scale(1.3, 0.55, 1);
      const st = new THREE.Mesh(sGeo, stoneMat);
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const d = 1.0 + (i % 2) * 1.4;
      st.position.set(Math.cos(a) * d, 0.04, Math.sin(a) * d);
      st.castShadow = true;
      orchardBed.add(st);
    }

    // 7. Materiais botânicos
    const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.88, metalness: 0.02 });
    const leafMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(visual.leafColor), roughness: 0.55, side: THREE.DoubleSide });
    const leafLightMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(visual.leafLight), roughness: 0.5, side: THREE.DoubleSide });
    const cutBranchMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.38,
      roughness: 0.35,
      transparent: true,
      opacity: 0.88
    });
    const cutLeafMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0x991b1b,
      emissiveIntensity: 0.25,
      roughness: 0.5,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide
    });

    const leafGeo = createLeafGeometry(visual.leafShape);
    const keepGroup = new THREE.Group();
    const prunedGroup = new THREE.Group();
    const swayGroup = new THREE.Group();
    prunedGroupRef.current = prunedGroup;
    prunedGroup.visible = !showPruned;
    scene.add(keepGroup);
    scene.add(prunedGroup);
    keepGroup.add(swayGroup);

    function addLeafRosette(parent, pos, count = 12, radius = 0.55, scale = 1.0, isCut = false) {
      const cluster = new THREE.Group();
      for (let i = 0; i < count; i++) {
        const l = new THREE.Mesh(leafGeo, isCut ? cutLeafMat : i % 2 === 0 ? leafMat : leafLightMat);
        const phi = (i / count) * Math.PI * 2;
        const elev = (i % 3) * 0.28 - 0.15;
        l.position.set(
          Math.cos(phi) * radius * (0.35 + (i % 3) * 0.28),
          elev * radius,
          Math.sin(phi) * radius * (0.35 + (i % 3) * 0.28)
        );
        l.rotation.set(0.35 + (i % 3) * 0.3, phi + Math.PI / 2, (Math.random() - 0.5) * 0.4);
        l.scale.setScalar(scale * (0.95 + (i % 3) * 0.22));
        l.castShadow = !isCut;
        cluster.add(l);
      }
      cluster.position.copy(pos);
      parent.add(cluster);
    }

    function addCutBranch(points, r1, r2, shearsAt, rotY = 0) {
      const b = createTaperedBranch(points, r1, r2, cutBranchMat, 8, 12);
      prunedGroup.add(b.mesh);
      const tip = points[points.length - 1];
      addLeafRosette(prunedGroup, tip, 7, 0.32, 0.85, true);
      prunedGroup.add(createShearsMarker(shearsAt, rotY));
    }

    // === CONSTRUÇÃO CONFORME O MODO E A ESPÉCIE ===
    if (modelMode === "cut_angle") {
      orchardBed.visible = false;
      const stem = createTaperedBranch([new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0.05, 1.0, 0), new THREE.Vector3(0, 2.2, 0)], 0.44, 0.38, trunkMat, 16, 14);
      keepGroup.add(stem.mesh);
      const top = createTaperedBranch([new THREE.Vector3(0, 2.15, 0), new THREE.Vector3(0.28, 2.62, 0)], 0.38, 0.34, trunkMat, 16, 6);
      keepGroup.add(top.mesh);
      const cutFace = new THREE.Mesh(
        new THREE.CircleGeometry(0.41, 32),
        new THREE.MeshStandardMaterial({ color: visual.woodInner, roughness: 0.35 })
      );
      cutFace.position.set(0.14, 2.48, 0);
      cutFace.rotation.set(-Math.PI / 4, 0, 0);
      cutFace.rotateY(Math.PI / 2);
      keepGroup.add(cutFace);
      const bud = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.45, 14), leafLightMat);
      bud.position.set(0.44, 1.88, 0.04);
      bud.rotation.z = -Math.PI / 3;
      keepGroup.add(bud);
      const dropMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.6 });
      [-0.36, -0.42, -0.35].forEach((x, idx) => {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), dropMat);
        drop.position.set(x, 2.15 - idx * 0.42, 0.05);
        keepGroup.add(drop);
      });
      if (showLabels) {
        const l1 = createLabelSprite("CORTE A 45° (Bisel)", { bgColor: "#15803d", textColor: "#fff", borderColor: "#22c55e", icon: "✅" });
        l1.position.set(0.1, 3.18, 0);
        scene.add(l1);
        const l2 = createLabelSprite("Gema exterior (5 mm)", { bgColor: "#ecfdf5", textColor: "#047857", borderColor: "#6ee7b7", icon: "🌿" });
        l2.position.set(1.9, 1.9, 0);
        scene.add(l2);
        const l3 = createLabelSprite("Água escorre fora", { bgColor: "#f0f9ff", textColor: "#0369a1", borderColor: "#7dd3fc", icon: "💧" });
        l3.position.set(-1.7, 1.55, 0);
        scene.add(l3);
      }
    } else if (visual.archetype === "grapevine_winter" || visual.archetype === "grapevine_green") {
      // === VIDEIRA EM CORDÃO REALISTA ===
      const postMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
      [-2.8, 2.8].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.6, 10), postMat);
        post.position.set(px, 1.3, 0);
        post.castShadow = true;
        keepGroup.add(post);
      });
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 5.6, 6), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9 }));
      wire.position.set(0, 1.65, 0);
      wire.rotation.z = Math.PI / 2;
      keepGroup.add(wire);

      const trunk = createTaperedBranch([new THREE.Vector3(-0.1, 0, 0), new THREE.Vector3(0.08, 0.9, 0.08), new THREE.Vector3(0, 1.65, 0)], 0.24, 0.17, trunkMat, 12, 16);
      keepGroup.add(trunk.mesh);
      const armL = createTaperedBranch([new THREE.Vector3(0, 1.65, 0), new THREE.Vector3(-1.2, 1.68, 0.06), new THREE.Vector3(-2.35, 1.63, 0)], 0.16, 0.1, trunkMat);
      const armR = createTaperedBranch([new THREE.Vector3(0, 1.65, 0), new THREE.Vector3(1.2, 1.62, -0.05), new THREE.Vector3(2.35, 1.65, 0)], 0.16, 0.1, trunkMat);
      keepGroup.add(armL.mesh, armR.mesh);

      [-1.55, -0.65, 0.75, 1.65].forEach((x, idx) => {
        const spur = createTaperedBranch([new THREE.Vector3(x, 1.64, 0), new THREE.Vector3(x + 0.08, 2.22, 0.08)], 0.08, 0.055, trunkMat);
        keepGroup.add(spur.mesh);
        addLeafRosette(swayGroup, new THREE.Vector3(x + 0.08, 2.28, 0.08), 8, 0.28, 1.0);
        const grape = createFruitMesh(visual, 1.0);
        grape.position.set(x + 0.1, 1.48, 0.2);
        swayGroup.add(grape);
      });

      [-1.1, 0.08, 1.2].forEach((x, idx) => {
        addCutBranch([new THREE.Vector3(x, 1.65, 0), new THREE.Vector3(x - 0.18, 2.75, 0.16), new THREE.Vector3(x - 0.3, 3.65, 0.28)], 0.08, 0.032, new THREE.Vector3(x - 0.05, 1.82, 0.06), idx);
      });
      addCutBranch([new THREE.Vector3(0.08, 0.7, 0.06), new THREE.Vector3(0.65, 1.05, 0.26), new THREE.Vector3(1.0, 1.35, 0.36)], 0.07, 0.03, new THREE.Vector3(0.24, 0.8, 0.12), 0.5);

      if (showLabels) {
        const l1 = createLabelSprite("CORTAR: Varas Velhas", { bgColor: "#dc2626", textColor: "#fff", borderColor: "#b91c1c", icon: "✂️" });
        l1.position.set(0, 3.95, 0.2);
        scene.add(l1);
        const l2 = createLabelSprite("MANTER: Talões + Cachos", { bgColor: "#15803d", textColor: "#fff", borderColor: "#16a34a", icon: "🍇" });
        l2.position.set(-1.6, 2.65, 0);
        scene.add(l2);
      }
    } else if (visual.archetype === "solanaceae") {
      // === TOMATEIRO / PIMENTEIRO / BERINGELA ===
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 3.8, 8), new THREE.MeshStandardMaterial({ color: 0x9a6b32, roughness: 0.9 }));
      stake.position.set(-0.18, 1.9, -0.05);
      keepGroup.add(stake);

      const mainStem = createTaperedBranch([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.06, 1.4, 0.05), new THREE.Vector3(-0.04, 2.8, 0.02), new THREE.Vector3(0.05, 3.55, 0)], 0.11, 0.045, leafMat);
      keepGroup.add(mainStem.mesh);

      [[1.25, -0.85, 0.2], [1.9, 0.9, -0.15], [2.65, -0.7, -0.18], [3.1, 0.65, 0.18]].forEach(([y, x, z], i) => {
        const b = createTaperedBranch([new THREE.Vector3(0, y, 0), new THREE.Vector3(x * 0.6, y + 0.08, z * 0.6), new THREE.Vector3(x, y - 0.12, z)], 0.045, 0.022, leafMat);
        keepGroup.add(b.mesh);
        addLeafRosette(swayGroup, new THREE.Vector3(x, y - 0.1, z), 9, 0.34, 1.0);
        const f = createFruitMesh(visual, 1.0);
        f.position.set(x * 0.58, y - 0.18, z + 0.12);
        swayGroup.add(f);
      });

      // Ladrões nas axilas (45°) + folhas baixas a tocar o solo
      addCutBranch([new THREE.Vector3(0.03, 1.25, 0.03), new THREE.Vector3(0.55, 1.85, 0.28), new THREE.Vector3(0.9, 2.35, 0.45)], 0.042, 0.02, new THREE.Vector3(0.22, 1.45, 0.12), 0.2);
      addCutBranch([new THREE.Vector3(-0.02, 0.52, 0.02), new THREE.Vector3(-0.68, 0.34, 0.22), new THREE.Vector3(-1.02, 0.14, 0.32)], 0.038, 0.018, new THREE.Vector3(-0.22, 0.46, 0.08), 1.1);
      addCutBranch([new THREE.Vector3(0.02, 0.46, -0.02), new THREE.Vector3(0.7, 0.28, -0.2), new THREE.Vector3(0.98, 0.12, -0.3)], 0.038, 0.018, new THREE.Vector3(0.24, 0.4, -0.08), 2.1);

      if (showLabels) {
        const l1 = createLabelSprite("CORTAR: Ladrão (45°) + Base", { bgColor: "#dc2626", textColor: "#fff", borderColor: "#b91c1c", icon: "✂️" });
        l1.position.set(0.95, 2.55, 0.4);
        scene.add(l1);
        const l2 = createLabelSprite(`MANTER: ${visual.displayName}`, { bgColor: "#15803d", textColor: "#fff", borderColor: "#22c55e", icon: "🌿" });
        l2.position.set(-0.9, 2.95, 0);
        scene.add(l2);
      }
    } else if (visual.archetype === "berry_canes" || visual.archetype === "rose_shrub" || visual.archetype === "hydrangea_shrub") {
      // === ARBUSTOS E CANAS (Framboesa, Mirtilo, Roseira, Hortênsia) ===
      const keptAngs = [-0.55, 0.05, 0.55];
      keptAngs.forEach((a, i) => {
        const top = new THREE.Vector3(Math.sin(a) * 1.15, 2.7 + (i === 1 ? 0.3 : 0), (i - 1) * 0.45);
        const cane = createTaperedBranch([new THREE.Vector3(Math.sin(a) * 0.25, 0, (i - 1) * 0.12), new THREE.Vector3(Math.sin(a) * 0.72, 1.45, (i - 1) * 0.32), top], 0.08, 0.04, trunkMat);
        keepGroup.add(cane.mesh);
        addLeafRosette(swayGroup, new THREE.Vector3(Math.sin(a) * 0.78, 1.55, (i - 1) * 0.32), 10, 0.36, 0.95);
        const bloom = createFruitMesh(visual, 1.15);
        bloom.position.copy(top);
        swayGroup.add(bloom);
      });
      // Canas velhas/secas a remover
      addCutBranch([new THREE.Vector3(-0.42, 0, 0.1), new THREE.Vector3(-1.05, 1.25, 0.22), new THREE.Vector3(-1.45, 2.45, 0.3)], 0.075, 0.032, new THREE.Vector3(-0.48, 0.18, 0.12), 0.1);
      addCutBranch([new THREE.Vector3(0.45, 0, -0.1), new THREE.Vector3(1.12, 1.22, -0.25), new THREE.Vector3(1.5, 2.35, -0.3)], 0.075, 0.032, new THREE.Vector3(0.52, 0.18, -0.12), 2.1);

      if (showLabels) {
        const l1 = createLabelSprite("CORTAR: Canas Velhas (0 cm)", { bgColor: "#dc2626", textColor: "#fff", borderColor: "#b91c1c", icon: "✂️" });
        l1.position.set(-1.3, 2.75, 0.3);
        scene.add(l1);
        const l2 = createLabelSprite("MANTER: Varas Jovens", { bgColor: "#15803d", textColor: "#fff", borderColor: "#22c55e", icon: "🌿" });
        l2.position.set(0.35, 3.25, 0);
        scene.add(l2);
      }
    } else if (visual.archetype === "root_row" || visual.archetype === "allium_row" || visual.archetype === "leaf_greens" || visual.archetype === "brassica" || visual.archetype === "herb_bush" || visual.archetype === "cucurbit" || visual.archetype === "legume_cereal" || visual.archetype === "lavender_mound") {
      // === CULTURAS DE HORTA & LAVANDA ===
      const xs = [-1.6, 0, 1.6];
      xs.forEach((x) => {
        if (visual.archetype === "lavender_mound") {
          const mound = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), leafMat);
          mound.position.set(x * 0.55, 0.05, 0);
          keepGroup.add(mound);
          if (x === 0) {
            for (let i = 0; i < 9; i++) {
              const ang = (i / 9) * Math.PI * 2;
              const spike = createFruitMesh(visual, 1.15);
              spike.position.set(Math.cos(ang) * 0.5, 0.92, Math.sin(ang) * 0.45);
              prunedGroup.add(spike);
            }
          }
        } else {
          addLeafRosette(swayGroup, new THREE.Vector3(x, 0.35, 0), 14, 0.58, 1.25);
          if (visual.fruitType !== "leaf" && visual.fruitType !== "herb") {
            const f = createFruitMesh(visual, 1.15);
            f.position.set(x, visual.archetype === "root_row" || visual.archetype === "allium_row" ? 0.14 : 0.42, 0.1);
            swayGroup.add(f);
          }
        }
      });

      // Plântulas intermédias a desbastar (monda)
      if (visual.archetype !== "lavender_mound") {
        [-0.8, 0.8].forEach((rx, idx) => {
          addLeafRosette(prunedGroup, new THREE.Vector3(rx, 0.25, 0.08), 8, 0.36, 0.88, true);
          prunedGroup.add(createShearsMarker(new THREE.Vector3(rx, 0.58, 0.1), idx));
        });
      }

      if (showLabels) {
        const l1 = createLabelSprite(visual.archetype === "lavender_mound" ? "CORTAR: 1/3 Superior" : "DESBASTAR (Monda)", { bgColor: "#dc2626", textColor: "#fff", borderColor: "#b91c1c", icon: "✂️" });
        l1.position.set(-0.8, 1.55, 0.2);
        scene.add(l1);
        const l2 = createLabelSprite(`MANTER: ${visual.displayName}`, { bgColor: "#15803d", textColor: "#fff", borderColor: "#22c55e", icon: "🌿" });
        l2.position.set(1.5, 1.35, 0);
        scene.add(l2);
      }
    } else {
      // === ÁRVORE COMPLETA ORGÂNICA (Macieira, Pereira, Oliveira, Citrinos, Pessegueiro, Cerejeira, Figueira, Castanheiro...) ===
      const isOlive = visual.archetype === "olive_gnarled" || visual.archetype === "olive_suckers";
      const isCitrus = visual.archetype === "citrus_dome";

      // Raízes estruturais
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const root = createTaperedBranch(
          [new THREE.Vector3(0, 0.42, 0), new THREE.Vector3(Math.cos(a) * 0.52, 0.18, Math.sin(a) * 0.52), new THREE.Vector3(Math.cos(a) * 0.92, -0.02, Math.sin(a) * 0.92)],
          0.18, 0.06, trunkMat, 8, 8
        );
        keepGroup.add(root.mesh);
      }

      // Tronco principal orgânico com ligeira curvatura natural
      const trunkPts = isOlive
        ? [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.12, 0.72, 0.08), new THREE.Vector3(0.06, 1.48, -0.04)]
        : [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.78, 0.03), new THREE.Vector3(0, 1.52, 0)];
      const trunk = createTaperedBranch(trunkPts, isOlive ? 0.4 : 0.34, isOlive ? 0.3 : 0.25, trunkMat, 14, 16);
      keepGroup.add(trunk.mesh);

      // 4 pernadas mestras + ramificações secundárias + folhagem + frutos da espécie
      const angles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
      angles.forEach((ang, i) => {
        const midX = Math.cos(ang) * (isCitrus ? 1.15 : 1.08);
        const midZ = Math.sin(ang) * (isCitrus ? 1.15 : 1.08);
        const tipX = Math.cos(ang) * (isCitrus ? 1.95 : 2.15);
        const tipZ = Math.sin(ang) * (isCitrus ? 1.95 : 2.15);
        const tipY = isCitrus ? 2.55 : 2.95 + (i % 2) * 0.18;

        const mainB = createTaperedBranch(
          [new THREE.Vector3(0, 1.45, 0), new THREE.Vector3(midX, 2.08, midZ), new THREE.Vector3(tipX, tipY, tipZ)],
          0.17, 0.085, trunkMat, 10, 14
        );
        keepGroup.add(mainB.mesh);

        // 2 ramos secundários laterais por pernada
        [-0.45, 0.45].forEach((offset, sIdx) => {
          const sa = ang + offset;
          const sx = Math.cos(sa) * 2.45;
          const sz = Math.sin(sa) * 2.45;
          const sy = tipY + (sIdx === 0 ? 0.42 : -0.18);
          const sub = createTaperedBranch(
            [new THREE.Vector3(midX, 2.08, midZ), new THREE.Vector3((midX + sx) * 0.5, (2.08 + sy) * 0.5 + 0.15, (midZ + sz) * 0.5), new THREE.Vector3(sx, sy, sz)],
            0.095, 0.04, trunkMat, 8, 10
          );
          keepGroup.add(sub.mesh);
          addLeafRosette(swayGroup, new THREE.Vector3(sx, sy, sz), isCitrus ? 18 : 14, isCitrus ? 0.62 : 0.56, 1.05);

          // Fruto real pendurado
          const f = createFruitMesh(visual, 1.0);
          f.position.set(sx * 0.92, sy - 0.24, sz * 0.92);
          swayGroup.add(f);
        });

        addLeafRosette(swayGroup, new THREE.Vector3(tipX, tipY + 0.1, tipZ), 16, 0.58, 1.1);
        const fTip = createFruitMesh(visual, 1.08);
        fTip.position.set(tipX * 0.95, tipY - 0.2, tipZ * 0.95);
        swayGroup.add(fTip);
      });

      // Ramos a REMOVER (em vermelho pulsante + tesoura + anel de corte!)
      if (visual.archetype !== "olive_suckers") {
        // Ladrões verticais no centro da taça
        addCutBranch([new THREE.Vector3(0.08, 1.5, 0.06), new THREE.Vector3(0.18, 2.95, 0.12), new THREE.Vector3(0.14, 4.25, 0.08)], 0.11, 0.04, new THREE.Vector3(0.12, 1.78, 0.08), 0);
        addCutBranch([new THREE.Vector3(-0.1, 1.52, -0.06), new THREE.Vector3(-0.28, 2.8, -0.18), new THREE.Vector3(-0.34, 3.85, -0.22)], 0.1, 0.038, new THREE.Vector3(-0.18, 1.78, -0.1), 1.4);
        // Ramo cruzado ao interior
        addCutBranch([new THREE.Vector3(1.05, 2.08, 1.0), new THREE.Vector3(0.1, 2.42, 0.2), new THREE.Vector3(-0.82, 2.68, -0.58)], 0.085, 0.035, new THREE.Vector3(0.84, 2.15, 0.8), 2.2);
      }

      // Ladrões basais de raiz
      addCutBranch([new THREE.Vector3(0.14, 0.16, 0.18), new THREE.Vector3(0.68, 0.72, 0.56), new THREE.Vector3(1.05, 1.25, 0.82)], 0.08, 0.032, new THREE.Vector3(0.28, 0.34, 0.28), 0.7);
      addCutBranch([new THREE.Vector3(-0.18, 0.14, -0.15), new THREE.Vector3(-0.72, 0.68, -0.52), new THREE.Vector3(-1.05, 1.18, -0.78)], 0.08, 0.032, new THREE.Vector3(-0.32, 0.32, -0.26), 2.5);

      if (showLabels) {
        const lCut = createLabelSprite(visual.archetype === "olive_suckers" ? "CORTAR: Ladrões da Raiz" : "CORTAR: Ladrões & Cruzados", { bgColor: "#dc2626", textColor: "#fff", borderColor: "#b91c1c", icon: "✂️" });
        lCut.position.set(0.15, visual.archetype === "olive_suckers" ? 1.55 : 4.58, 0.1);
        scene.add(lCut);

        const lKeep = createLabelSprite(`MANTER: ${visual.displayName}`, { bgColor: "#15803d", textColor: "#fff", borderColor: "#22c55e", icon: "🌿" });
        lKeep.position.set(2.35, 3.45, 1.85);
        scene.add(lKeep);

        const lSun = createLabelSprite("Centro Aberto ao Sol", { bgColor: "#fef3c7", textColor: "#92400e", borderColor: "#f59e0b", icon: "☀️" });
        lSun.position.set(0, 2.35, 0);
        scene.add(lSun);
      }
    }

    // Loop de animação com brisa suave + pulso nos ramos a remover
    const clock = new THREE.Clock();
    function animate() {
      reqIdRef.current = requestAnimationFrame(animate);
      controls.update();
      const t = clock.getElapsedTime();
      cutBranchMat.emissiveIntensity = 0.28 + 0.28 * Math.sin(t * 3.8);
      swayGroup.rotation.z = Math.sin(t * 0.9) * 0.008;
      swayGroup.rotation.x = Math.cos(t * 0.7) * 0.006;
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
      ro.disconnect();
      window.removeEventListener("resize", handleResize);
      if (reqIdRef.current) cancelAnimationFrame(reqIdRef.current);
      controls.dispose();
      renderer.dispose();
      barkTex.dispose();
      grassTex.dispose();
      leafGeo.dispose();
    };
  }, [poda?.id, diagramType, modelMode, autoRotate, showLabels, name]);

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
    if (modelMode === "cut_angle") {
      cameraRef.current.position.set(0.3, 2.7, 5.4);
      controlsRef.current.target.set(0, 1.5, 0);
    } else {
      cameraRef.current.position.set(0.8, 3.8, 7.6);
      controlsRef.current.target.set(0, 2.1, 0);
    }
    controlsRef.current.update();
  }

  function handleViewTop() {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(0, 9.2, 0.1);
    controlsRef.current.target.set(0, 1.8, 0);
    controlsRef.current.update();
  }

  function handleZoom(factor) {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.multiplyScalar(factor);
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
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center font-extrabold text-sm shadow-md shadow-emerald-200">
            3D
          </div>
          <div>
            <h4 className={`font-extrabold text-sm sm:text-base leading-tight ${isFullscreen ? "text-white" : "text-stone-800"}`}>
              {i18nT(name || visual.displayName)} — {i18nT("Modelo 3D Realista")}
            </h4>
            <p className={`text-[11px] sm:text-xs ${isFullscreen ? "text-stone-400" : "text-stone-500"}`}>
              {i18nT("Tronco, ramos, folhas e frutos fiéis à espécie — gira em 360°")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Toggle Antes / Depois da Poda */}
          <div className={`flex items-center gap-1 p-1 rounded-2xl border ${isFullscreen ? "bg-stone-900 border-stone-800" : "bg-stone-100 border-stone-200"}`}>
            <button
              type="button"
              onClick={() => setShowPruned(false)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all ${!showPruned ? "bg-rose-600 text-white shadow-sm" : isFullscreen ? "text-stone-300" : "text-stone-600"}`}
            >
              <Scissors className="w-3 h-3" />
              <span>{i18nT("Antes")}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPruned(true)}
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
      <div className={isFullscreen ? "relative flex-1 w-full rounded-2xl overflow-hidden border border-stone-800" : "relative w-full h-80 sm:h-96 rounded-3xl overflow-hidden border border-emerald-100 shadow-inner"}>
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing touch-none" />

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
          <button onClick={() => handleZoom(0.85)} className="p-2 rounded-2xl bg-white/95 text-stone-700 shadow-md border border-stone-200" title={i18nT("Aproximar")}>
            <ZoomIn className="w-4 h-4" />
          </button>
          <button onClick={() => handleZoom(1.18)} className="p-2 rounded-2xl bg-white/95 text-stone-700 shadow-md border border-stone-200" title={i18nT("Afastar")}>
            <ZoomOut className="w-4 h-4" />
          </button>
          <button onClick={() => setShowLabels(!showLabels)} className={`p-2 rounded-2xl shadow-md border text-[10px] font-bold ${showLabels ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-white/95 text-stone-500 border-stone-200"}`}>
            🏷️
          </button>
        </div>

        {/* Legenda clara */}
        <div className="absolute bottom-3 left-3 right-3 pointer-events-none flex justify-center">
          <div className="bg-white/92 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-stone-200 shadow-lg flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold pointer-events-auto">
            <span className="flex items-center gap-1.5 text-rose-700 bg-rose-50 px-2 py-0.5 rounded-xl border border-rose-200">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              {i18nT("✂️ Vermelho = Cortar")}
            </span>
            <span className="flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-xl border border-emerald-200">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              {i18nT("🌿 Verde = Manter")}
            </span>
          </div>
        </div>
      </div>

      {/* Ajuda compacta */}
      <div className={`rounded-2xl p-3 border text-xs flex items-center gap-2.5 ${isFullscreen ? "bg-stone-900 border-stone-800 text-stone-300" : "bg-emerald-50/70 border-emerald-200/80 text-emerald-950"}`}>
        <span className="text-lg">💡</span>
        <span>
          {i18nT("Usa o botão")} <b>{i18nT("Antes / Depois")}</b> {i18nT("para comparar a planta antes e depois da poda.")}{" "}
          {i18nT(visual.legendCut)}.
        </span>
      </div>
    </div>
  );
}
