import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Eye, RotateCcw } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n.ts';

export type Glassware3DPreset =
  | 'weighted_tube'
  | 'titration_bench'
  | 'optics_ray'
  | 'calorimeter_3d'
  | 'pendulum_3d'
  | 'electrochem_3d';

export interface Glassware3DViewProps {
  preset: Glassware3DPreset;
  accentColor?: number;
  secondaryColor?: number;
  liquidLevel?: number;
  angleDeg?: number;
  jacketOn?: boolean;
  caption?: string;
}

type CameraViewKey = 'overview' | 'meniscus' | 'top';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const software = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return software;
  } catch {
    return true;
  }
}

function createGraduationTexture(renderer: THREE.WebGLRenderer, maxLabel = 1000): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.font = 'bold 18px monospace';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 20; i++) {
      const y = 468 - (i / 20) * 420;
      const major = i % 4 === 0;
      ctx.lineWidth = major ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(96, y);
      ctx.lineTo(major ? 148 : 124, y);
      ctx.stroke();
      if (major && i > 0) {
        const val = Math.round((i / 20) * maxLabel);
        ctx.fillText(String(val), 156, y);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

const CAMERA_PRESETS: Record<
  Glassware3DPreset,
  Record<CameraViewKey, { pos: [number, number, number]; target: [number, number, number] }>
> = {
  weighted_tube: {
    overview: { pos: [3.2, 2.5, 4.1], target: [0, 1.0, 0] },
    meniscus: { pos: [0.3, 1.45, 2.5], target: [0, 1.35, 0] },
    top: { pos: [0.1, 4.4, 1.4], target: [0, 0.9, 0] },
  },
  titration_bench: {
    overview: { pos: [3.6, 2.7, 4.6], target: [0, 1.3, 0] },
    meniscus: { pos: [0.2, 2.1, 2.3], target: [0.35, 2.05, 0] },
    top: { pos: [0.4, 4.7, 1.8], target: [0.35, 0.8, 0] },
  },
  optics_ray: {
    overview: { pos: [3.2, 2.8, 3.8], target: [0, 0.55, 0] },
    meniscus: { pos: [0, 1.35, 3.3], target: [0, 0.7, 0] },
    top: { pos: [0.05, 4.6, 0.5], target: [0, 0.5, 0] },
  },
  calorimeter_3d: {
    overview: { pos: [2.9, 2.3, 3.4], target: [0, 0.75, 0] },
    meniscus: { pos: [0.1, 1.65, 2.4], target: [0, 0.9, 0] },
    top: { pos: [0.1, 4.1, 1.1], target: [0, 0.6, 0] },
  },
  pendulum_3d: {
    overview: { pos: [3.4, 2.4, 4.4], target: [0, 1.35, 0] },
    meniscus: { pos: [0.05, 1.45, 3.8], target: [0, 1.35, 0] },
    top: { pos: [0.2, 4.6, 1.8], target: [0, 1.1, 0] },
  },
  electrochem_3d: {
    overview: { pos: [0.2, 2.5, 4.4], target: [0, 0.95, 0] },
    meniscus: { pos: [0.0, 1.45, 3.2], target: [0, 0.95, 0] },
    top: { pos: [0.0, 4.4, 1.3], target: [0, 0.75, 0] },
  },
};

export const Glassware3DView: React.FC<Glassware3DViewProps> = ({
  preset,
  accentColor = 0x38bdf8,
  secondaryColor = 0x10b981,
  liquidLevel = 0.65,
  angleDeg = 35,
  jacketOn = true,
  caption,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [camKey, setCamKey] = useState<CameraViewKey>('overview');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const camTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS[preset].overview.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS[preset].overview.target),
    active: false,
  });
  const requestRenderRef = useRef<() => void>(() => {});

  // Live handles so props update without tearing down WebGL scene
  const liveHandlesRef = useRef<{
    liquidMat?: THREE.MeshPhysicalMaterial;
    secondaryLiquidMat?: THREE.MeshPhysicalMaterial;
    tubeGroup?: THREE.Group;
    burLiq?: THREE.Mesh;
    telGroup?: THREE.Group;
    rayOutPivot?: THREE.Group;
    jacketGroup?: THREE.Group;
    pendPivot?: THREE.Group;
    pendString?: THREE.Mesh;
    pendBob?: THREE.Mesh;
  }>({});

  const liveValuesRef = useRef({
    accentColor,
    secondaryColor,
    liquidLevel,
    angleDeg,
    jacketOn,
  });
  liveValuesRef.current = {
    accentColor,
    secondaryColor,
    liquidLevel,
    angleDeg,
    jacketOn,
  };

  const selectCameraPreset = (nextKey: CameraViewKey) => {
    setCamKey(nextKey);
    const p = CAMERA_PRESETS[preset][nextKey];
    camTargetRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
      active: true,
    };
    requestRenderRef.current();
  };

  useEffect(() => {
    const p = CAMERA_PRESETS[preset].overview;
    setCamKey('overview');
    camTargetRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
      active: false,
    };

    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    setWebglUnavailable(false);
    const width = Math.max(300, container.clientWidth);
    const height = 320;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09101d);
    scene.fog = new THREE.FogExp2(0x09101d, 0.045);

    let pmrem: THREE.PMREMGenerator | null = null;
    let envTex: THREE.Texture | null = null;
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    } catch {
      // fallback without PMREM
    }

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(...p.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...p.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.6;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI * 0.49;

    const hemi = new THREE.HemisphereLight(0xcbe6ff, 0x1e293b, 0.95);
    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.55);
    keyLight.position.set(4.5, 7, 4.5);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.7);
    rimLight.position.set(-4, 3, -3.5);
    scene.add(hemi, keyLight, rimLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const benchGeo = track(new THREE.CylinderGeometry(4.6, 4.7, 0.12, 48));
    const benchMat = track(new THREE.MeshStandardMaterial({ color: 0x1e2536, roughness: 0.72, metalness: 0.12 }));
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.y = -0.06;
    bench.receiveShadow = true;
    scene.add(bench);

    const shadowPlaneGeo = track(new THREE.CircleGeometry(1.7, 36));
    const shadowPlaneMat = track(
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.48, depthWrite: false })
    );
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.005;
    scene.add(shadowPlane);

    const glassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe6f4ff,
        roughness: 0.08,
        metalness: 0,
        opacity: 0.3,
        transparent: true,
        clearcoat: 0.9,
        depthWrite: false,
      })
    );

    const metalMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.88 }));
    const darkIronMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.4 }));
    const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.78 }));
    const copperMat = track(new THREE.MeshStandardMaterial({ color: 0xc26d3b, roughness: 0.28, metalness: 0.86 }));
    const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x92582c, roughness: 0.68, metalness: 0.05 }));

    const vals = liveValuesRef.current;
    const liquidMat = track(
      new THREE.MeshPhysicalMaterial({
        color: vals.accentColor,
        roughness: 0.1,
        metalness: 0.02,
        opacity: 0.72,
        transparent: true,
      })
    );
    const secondaryLiquidMat = track(
      new THREE.MeshPhysicalMaterial({
        color: vals.secondaryColor,
        roughness: 0.1,
        metalness: 0.02,
        opacity: 0.72,
        transparent: true,
      })
    );

    const handles: typeof liveHandlesRef.current = {
      liquidMat,
      secondaryLiquidMat,
    };

    const gradTex = track(createGraduationTexture(renderer, preset === 'titration_bench' ? 50 : 1000));
    const gradMat = track(
      new THREE.MeshBasicMaterial({ map: gradTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );

    if (preset === 'weighted_tube') {
      const group = new THREE.Group();
      const foot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.74, 0.1, 6)), glassMat);
      foot.position.y = 0.05;
      group.add(foot);

      const cyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.46, 2.35, 36, 1, true)), glassMat);
      cyl.position.y = 1.28;
      cyl.renderOrder = 3;
      group.add(cyl);

      const labelCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.466, 0.466, 2.15, 32, 1, true)), gradMat);
      labelCyl.position.y = 1.28;
      labelCyl.renderOrder = 4;
      group.add(labelCyl);

      const waterH = 1.65;
      const water = new THREE.Mesh(track(new THREE.CylinderGeometry(0.43, 0.43, waterH, 32)), liquidMat);
      water.position.y = 0.1 + waterH * 0.5;
      water.renderOrder = 1;
      group.add(water);

      const tubeGroup = new THREE.Group();
      const ttBody = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 1.55, 24, 1, true)), glassMat);
      ttBody.position.y = 0.78;
      ttBody.renderOrder = 2;
      tubeGroup.add(ttBody);

      const ttBottom = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.16, 20, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)),
        glassMat
      );
      ttBottom.position.y = 0.01;
      tubeGroup.add(ttBottom);

      const shotMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.85 }));
      const shotGeo = track(new THREE.SphereGeometry(0.036, 12, 10));
      for (let i = 0; i < 9; i++) {
        const pellet = new THREE.Mesh(shotGeo, shotMat);
        const angle = i * 1.4;
        const r = i === 0 ? 0 : 0.075;
        pellet.position.set(Math.cos(angle) * r, 0.02 + Math.floor(i / 4) * 0.055, Math.sin(angle) * r);
        tubeGroup.add(pellet);
      }

      tubeGroup.position.y = 0.45 + (1 - vals.liquidLevel) * 0.45;
      handles.tubeGroup = tubeGroup;
      group.add(tubeGroup);
      scene.add(group);
    } else if (preset === 'titration_bench') {
      const standGroup = new THREE.Group();
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.08, 1.15)), darkIronMat);
      base.position.set(0, 0.04, 0);
      base.castShadow = true;
      standGroup.add(base);

      const tileMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.02 }));
      const tile = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.03, 0.85)), tileMat);
      tile.position.set(0.32, 0.095, 0);
      standGroup.add(tile);

      const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 18)), metalMat);
      rod.position.set(-0.55, 1.64, 0);
      standGroup.add(rod);

      const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 14)), metalMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(-0.12, 2.25, 0);
      standGroup.add(arm);

      const bur = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 24, 1, true)), glassMat);
      bur.position.set(0.32, 2.15, 0);
      bur.renderOrder = 3;
      standGroup.add(bur);

      const burGrad = new THREE.Mesh(track(new THREE.CylinderGeometry(0.083, 0.083, 1.85, 24, 1, true)), gradMat);
      burGrad.position.set(0.32, 2.15, 0);
      burGrad.renderOrder = 4;
      standGroup.add(burGrad);

      const titrantMat = track(
        new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, roughness: 0.08, opacity: 0.55, transparent: true })
      );
      const burLiq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.068, 1.8, 20)), titrantMat);
      const lvl = Math.max(0.08, vals.liquidLevel);
      burLiq.scale.y = lvl;
      burLiq.position.set(0.32, 1.15 + 0.9 * lvl, 0);
      handles.burLiq = burLiq;
      standGroup.add(burLiq);

      const cockMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 }));
      const cock = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 12)), cockMat);
      cock.rotation.x = Math.PI / 2;
      cock.position.set(0.32, 1.05, 0);
      standGroup.add(cock);

      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.36, 0.0),
        new THREE.Vector2(0.38, 0.08),
        new THREE.Vector2(0.13, 0.58),
        new THREE.Vector2(0.13, 0.85),
        new THREE.Vector2(0.16, 0.88),
      ];
      const flask = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 32)), glassMat);
      flask.position.set(0.32, 0.115, 0);
      flask.renderOrder = 3;
      standGroup.add(flask);

      const solPts = [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.33, 0.02),
        new THREE.Vector2(0.28, 0.24),
        new THREE.Vector2(0.0, 0.24),
      ];
      const solMesh = new THREE.Mesh(track(new THREE.LatheGeometry(solPts, 28)), liquidMat);
      solMesh.position.set(0.32, 0.115, 0);
      solMesh.renderOrder = 1;
      standGroup.add(solMesh);

      scene.add(standGroup);
    } else if (preset === 'optics_ray') {
      const optGroup = new THREE.Group();
      const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.65, 0.26, 32)), darkIronMat);
      ped.position.y = 0.13;
      optGroup.add(ped);

      const table = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 40)), brassMat);
      table.position.y = 0.3;
      optGroup.add(table);

      const prism = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.46, 0.62, 3)), glassMat);
      prism.position.y = 0.66;
      prism.renderOrder = 3;
      optGroup.add(prism);

      const armGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 20));
      const col = new THREE.Mesh(armGeo, darkIronMat);
      col.rotation.z = Math.PI / 2;
      col.position.set(-1.18, 0.66, 0);
      optGroup.add(col);

      const rayMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
      const rayIn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.016, 1.4, 8)), rayMat);
      rayIn.rotation.z = Math.PI / 2;
      rayIn.position.set(-0.7, 0.66, 0);
      optGroup.add(rayIn);

      // Pivoting telescope + emergent beam around central prism axis
      const telGroup = new THREE.Group();
      telGroup.position.set(0, 0.66, 0);
      const tel = new THREE.Mesh(armGeo, metalMat);
      tel.rotation.z = Math.PI / 2;
      tel.position.set(1.18, 0, 0);
      telGroup.add(tel);

      const rayOutMat = track(new THREE.MeshBasicMaterial({ color: vals.accentColor }));
      const rayOut = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.016, 1.35, 8)), rayOutMat);
      rayOut.rotation.z = Math.PI / 2;
      rayOut.position.set(0.68, 0, 0);
      telGroup.add(rayOut);

      telGroup.rotation.y = -((vals.angleDeg * Math.PI) / 180);
      handles.telGroup = telGroup;
      handles.rayOutPivot = telGroup;
      optGroup.add(telGroup);

      scene.add(optGroup);
    } else if (preset === 'calorimeter_3d') {
      const calGroup = new THREE.Group();

      // Optional wooden insulating jacket
      const jacketGroup = new THREE.Group();
      const outerWood = new THREE.Mesh(track(new THREE.CylinderGeometry(0.72, 0.72, 1.42, 36, 1, true)), woodMat);
      outerWood.position.y = 0.72;
      jacketGroup.add(outerWood);

      const woodBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.74, 0.74, 0.08, 36)), woodMat);
      woodBase.position.y = 0.04;
      jacketGroup.add(woodBase);

      const lid = new THREE.Mesh(track(new THREE.CylinderGeometry(0.74, 0.74, 0.06, 36)), woodMat);
      lid.position.y = 1.44;
      jacketGroup.add(lid);

      jacketGroup.visible = Boolean(vals.jacketOn);
      handles.jacketGroup = jacketGroup;
      calGroup.add(jacketGroup);

      // Inner polished copper calorimeter
      const cup = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.46, 1.24, 32, 1, true)), copperMat);
      cup.position.y = 0.72;
      calGroup.add(cup);

      const cupBottom = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 32)), copperMat);
      cupBottom.position.y = 0.11;
      calGroup.add(cupBottom);

      const calLiq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.43, 0.43, 0.84, 28)), liquidMat);
      calLiq.position.y = 0.56;
      calGroup.add(calLiq);

      // Thermometer stem + mercury bulb + stirrer rod
      const therm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 2.25, 12)), glassMat);
      therm.position.set(0.14, 1.32, 0);
      calGroup.add(therm);

      const bulb = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.045, 14, 12)),
        track(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.2 }))
      );
      bulb.position.set(0.14, 0.24, 0);
      calGroup.add(bulb);

      const stirrer = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 1.8, 10)), copperMat);
      stirrer.position.set(-0.16, 1.1, 0);
      calGroup.add(stirrer);

      scene.add(calGroup);
    } else if (preset === 'pendulum_3d') {
      const pendGroup = new THREE.Group();
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.08, 0.95)), darkIronMat);
      base.position.set(-0.55, 0.04, 0);
      pendGroup.add(base);

      const stand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.038, 2.95, 16)), metalMat);
      stand.position.set(-0.9, 1.5, 0);
      pendGroup.add(stand);

      const clampArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.024, 0.024, 1.15, 14)), metalMat);
      clampArm.rotation.z = Math.PI / 2;
      clampArm.position.set(-0.35, 2.75, 0);
      pendGroup.add(clampArm);

      const splitCork = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.075, 0.065, 0.14, 14)),
        woodMat
      );
      splitCork.position.set(0.18, 2.75, 0);
      pendGroup.add(splitCork);

      const pendPivot = new THREE.Group();
      pendPivot.position.set(0.18, 2.68, 0);

      const strLen = 1.2 + vals.liquidLevel * 1.1;
      const pendString = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.01, 0.01, 1.0, 8)),
        track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 }))
      );
      pendString.scale.y = strLen;
      pendString.position.y = -strLen * 0.5;
      pendPivot.add(pendString);

      const pendBob = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 24, 18)), brassMat);
      pendBob.position.y = -strLen;
      pendBob.castShadow = true;
      pendPivot.add(pendBob);

      pendPivot.rotation.z = ((vals.angleDeg * Math.PI) / 180) * 0.8;
      handles.pendPivot = pendPivot;
      handles.pendString = pendString;
      handles.pendBob = pendBob;
      pendGroup.add(pendPivot);

      scene.add(pendGroup);
    } else {
      // electrochem_3d: Twin half-cell beakers + agar KNO3 salt bridge + metal electrodes + voltmeter
      const cellGroup = new THREE.Group();

      const makeHalfCell = (xPos: number, liqMat: THREE.Material, elecColor: number) => {
        const beaker = new THREE.Mesh(track(new THREE.CylinderGeometry(0.56, 0.52, 1.35, 32, 1, true)), glassMat);
        beaker.position.set(xPos, 0.68, 0);
        beaker.renderOrder = 3;
        cellGroup.add(beaker);

        const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.51, 0.49, 0.92, 28)), liqMat);
        liq.position.set(xPos, 0.48, 0);
        liq.renderOrder = 1;
        cellGroup.add(liq);

        const elecMat = track(new THREE.MeshStandardMaterial({ color: elecColor, roughness: 0.25, metalness: 0.88 }));
        const plate = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 1.45, 0.38)), elecMat);
        plate.position.set(xPos + (xPos < 0 ? -0.18 : 0.18), 0.92, 0);
        cellGroup.add(plate);
      };

      makeHalfCell(-1.05, liquidMat, 0x94a3b8);
      makeHalfCell(1.05, secondaryLiquidMat, 0xd97706);

      // Bent KNO3 salt bridge connecting the two beakers
      const bridgeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.82, 0.55, 0),
        new THREE.Vector3(-0.82, 1.62, 0),
        new THREE.Vector3(0.0, 1.78, 0),
        new THREE.Vector3(0.82, 1.62, 0),
        new THREE.Vector3(0.82, 0.55, 0),
      ]);
      const bridgeTube = new THREE.Mesh(track(new THREE.TubeGeometry(bridgeCurve, 28, 0.08, 12, false)), glassMat);
      bridgeTube.renderOrder = 3;
      cellGroup.add(bridgeTube);

      // Voltmeter box on raised support
      const meter = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.55, 0.35)), darkIronMat);
      meter.position.set(0, 2.2, -0.35);
      cellGroup.add(meter);

      const dial = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.65, 0.32)),
        track(new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }))
      );
      dial.position.set(0, 2.22, -0.165);
      cellGroup.add(dial);

      // Leads from electrodes to voltmeter
      const wireMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
      const leftWire = new THREE.Mesh(
        track(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(-1.23, 1.65, 0),
              new THREE.Vector3(-1.2, 2.2, -0.2),
              new THREE.Vector3(-0.45, 2.2, -0.35),
            ]),
            16,
            0.018,
            8,
            false
          )
        ),
        wireMat
      );
      const rightWire = new THREE.Mesh(
        track(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(1.23, 1.65, 0),
              new THREE.Vector3(1.2, 2.2, -0.2),
              new THREE.Vector3(0.45, 2.2, -0.35),
            ]),
            16,
            0.018,
            8,
            false
          )
        ),
        wireMat
      );
      cellGroup.add(leftWire, rightWire);

      scene.add(cellGroup);
    }

    liveHandlesRef.current = handles;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (!renderer || disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const requestRender = () => {
      if (disposed || renderBusy) {
        renderDirty = true;
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed || !renderer) return;
        renderDirty = false;
        if (camTargetRef.current.active) {
          if (prefersReducedMotion) {
            camera.position.copy(camTargetRef.current.pos);
            controls.target.copy(camTargetRef.current.target);
            camTargetRef.current.active = false;
          } else {
            camera.position.lerp(camTargetRef.current.pos, 0.16);
            controls.target.lerp(camTargetRef.current.target, 0.16);
            if (
              camera.position.distanceTo(camTargetRef.current.pos) < 0.02 &&
              controls.target.distanceTo(camTargetRef.current.target) < 0.02
            ) {
              camera.position.copy(camTargetRef.current.pos);
              controls.target.copy(camTargetRef.current.target);
              camTargetRef.current.active = false;
            } else {
              renderDirty = true;
            }
          }
        }
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    const onControlChange = () => requestRender();
    const onControlStart = () => {
      camTargetRef.current.active = false;
    };
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    const ro = new ResizeObserver((entries) => {
      if (!renderer || !entries[0] || disposed) return;
      const w = Math.max(300, entries[0].contentRect.width);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
      requestRender();
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      envTex?.dispose();
      pmrem?.dispose();
      renderer?.dispose();
      if (renderer && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      liveHandlesRef.current = {};
    };
  }, [preset]);

  // Update dynamic mesh transforms/materials without rebuilding the WebGL scene
  useEffect(() => {
    const h = liveHandlesRef.current;
    if (h.liquidMat) h.liquidMat.color.setHex(accentColor);
    if (h.secondaryLiquidMat) h.secondaryLiquidMat.color.setHex(secondaryColor);
    if (h.tubeGroup) {
      h.tubeGroup.position.y = 0.45 + (1 - liquidLevel) * 0.45;
    }
    if (h.burLiq) {
      const lvl = Math.max(0.08, liquidLevel);
      h.burLiq.scale.y = lvl;
      h.burLiq.position.y = 1.15 + 0.9 * lvl;
    }
    if (h.telGroup) {
      h.telGroup.rotation.y = -((angleDeg * Math.PI) / 180);
    }
    if (h.jacketGroup) {
      h.jacketGroup.visible = jacketOn;
    }
    if (h.pendPivot && h.pendString && h.pendBob) {
      const strLen = 1.2 + liquidLevel * 1.1;
      h.pendString.scale.y = strLen;
      h.pendString.position.y = -strLen * 0.5;
      h.pendBob.position.y = -strLen;
      h.pendPivot.rotation.z = ((angleDeg * Math.PI) / 180) * 0.8;
    }
    requestRenderRef.current();
  }, [accentColor, secondaryColor, liquidLevel, angleDeg, jacketOn]);

  if (webglUnavailable) {
    return (
      <div className="flex h-[320px] flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-950 p-4 text-center text-xs text-slate-300">
        {isSi ? '3D WebGL දසුන මෙම උපාංගයේ ලබාගත නොහැක — 2D දසුන භාවිතා කරන්න.' : '3D WebGL viewport unavailable on this device — switch to 2D view.'}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950">
      <div ref={mountRef} className="h-[320px] w-full" />

      <div className="pointer-events-none absolute left-3 top-2.5 rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 font-mono text-[10px] text-sky-300">
        {caption ||
          (isSi
            ? 'ත්‍රිමාණ විද්‍යාගාර උපකරණ · කරකවන්න / විශාලනය කරන්න'
            : '3D Studio Hardware · Drag to Orbit · Scroll to Zoom')}
      </div>

      <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setHudCollapsed((c) => !c)}
          className="mb-1 rounded-t-md border border-b-0 border-slate-700 bg-slate-900/95 px-2.5 py-0.5 text-[10px] font-medium text-slate-300 hover:text-white"
        >
          {hudCollapsed ? (isSi ? '▴ පාලක පෙන්වන්න' : '▴ Show Camera') : (isSi ? '▾ සඟවන්න' : '▾ Hide')}
        </button>
        {!hudCollapsed && (
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/95 px-2.5 py-1.5 shadow-lg">
            {(
              [
                ['overview', isSi ? 'සමස්තය' : 'Overview'],
                ['meniscus', isSi ? 'ඇස් මට්ටම' : 'Eye-Level'],
                ['top', isSi ? 'ඉහළින්' : 'Top-Down'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => selectCameraPreset(k)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                  camKey === k
                    ? 'border border-sky-400/50 bg-sky-500/25 text-sky-300'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Eye className="h-3 w-3" />
                {lbl}
              </button>
            ))}
            <button
              type="button"
              onClick={() => selectCameraPreset('overview')}
              aria-label="Reset 3D camera"
              className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
