import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Eye, RotateCcw } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n.ts';

export type Glassware3DPreset = 'weighted_tube' | 'titration_bench' | 'optics_ray';

interface Glassware3DViewProps {
  preset: Glassware3DPreset;
  accentColor?: number;
  liquidLevel?: number;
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

const CAMERA_PRESETS: Record<Glassware3DPreset, Record<CameraViewKey, { pos: [number, number, number]; target: [number, number, number] }>> = {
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
};

export const Glassware3DView: React.FC<Glassware3DViewProps> = ({
  preset,
  accentColor = 0x38bdf8,
  liquidLevel = 0.65,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [camKey, setCamKey] = useState<CameraViewKey>('overview');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const camTargetRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(3.2, 2.5, 4.1),
    target: new THREE.Vector3(0, 1.0, 0),
    active: false,
  });
  const requestRenderRef = useRef<() => void>(() => {});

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
    scene.fog = new THREE.FogExp2(0x09101d, 0.048);

    let pmrem: THREE.PMREMGenerator | null = null;
    let envTex: THREE.Texture | null = null;
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    } catch {
      // fallback without PMREM
    }

    const initial = CAMERA_PRESETS[preset].overview;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(...initial.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initial.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.6;
    controls.maxDistance = 9.0;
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

    // Benchtop surface + contact shadow plane
    const benchGeo = track(new THREE.CylinderGeometry(4.5, 4.6, 0.12, 48));
    const benchMat = track(new THREE.MeshStandardMaterial({ color: 0x1e2536, roughness: 0.72, metalness: 0.12 }));
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.y = -0.06;
    bench.receiveShadow = true;
    scene.add(bench);

    const shadowPlaneGeo = track(new THREE.CircleGeometry(1.55, 36));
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
        roughness: 0.1,
        metalness: 0,
        opacity: 0.3,
        transparent: true,
        clearcoat: 0.85,
        depthWrite: false,
      })
    );

    const metalMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.88 }));
    const darkIronMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.4 }));
    const liquidMat = track(
      new THREE.MeshPhysicalMaterial({
        color: accentColor,
        roughness: 0.1,
        metalness: 0.02,
        opacity: 0.68,
        transparent: true,
      })
    );

    const gradTex = track(createGraduationTexture(renderer, preset === 'titration_bench' ? 50 : 1000));
    const gradMat = track(
      new THREE.MeshBasicMaterial({ map: gradTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    );

    if (preset === 'weighted_tube') {
      const group = new THREE.Group();
      // Base foot + 1000mL cylinder
      const footGeo = track(new THREE.CylinderGeometry(0.68, 0.74, 0.1, 6));
      const foot = new THREE.Mesh(footGeo, glassMat);
      foot.position.y = 0.05;
      group.add(foot);

      const cylGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 2.35, 36, 1, true));
      const cyl = new THREE.Mesh(cylGeo, glassMat);
      cyl.position.y = 1.28;
      cyl.renderOrder = 3;
      group.add(cyl);

      const labelCylGeo = track(new THREE.CylinderGeometry(0.466, 0.466, 2.15, 32, 1, true));
      const labelCyl = new THREE.Mesh(labelCylGeo, gradMat);
      labelCyl.position.y = 1.28;
      labelCyl.renderOrder = 4;
      group.add(labelCyl);

      const waterH = 1.15 + liquidLevel * 0.55;
      const waterGeo = track(new THREE.CylinderGeometry(0.43, 0.43, waterH, 32));
      const water = new THREE.Mesh(waterGeo, liquidMat);
      water.position.y = 0.1 + waterH * 0.5;
      water.renderOrder = 1;
      group.add(water);

      // Floating weighted test tube inside cylinder
      const tubeGroup = new THREE.Group();
      const ttBodyGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 1.55, 24, 1, true));
      const ttBody = new THREE.Mesh(ttBodyGeo, glassMat);
      ttBody.position.y = 0.78;
      ttBody.renderOrder = 2;
      tubeGroup.add(ttBody);

      const ttBottomGeo = track(new THREE.SphereGeometry(0.16, 20, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
      const ttBottom = new THREE.Mesh(ttBottomGeo, glassMat);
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

      tubeGroup.position.y = 0.45 + (1 - liquidLevel) * 0.35;
      group.add(tubeGroup);
      scene.add(group);
    } else if (preset === 'titration_bench') {
      const standGroup = new THREE.Group();
      // Cast-iron base + white porcelain tile
      const baseGeo = track(new THREE.BoxGeometry(1.75, 0.08, 1.15));
      const base = new THREE.Mesh(baseGeo, darkIronMat);
      base.position.set(0, 0.04, 0);
      base.castShadow = true;
      standGroup.add(base);

      const tileGeo = track(new THREE.BoxGeometry(0.95, 0.03, 0.85));
      const tileMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.02 }));
      const tile = new THREE.Mesh(tileGeo, tileMat);
      tile.position.set(0.32, 0.095, 0);
      standGroup.add(tile);

      // Chrome retort rod & burette clamp
      const rodGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 18));
      const rod = new THREE.Mesh(rodGeo, metalMat);
      rod.position.set(-0.55, 1.64, 0);
      standGroup.add(rod);

      const armGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 14));
      const arm = new THREE.Mesh(armGeo, metalMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(-0.12, 2.25, 0);
      standGroup.add(arm);

      // Burette glass tube + liquid + stopcock
      const burGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 24, 1, true));
      const bur = new THREE.Mesh(burGeo, glassMat);
      bur.position.set(0.32, 2.15, 0);
      bur.renderOrder = 3;
      standGroup.add(bur);

      const burLiqH = Math.max(0.25, 1.8 * liquidLevel);
      const burLiqGeo = track(new THREE.CylinderGeometry(0.068, 0.068, burLiqH, 20));
      const burLiq = new THREE.Mesh(burLiqGeo, liquidMat);
      burLiq.position.set(0.32, 1.15 + burLiqH * 0.5, 0);
      standGroup.add(burLiq);

      const cockGeo = track(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 12));
      const cockMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 }));
      const cock = new THREE.Mesh(cockGeo, cockMat);
      cock.rotation.x = Math.PI / 2;
      cock.position.set(0.32, 1.05, 0);
      standGroup.add(cock);

      // Conical flask (LatheGeometry)
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.36, 0.0),
        new THREE.Vector2(0.38, 0.08),
        new THREE.Vector2(0.13, 0.58),
        new THREE.Vector2(0.13, 0.85),
        new THREE.Vector2(0.16, 0.88),
      ];
      const flaskGeo = track(new THREE.LatheGeometry(pts, 32));
      const flask = new THREE.Mesh(flaskGeo, glassMat);
      flask.position.set(0.32, 0.115, 0);
      flask.renderOrder = 3;
      standGroup.add(flask);

      const solPts = [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.33, 0.02),
        new THREE.Vector2(0.28, 0.22),
        new THREE.Vector2(0.0, 0.22),
      ];
      const solGeo = track(new THREE.LatheGeometry(solPts, 28));
      const solMesh = new THREE.Mesh(solGeo, liquidMat);
      solMesh.position.set(0.32, 0.115, 0);
      solMesh.renderOrder = 1;
      standGroup.add(solMesh);

      scene.add(standGroup);
    } else {
      // optics_ray: Spectrometer turntable + glass equilateral prism + collimator & telescope
      const optGroup = new THREE.Group();
      const pedGeo = track(new THREE.CylinderGeometry(0.45, 0.65, 0.26, 32));
      const ped = new THREE.Mesh(pedGeo, darkIronMat);
      ped.position.y = 0.13;
      optGroup.add(ped);

      const tableGeo = track(new THREE.CylinderGeometry(0.88, 0.88, 0.08, 40));
      const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.78 }));
      const table = new THREE.Mesh(tableGeo, brassMat);
      table.position.y = 0.3;
      optGroup.add(table);

      // Glass equilateral prism
      const prismGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 0.62, 3));
      const prism = new THREE.Mesh(prismGeo, glassMat);
      prism.position.y = 0.66;
      prism.renderOrder = 3;
      optGroup.add(prism);

      // Collimator & Telescope arms
      const armGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 20));
      const col = new THREE.Mesh(armGeo, darkIronMat);
      col.rotation.z = Math.PI / 2;
      col.position.set(-1.15, 0.66, 0);
      optGroup.add(col);

      const tel = new THREE.Mesh(armGeo, metalMat);
      tel.rotation.z = Math.PI / 2;
      tel.rotation.y = -0.62;
      tel.position.set(0.95, 0.66, 0.68);
      optGroup.add(tel);

      // Incident & refracted laser ray beam
      const rayMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      const rayInGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 1.35, 8));
      const rayIn = new THREE.Mesh(rayInGeo, rayMat);
      rayIn.rotation.z = Math.PI / 2;
      rayIn.position.set(-0.68, 0.66, 0);
      optGroup.add(rayIn);

      const rayOutGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 8));
      const rayOut = new THREE.Mesh(rayOutGeo, track(new THREE.MeshBasicMaterial({ color: 0xf43f5e })));
      rayOut.rotation.z = Math.PI / 2;
      rayOut.rotation.y = -0.62;
      rayOut.position.set(0.62, 0.66, 0.44);
      optGroup.add(rayOut);

      scene.add(optGroup);
    }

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
    };
  }, [preset, accentColor, liquidLevel]);

  if (webglUnavailable) {
    return (
      <div className="flex h-[320px] flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-950 p-4 text-center text-xs text-slate-300">
        {isSi ? '3D WebGL දසුන මෙම උපාංගයේ ලබාගත නොහැක — 2D දසුන භාවිතා කරන්න.' : '3D WebGL viewport unavailable on this device — switch to 2D schematic view.'}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950">
      <div ref={mountRef} className="h-[320px] w-full" />

      {/* Top minimal camera spec badge */}
      <div className="pointer-events-none absolute left-3 top-2.5 rounded-md bg-slate-900/90 px-2.5 py-1 font-mono text-[10px] text-sky-300 border border-slate-700/80">
        {isSi ? '3D අන්තර්ක්‍රියාකාරී වීදුරු උපකරණ · කරකවන්න / විශාලනය කරන්න' : '3D Borosilicate Glassware · Drag to Orbit · Scroll to Zoom'}
      </div>

      {/* Collapsible bottom camera control dock (solid rgba surface, zero backdrop-blur) */}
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
                    ? 'bg-sky-500/25 text-sky-300 border border-sky-400/50'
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
