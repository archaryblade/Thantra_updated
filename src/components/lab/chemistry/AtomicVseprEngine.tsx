import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Plus, RotateCcw } from 'lucide-react';
import type { SimEngineProps } from '../physics/types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { useLabRaf } from '../useLabRaf.ts';
import {
  LabButton,
  LabCanvasHeader,
  LabChip,
  LabExampleBar,
  type LabExamplePreset,
} from '../LabControls.tsx';

interface VseprSpec {
  id: string;
  bp: number;
  lp: number;
  shape: string;
  shapeSi: string;
  angle: string;
  centralColor: number;
  ligandColor: number;
  bondOrder: number;
  ligands: [number, number, number][];
  lonePairs: [number, number, number][];
}

const SQ2 = Math.SQRT1_2;
const TET: [number, number, number][] = [
  [0, 1, 0],
  [0.943, -0.333, 0],
  [-0.471, -0.333, 0.816],
  [-0.471, -0.333, -0.816],
];
const TP: [number, number, number][] = [
  [0, 1, 0],
  [0.866, -0.5, 0],
  [-0.866, -0.5, 0],
];
const OCT: [number, number, number][] = [
  [0, 1, 0],
  [0, -1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const VSEPR_SPECIES: VseprSpec[] = [
  { id: 'BeCl2', bp: 2, lp: 0, shape: 'Linear', shapeSi: 'රේඛීය', angle: '180°', centralColor: 0x38bdf8, ligandColor: 0x22c55e, bondOrder: 1, ligands: [[-1, 0, 0], [1, 0, 0]], lonePairs: [] },
  { id: 'BF3', bp: 3, lp: 0, shape: 'Trigonal Planar', shapeSi: 'ත්‍රිකෝණාකාර තලීය', angle: '120°', centralColor: 0xf59e0b, ligandColor: 0xa3e635, bondOrder: 1, ligands: TP, lonePairs: [] },
  { id: 'CH4', bp: 4, lp: 0, shape: 'Tetrahedral', shapeSi: 'චතුස්තලීය', angle: '109.5°', centralColor: 0x475569, ligandColor: 0xf8fafc, bondOrder: 1, ligands: TET, lonePairs: [] },
  { id: 'NH3', bp: 3, lp: 1, shape: 'Trigonal Pyramidal', shapeSi: 'ත්‍රිකෝණාකාර පිරමිඩීය', angle: '107°', centralColor: 0x3b82f6, ligandColor: 0xf8fafc, bondOrder: 1, ligands: TET.slice(1), lonePairs: [TET[0]] },
  { id: 'H2O', bp: 2, lp: 2, shape: 'Bent / V-shape', shapeSi: 'නැමුණු / V-හැඩැති', angle: '104.5°', centralColor: 0xef4444, ligandColor: 0xf8fafc, bondOrder: 1, ligands: [TET[1], TET[2]], lonePairs: [TET[0], TET[3]] },
  { id: 'O3', bp: 2, lp: 1, shape: 'Bent / Angular', shapeSi: 'නැමුණු / කෝණික', angle: '117°', centralColor: 0xef4444, ligandColor: 0xf87171, bondOrder: 1.5, ligands: [TP[1], TP[2]], lonePairs: [TP[0]] },
  { id: 'PCl3', bp: 3, lp: 1, shape: 'Trigonal Pyramidal', shapeSi: 'ත්‍රිකෝණාකාර පිරමිඩීය', angle: '100°', centralColor: 0xf97316, ligandColor: 0x22c55e, bondOrder: 1, ligands: TET.slice(1), lonePairs: [TET[0]] },
  { id: 'SF6', bp: 6, lp: 0, shape: 'Octahedral', shapeSi: 'අෂ්ටතලීය', angle: '90°', centralColor: 0xeab308, ligandColor: 0xa3e635, bondOrder: 1, ligands: OCT, lonePairs: [] },
  { id: 'SF4', bp: 4, lp: 1, shape: 'See-saw', shapeSi: 'සී-සෝ හැඩැති', angle: '101.6°, 173°', centralColor: 0xeab308, ligandColor: 0xa3e635, bondOrder: 1, ligands: [[0, 1, 0], [0, -1, 0], [0.866, 0, 0.5], [0.866, 0, -0.5]], lonePairs: [[-1, 0, 0]] },
  { id: 'ClF3', bp: 3, lp: 2, shape: 'T-shaped', shapeSi: 'T-හැඩැති', angle: '87.5°', centralColor: 0x22c55e, ligandColor: 0xa3e635, bondOrder: 1, ligands: [[0, 1, 0], [0, -1, 0], [1, 0, 0]], lonePairs: [[-0.5, 0, 0.866], [-0.5, 0, -0.866]] },
  { id: 'XeF2', bp: 2, lp: 3, shape: 'Linear', shapeSi: 'රේඛීය', angle: '180°', centralColor: 0x06b6d4, ligandColor: 0xa3e635, bondOrder: 1, ligands: [[0, 1, 0], [0, -1, 0]], lonePairs: [[1, 0, 0], [-0.5, 0, 0.866], [-0.5, 0, -0.866]] },
  { id: 'XeF4', bp: 4, lp: 2, shape: 'Square Planar', shapeSi: 'සමචතුරස්‍ර තලීය', angle: '90°', centralColor: 0x06b6d4, ligandColor: 0xa3e635, bondOrder: 1, ligands: [[SQ2, 0, SQ2], [-SQ2, 0, SQ2], [SQ2, 0, -SQ2], [-SQ2, 0, -SQ2]], lonePairs: [[0, 1, 0], [0, -1, 0]] },
  { id: 'IF5', bp: 5, lp: 1, shape: 'Square Pyramidal', shapeSi: 'සමචතුරස්‍ර පිරමිඩීය', angle: '82°, 90°', centralColor: 0xa855f7, ligandColor: 0xa3e635, bondOrder: 1, ligands: [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]], lonePairs: [[0, -1, 0]] },
  { id: 'NH4+', bp: 4, lp: 0, shape: 'Tetrahedral', shapeSi: 'චතුස්තලීය', angle: '109.5°', centralColor: 0x3b82f6, ligandColor: 0xf8fafc, bondOrder: 1, ligands: TET, lonePairs: [] },
  { id: 'SO4^2-', bp: 4, lp: 0, shape: 'Tetrahedral', shapeSi: 'චතුස්තලීය', angle: '109.5°', centralColor: 0xeab308, ligandColor: 0xef4444, bondOrder: 2, ligands: TET, lonePairs: [] },
  { id: 'CO3^2-', bp: 3, lp: 0, shape: 'Trigonal Planar', shapeSi: 'ත්‍රිකෝණාකාර තලීය', angle: '120°', centralColor: 0x475569, ligandColor: 0xef4444, bondOrder: 1.5, ligands: TP, lonePairs: [] },
  { id: 'NO3-', bp: 3, lp: 0, shape: 'Trigonal Planar', shapeSi: 'ත්‍රිකෝණාකාර තලීය', angle: '120°', centralColor: 0x3b82f6, ligandColor: 0xef4444, bondOrder: 1.5, ligands: TP, lonePairs: [] },
  { id: 'O2', bp: 1, lp: 2, shape: 'Diatomic Linear (O=O)', shapeSi: 'ද්වි-පරමාණුක රේඛීය (O=O)', angle: '180°', centralColor: 0xef4444, ligandColor: 0xef4444, bondOrder: 2, ligands: [[1, 0, 0]], lonePairs: [[-0.5, 0.866, 0], [-0.5, -0.866, 0]] },
  { id: 'N2', bp: 1, lp: 1, shape: 'Diatomic Linear (N≡N)', shapeSi: 'ද්වි-පරමාණුක රේඛීය (N≡N)', angle: '180°', centralColor: 0x3b82f6, ligandColor: 0x3b82f6, bondOrder: 3, ligands: [[1, 0, 0]], lonePairs: [[-1, 0, 0]] },
  { id: 'H2', bp: 1, lp: 0, shape: 'Diatomic Linear (H-H)', shapeSi: 'ද්වි-පරමාණුක රේඛීය (H-H)', angle: '180°', centralColor: 0xf8fafc, ligandColor: 0xf8fafc, bondOrder: 1, ligands: [[1, 0, 0]], lonePairs: [] },
];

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

export const AtomicVseprEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'vsepr_3d');

  const [tubeMode, setTubeMode] = useState<'Maltese Cross' | 'Paddle Wheel' | 'Electric Field' | 'Magnetic Field'>('Maltese Cross');
  const [fieldPol, setFieldPol] = useState<-1 | 0 | 1>(1);
  const [running, setRunning] = useState(true);
  const [beamPhase, setBeamPhase] = useState(0);
  const [wheelAngle, setWheelAngle] = useState(0);

  const [selectedId, setSelectedId] = useState('CH4');
  const [showLonePairs, setShowLonePairs] = useState(true);
  const [webglError, setWebglError] = useState(false);

  const runningRef = useRef(running);
  runningRef.current = running;
  const tubeModeRef = useRef(tubeMode);
  tubeModeRef.current = tubeMode;

  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    setTubeMode('Maltese Cross');
    setFieldPol(1);
    setSelectedId('CH4');
    setShowLonePairs(true);
    setRunning(true);
  }, [practical.id, resetSignal]);

  const currentSpec = VSEPR_SPECIES.find((s) => s.id === selectedId) || VSEPR_SPECIES[2];

  useLabRaf(mode === 'cathode_rays' && running, (dt) => {
    setBeamPhase((p) => (p + dt * 1.1) % 1);
    if (tubeModeRef.current === 'Paddle Wheel') {
      setWheelAngle((a) => (a + dt * 140) % 360);
    }
  });

  useEffect(() => {
    if (mode !== 'vsepr_3d') return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
        alpha: true,
      });
    } catch {
      setWebglError(true);
      return;
    }

    setWebglError(false);
    const width = Math.max(280, container.clientWidth);
    const height = 260;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    let pmrem: THREE.PMREMGenerator | null = null;
    let envTex: THREE.Texture | null = null;
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    } catch {
      // ignore
    }

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(3.2, 2.2, 4.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.2;
    controls.maxDistance = 8.5;
    controlsRef.current = controls;

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.9);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(4, 6, 4);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-4, -2, -3);
    scene.add(hemi, keyLight, rimLight);

    const molGroup = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const cGeo = new THREE.SphereGeometry(0.46, 32, 24);
    const cMat = new THREE.MeshStandardMaterial({ color: currentSpec.centralColor, roughness: 0.28, metalness: 0.15 });
    const cMesh = new THREE.Mesh(cGeo, cMat);
    molGroup.add(cMesh);
    disposables.push(cGeo, cMat);

    const lGeo = new THREE.SphereGeometry(0.3, 28, 20);
    const lMat = new THREE.MeshStandardMaterial({ color: currentSpec.ligandColor, roughness: 0.3, metalness: 0.1 });
    const bMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.3 });
    disposables.push(lGeo, lMat, bMat);

    const bondDist = 1.65;
    currentSpec.ligands.forEach((dir) => {
      const v = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
      const pos = v.clone().multiplyScalar(bondDist);
      const atom = new THREE.Mesh(lGeo, lMat);
      atom.position.copy(pos);
      molGroup.add(atom);

      const count = currentSpec.bondOrder >= 2.5 ? 3 : currentSpec.bondOrder >= 1.5 ? 2 : 1;
      const bGeo = new THREE.CylinderGeometry(count === 1 ? 0.08 : 0.055, count === 1 ? 0.08 : 0.055, bondDist, 16);
      disposables.push(bGeo);

      const up = new THREE.Vector3(0, 1, 0);
      const quat = new THREE.Quaternion().setFromUnitVectors(up, v);
      const perp = new THREE.Vector3(1, 0, 0);
      if (Math.abs(v.dot(perp)) > 0.9) perp.set(0, 0, 1);
      perp.crossVectors(v, perp).normalize();

      for (let k = 0; k < count; k++) {
        const cyl = new THREE.Mesh(bGeo, bMat);
        const offsetAmt = count === 1 ? 0 : (k - (count - 1) / 2) * 0.15;
        cyl.position.copy(v.clone().multiplyScalar(bondDist * 0.5)).addScaledVector(perp, offsetAmt);
        cyl.quaternion.copy(quat);
        molGroup.add(cyl);
      }
    });

    if (showLonePairs && currentSpec.lonePairs.length > 0) {
      const lpGeo = new THREE.SphereGeometry(0.32, 20, 16);
      lpGeo.scale(0.85, 1.45, 0.85);
      const lpMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.42,
        roughness: 0.25,
      });
      disposables.push(lpGeo, lpMat);
      const up = new THREE.Vector3(0, 1, 0);
      currentSpec.lonePairs.forEach((dir) => {
        const v = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
        const lobe = new THREE.Mesh(lpGeo, lpMat);
        lobe.position.copy(v.clone().multiplyScalar(0.95));
        lobe.quaternion.setFromUnitVectors(up, v);
        molGroup.add(lobe);
      });
    }

    scene.add(molGroup);

    const ro = new ResizeObserver((entries) => {
      if (!renderer || !entries[0]) return;
      const w = Math.max(280, entries[0].contentRect.width);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    });
    ro.observe(container);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    const animate = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        if (runningRef.current && !prefersReducedMotion) {
          molGroup.rotation.y += 0.0045;
        }
        controls.update();
        renderer?.render(scene, camera);
      }
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      controlsRef.current = null;
      disposables.forEach((d) => d.dispose());
      envTex?.dispose();
      pmrem?.dispose();
      renderer?.dispose();
      if (renderer && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mode, currentSpec, showLonePairs]);

  const tubeModeLabels: Record<typeof tubeMode, string> = {
    'Maltese Cross': isSi ? 'මෝල්ටීස් කුරුසය' : 'Maltese Cross',
    'Paddle Wheel': isSi ? 'පැඩල් රෝදය' : 'Paddle Wheel',
    'Electric Field': isSi ? 'විද්‍යුත් ක්ෂේත්‍රය' : 'Electric Field',
    'Magnetic Field': isSi ? 'චුම්බක ක්ෂේත්‍රය' : 'Magnetic Field',
  };

  const handleCapture = () => {
    if (mode === 'cathode_rays') {
      const obsMap: Record<typeof tubeMode, string> = {
        'Maltese Cross': isSi
          ? 'ZnS තිරය මත තියුණු කුරුස සෙවණැල්ල (සරල රේඛීය ගමන)'
          : 'Sharp cross shadow on ZnS screen (rectilinear propagation)',
        'Paddle Wheel': isSi
          ? 'මයිකා රෝදය කැතෝඩයෙන් ඉවතට කැරකැවේ (ඉලෙක්ට්‍රෝන ගම්‍යතාව)'
          : 'Mica wheel spins away from cathode (momentum of electrons)',
        'Electric Field':
          fieldPol > 0
            ? isSi
              ? 'කිරණය + තහඩුව දෙසට ඉහළට උත්ක්‍රමණය වේ'
              : 'Beam deflects upward toward +ve plate'
            : fieldPol < 0
              ? isSi
                ? 'කිරණය + තහඩුව දෙසට පහළට උත්ක්‍රමණය වේ'
                : 'Beam deflects downward toward +ve plate'
              : isSi
                ? 'උත්ක්‍රමණය නොවූ කිරණය'
                : 'Undeflected beam',
        'Magnetic Field':
          fieldPol !== 0
            ? isSi
              ? 'ලොරෙන්ට්ස් බලය F = q(v × B) නිසා පරාවලයික උත්ක්‍රමණය'
              : 'Parabolic arc deflection by Lorentz force F = q(v × B)'
            : isSi
              ? 'උත්ක්‍රමණය නොවූ කිරණය'
              : 'Undeflected beam',
      };
      onCaptureRow({
        tube: tubeModeLabels[tubeMode],
        field: tubeMode.includes('Field')
          ? fieldPol > 0
            ? '+Ve'
            : fieldPol < 0
              ? '-Ve'
              : isSi
                ? 'නිවා ඇත'
                : 'Off'
          : isSi
            ? 'නැත'
            : 'None',
        observation: obsMap[tubeMode],
      });
    } else {
      onCaptureRow({
        species: currentSpec.id,
        bp: currentSpec.bp,
        lp: currentSpec.lp,
        shape: `${isSi ? currentSpec.shapeSi : currentSpec.shape} (${currentSpec.angle})`,
      });
    }
  };

  const vseprExamples: LabExamplePreset[] = useMemo(
    () => [
      {
        id: 'tet',
        label: 'Tetrahedral (CH₄ · 109.5°)',
        labelSi: 'චතුස්තලීය (CH₄ · 109.5°)',
        active: selectedId === 'CH4',
        onSelect: () => setSelectedId('CH4'),
      },
      {
        id: 'bent',
        label: '2 Lone Pairs (H₂O · 104.5°)',
        labelSi: 'එකල යුගල 2 (H₂O · 104.5°)',
        active: selectedId === 'H2O',
        onSelect: () => {
          setSelectedId('H2O');
          setShowLonePairs(true);
        },
      },
      {
        id: 'hyper',
        label: 'Hypervalent T-Shape (ClF₃)',
        labelSi: 'අධිසංයුජ T-හැඩය (ClF₃)',
        active: selectedId === 'ClF3',
        onSelect: () => {
          setSelectedId('ClF3');
          setShowLonePairs(true);
        },
      },
      {
        id: 'sqp',
        label: 'Square Planar (XeF₄)',
        labelSi: 'සමචතුරස්‍ර තලීය (XeF₄)',
        active: selectedId === 'XeF4',
        onSelect: () => setSelectedId('XeF4'),
      },
    ],
    [selectedId],
  );

  if (mode === 'cathode_rays') {
    const bendY = tubeMode.includes('Field') ? fieldPol * 36 : 0;
    const rad = (wheelAngle * Math.PI) / 180;
    const wx = 290;
    const wy = 92;

    const cathodeExamples: LabExamplePreset[] = [
      {
        id: 'shadow',
        label: 'Rectilinear Shadow (Cross)',
        labelSi: 'සරල රේඛීය සෙවණැල්ල',
        active: tubeMode === 'Maltese Cross',
        onSelect: () => setTubeMode('Maltese Cross'),
      },
      {
        id: 'momentum',
        label: 'Particle Momentum (Wheel)',
        labelSi: 'අංශු ගම්‍යතාව (රෝදය)',
        active: tubeMode === 'Paddle Wheel',
        onSelect: () => setTubeMode('Paddle Wheel'),
      },
      {
        id: 'efield',
        label: 'Electric Deflection (+Ve Top)',
        labelSi: 'විද්‍යුත් ක්ෂේත්‍ර උත්ක්‍රමණය',
        active: tubeMode === 'Electric Field' && fieldPol === 1,
        onSelect: () => {
          setTubeMode('Electric Field');
          setFieldPol(1);
        },
      },
    ];

    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
          <LabCanvasHeader
            title={isSi ? 'රික්ත කෲක්ස් කැතෝඩ කිරණ නළය (p ≈ 0.01 mmHg)' : 'Evacuated Crookes Cathode Ray Tube (p ≈ 0.01 mmHg)'}
            readout={`${isSi ? 'ආකාරය' : 'Mode'}: ${tubeModeLabels[tubeMode]}`}
            running={running}
            onToggleRun={() => setRunning((r) => !r)}
          />

          <svg viewBox="0 0 540 195" fill="currentColor" className="h-auto w-full select-none">
            <path d="M 55 72 L 175 72 L 265 40 L 442 40 Q 468 92 442 144 L 265 144 L 175 112 L 55 112 Z" fill="#0f172a" stroke="#64748b" strokeWidth="2.5" />
            <rect x="72" y="78" width="10" height="28" fill="#cbd5e1" />
            <text x="77" y="132" textAnchor="middle" fill="#fda4af" fontSize="9.5" fontFamily="monospace">
              {isSi ? '- කැතෝඩය' : '- Cathode'}
            </text>
            <rect x="135" y="76" width="8" height="32" fill="#f59e0b" />
            <text x="139" y="132" textAnchor="middle" fill="#fcd34d" fontSize="9.5" fontFamily="monospace">
              {isSi ? '+ ඇනෝඩය' : '+ Anode'}
            </text>

            <path d={`M 82 92 Q 260 92 436 ${92 - bendY}`} fill="none" stroke="#34d399" strokeWidth="8" strokeOpacity="0.4" />
            <path d={`M 82 92 Q 260 92 436 ${92 - bendY}`} fill="none" stroke="#6ee7b7" strokeWidth="2.4" />

            {[0, 1, 2, 3].map((idx) => {
              const tVal = (beamPhase + idx * 0.25) % 1;
              const u = 1 - tVal;
              const ex = u * u * 82 + 2 * u * tVal * 260 + tVal * tVal * 436;
              const ey = u * u * 92 + 2 * u * tVal * 92 + tVal * tVal * (92 - bendY);
              return <circle key={idx} cx={ex} cy={ey} r="3.2" fill="#fef08a" />;
            })}

            {tubeMode === 'Maltese Cross' && (
              <>
                <path d="M 295 72 L 315 72 L 310 92 L 315 112 L 295 112 L 300 92 Z" fill="#475569" stroke="#94a3b8" strokeWidth="1.4" />
                <ellipse cx="438" cy="92" rx="11" ry="38" fill="#10b981" fillOpacity="0.28" stroke="#34d399" />
                <text x="438" y="96" textAnchor="middle" fill="#0f172a" fontSize="14" fontWeight="bold" fontFamily="monospace">+</text>
              </>
            )}

            {tubeMode === 'Paddle Wheel' && (
              <g>
                <circle cx={wx} cy={wy} r="22" fill="none" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1.5" />
                <line x1={wx - Math.cos(rad) * 22} y1={wy - Math.sin(rad) * 22} x2={wx + Math.cos(rad) * 22} y2={wy + Math.sin(rad) * 22} stroke="#e2e8f0" strokeWidth="3" />
                <line x1={wx - Math.sin(rad) * 22} y1={wy + Math.cos(rad) * 22} x2={wx + Math.sin(rad) * 22} y2={wy - Math.cos(rad) * 22} stroke="#e2e8f0" strokeWidth="3" />
                <circle cx={wx} cy={wy} r="3.5" fill="#38bdf8" />
              </g>
            )}

            {tubeMode === 'Electric Field' && (
              <>
                <rect x="230" y="46" width="90" height="8" rx="2" fill={fieldPol > 0 ? '#ef4444' : '#38bdf8'} />
                <rect x="230" y="130" width="90" height="8" rx="2" fill={fieldPol > 0 ? '#38bdf8' : '#ef4444'} />
                <text x="275" y="34" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
                  {isSi ? 'ඉහළ තහඩුව' : 'Top Plate'}: {fieldPol > 0 ? '+Ve' : fieldPol < 0 ? '-Ve' : '0V'}
                </text>
              </>
            )}

            {tubeMode === 'Magnetic Field' && (
              <>
                <circle cx="275" cy="92" r="24" fill="none" stroke="#f43f5e" strokeWidth="2" strokeDasharray="4 4" />
                <text x="275" y="96" textAnchor="middle" fill="#fda4af" fontSize="11" fontFamily="monospace">
                  B {fieldPol > 0 ? '⊗' : fieldPol < 0 ? '⊙' : '0'}
                </text>
              </>
            )}

            <text x="270" y="176" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
              {tubeMode === 'Maltese Cross'
                ? isSi
                  ? 'ඉලෙක්ට්‍රෝන සරල රේඛීයව ගමන් කර තියුණු සෙවණැල්ලක් සාදයි'
                  : 'Electrons travel in straight lines → sharp cross shadow'
                : tubeMode === 'Paddle Wheel'
                  ? isSi
                    ? 'කිරණ ගම්‍යතාව මගින් මයිකා රෝදය කැරකැවේ'
                    : 'Beam momentum rotates mica paddle wheel away from cathode'
                  : isSi
                    ? 'ඍණ ආරෝපිත කිරණය e(E + v × B) බලයෙන් උත්ක්‍රමණය වේ'
                    : 'Negatively charged beam deflects by e(E + v × B)'}
            </text>
          </svg>
        </div>

        <LabExampleBar examples={cathodeExamples} />

        <div className="flex flex-wrap gap-2">
          {(['Maltese Cross', 'Paddle Wheel', 'Electric Field', 'Magnetic Field'] as const).map((m) => (
            <LabChip
              key={m}
              selected={tubeMode === m}
              onClick={() => {
                onSetInteraction?.('interacted', true);
                setTubeMode(m);
              }}
            >
              {tubeModeLabels[m]}
            </LabChip>
          ))}
        </div>

        {(tubeMode === 'Electric Field' || tubeMode === 'Magnetic Field') && (
          <div className="flex flex-wrap gap-2">
            {([-1, 0, 1] as const).map((p) => (
              <LabChip
                key={p}
                selected={fieldPol === p}
                onClick={() => {
                  onSetInteraction?.('interacted', true);
                  setFieldPol(p);
                }}
                className="font-mono"
              >
                {isSi ? 'ධ්‍රැවීයතාව' : 'Polarity'} {p > 0 ? '+Ve' : p < 0 ? '-Ve' : isSi ? 'නිවා ඇත' : 'Off'}
              </LabChip>
            ))}
          </div>
        )}

        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? '3D VSEPR අණුක ආකෘතිය · කරකවන්න / විශාලනය කරන්න' : '3D Interactive VSEPR Model · Drag to Orbit · Scroll to Zoom'}
          readout={`${currentSpec.id} · ${currentSpec.bp} BP + ${currentSpec.lp} LP · ${isSi ? currentSpec.shapeSi : currentSpec.shape} (${currentSpec.angle})`}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
          pauseLabel={t('lab.pauseSpin')}
          playLabel={t('lab.autoSpin')}
        />

        {webglError ? (
          <div className="flex h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 text-center text-xs text-slate-300">
            <div className="font-mono text-sm font-bold text-sky-400">{currentSpec.id}</div>
            <div className="mt-1">{isSi ? currentSpec.shapeSi : currentSpec.shape} · {currentSpec.angle}</div>
            <div className="mt-1 text-slate-400">
              {currentSpec.bp} {isSi ? 'බන්ධන යුගල' : 'Bonding Pairs'} · {currentSpec.lp} {isSi ? 'එකල යුගල' : 'Lone Pairs'}
            </div>
          </div>
        ) : (
          <div ref={mountRef} className="h-[260px] w-full overflow-hidden rounded-lg bg-slate-950/60" />
        )}
      </div>

      <LabExampleBar examples={vseprExamples} />

      <div className="flex flex-wrap gap-1.5">
        {VSEPR_SPECIES.map((s) => (
          <LabChip
            key={s.id}
            selected={selectedId === s.id}
            onClick={() => {
              onSetInteraction?.('interacted', true);
              setSelectedId(s.id);
            }}
            className="font-mono"
          >
            {s.id}
          </LabChip>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        <LabChip selected={showLonePairs} onClick={() => setShowLonePairs((v) => !v)}>
          {showLonePairs
            ? isSi
              ? 'එකල ඉලෙක්ට්‍රෝන යුගල සඟවන්න'
              : 'Hide Lone-Pair Lobes'
            : isSi
              ? 'එකල ඉලෙක්ට්‍රෝන යුගල පෙන්වන්න'
              : 'Show Lone-Pair Lobes'}
        </LabChip>
        <LabButton onClick={() => controlsRef.current?.reset()}>
          <RotateCcw className="h-3.5 w-3.5" />
          {isSi ? 'කැමරාව යළි සකසන්න' : 'Reset Camera'}
        </LabButton>
      </div>
    </div>
  );
};
