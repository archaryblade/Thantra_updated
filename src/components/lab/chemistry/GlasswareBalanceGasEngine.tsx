import React, { useEffect, useMemo, useRef, useState } from 'react';
import { evaluate } from 'mathjs';
import { Plus, Scale } from 'lucide-react';
import type { SimEngineProps } from '../physics/types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { useLabRaf } from '../useLabRaf.ts';
import {
  LabButton,
  LabCanvasHeader,
  LabChip,
  LabExampleBar,
  LabSlider,
  type LabExamplePreset,
} from '../LabControls.tsx';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export const GlasswareBalanceGasEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'glassware_balance');

  const [b100, setB100] = useState(0);
  const [b10, setB10] = useState(20);
  const [b1, setB1] = useState(6);
  const [b01, setB01] = useState(0.5);
  const [sampleItem, setSampleItem] = useState<'Watch glass' | 'Watch glass + Na2CO3' | '250 cm³ Water'>('Watch glass + Na2CO3');

  const [targetConc, setTargetConc] = useState(0.5);
  const [flaskVol, setFlaskVol] = useState(250);

  const [kmno4Mass, setKmno4Mass] = useState(2.8);
  const [mgMass, setMgMass] = useState(0.041);
  const [roomTempC, setRoomTempC] = useState(27);

  const [running, setRunning] = useState(true);
  const [animTime, setAnimTime] = useState(0);
  const [smoothTilt, setSmoothTilt] = useState(0);

  const runningRef = useRef(running);
  runningRef.current = running;

  useEffect(() => {
    setB100(0);
    setB10(20);
    setB1(6);
    setB01(0.5);
    setSampleItem('Watch glass + Na2CO3');
    setTargetConc(0.5);
    setFlaskVol(250);
    setKmno4Mass(2.8);
    setMgMass(0.041);
    setRoomTempC(27);
    setRunning(true);
    setAnimTime(0);
    setSmoothTilt(0);
  }, [practical.id, resetSignal]);

  const riderTotal = Number((b100 + b10 + b1 + b01).toFixed(2));
  const targetSampleMass = sampleItem === 'Watch glass' ? 18.42 : sampleItem === 'Watch glass + Na2CO3' ? 44.92 : 249.6;
  const beamDiff = Number((targetSampleMass - riderTotal).toFixed(2));

  const targetTiltRef = useRef(clamp(beamDiff * 1.1, -18, 18));
  targetTiltRef.current = clamp(beamDiff * 1.1, -18, 18);

  useLabRaf(running || Math.abs(targetTiltRef.current - smoothTilt) > 0.05, (dt) => {
    if (runningRef.current) {
      setAnimTime((s) => s + dt);
    }
    setSmoothTilt((cur) => {
      const diff = targetTiltRef.current - cur;
      if (Math.abs(diff) < 0.05) return targetTiltRef.current;
      return cur + diff * Math.min(1, dt * 8);
    });
  });

  const solMassG = useMemo(() => {
    try {
      const raw = evaluate('M * C * (V / 1000)', {
        M: Number(practical.simParams.molarMass || 106),
        C: targetConc,
        V: flaskVol,
      });
      const n = Number(raw);
      return Number.isFinite(n) ? Number(n.toFixed(2)) : 13.25;
    } catch {
      return 13.25;
    }
  }, [practical.simParams.molarMass, targetConc, flaskVol]);

  // 2 KMnO4(s) -> K2MnO4(s) + MnO2(s) + O2(g) : 2 * 158.034 g gives 32.00 g O2
  const gasOut = useMemo(() => {
    if (mode === 'molar_vol_o2') {
      const mO2 = Number((kmno4Mass * (32.0 / 316.068)).toFixed(3));
      const molO2 = mO2 / 32;
      const vGas = Number(((molO2 * 22.4 * ((273.15 + roomTempC) / 273.15) * (760 / (760 - 26.7))) * 1000).toFixed(1));
      const vmStp = Number(((vGas / 1000 / molO2) * (273.15 / (273.15 + roomTempC)) * ((760 - 26.7) / 760)).toFixed(2));
      return { mO2, vGas, vmStp };
    }
    const molMg = mgMass / 24.3;
    const vH2 = Number(((molMg * 22.4 * ((273.15 + roomTempC) / 273.15) * (760 / (760 - 26.7))) * 1000).toFixed(1));
    const nStp = (vH2 / 1000) * (273.15 / (273.15 + roomTempC)) * ((760 - 26.7) / 760) / 22.4;
    const ar = Number((mgMass / nStp).toFixed(1));
    return { vH2, ar };
  }, [mode, kmno4Mass, roomTempC, mgMass]);

  const autoBalanceRiders = () => {
    const val = targetSampleMass;
    const c100 = Math.floor(val / 100) * 100;
    const rem10 = val - c100;
    const c10 = Math.floor(rem10 / 10) * 10;
    const rem1 = rem10 - c10;
    const c1 = Math.floor(rem1);
    const c01 = Number((Math.round((rem1 - c1) * 20) / 20).toFixed(2));
    setB100(c100);
    setB10(c10);
    setB1(c1);
    setB01(c01);
  };

  const sampleLabel =
    sampleItem === 'Watch glass'
      ? isSi
        ? 'ඔරලෝසු වීදුරුව'
        : 'Watch glass'
      : sampleItem === 'Watch glass + Na2CO3'
        ? isSi
          ? 'ඔරලෝසු වීදුරුව + Na₂CO₃'
          : 'Watch glass + Na2CO3'
        : isSi
          ? '250 cm³ ජලය'
          : '250 cm³ Water';

  const handleCapture = () => {
    onSetInteraction?.('interacted', true);
    if (mode === 'glassware_balance') onCaptureRow({ item: sampleLabel, mass: riderTotal });
    else if (mode === 'standard_solution') onCaptureRow({ conc: targetConc, vol: flaskVol, mass: solMassG });
    else if (mode === 'molar_vol_o2') onCaptureRow({ mO2: gasOut.mO2 ?? 0.28, vGas: gasOut.vGas ?? 223, vmStp: gasOut.vmStp ?? 22.4 });
    else onCaptureRow({ mMg: mgMass, vH2: gasOut.vH2 ?? 42.1, ar: gasOut.ar ?? 24.3 });
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'glassware_balance') {
      return [
        {
          id: 'wg',
          label: 'Empty Watch Glass (18.42 g)',
          labelSi: 'හිස් ඔරලෝසු වීදුරුව (18.42 g)',
          active: sampleItem === 'Watch glass',
          onSelect: () => setSampleItem('Watch glass'),
        },
        {
          id: 'na2co3',
          label: 'Watch Glass + Na₂CO₃ (44.92 g)',
          labelSi: 'Na₂CO₃ සමඟ (44.92 g)',
          active: sampleItem === 'Watch glass + Na2CO3',
          onSelect: () => setSampleItem('Watch glass + Na2CO3'),
        },
        {
          id: 'water',
          label: '250 cm³ Water Beaker (249.6 g)',
          labelSi: '250 cm³ ජල බීකරය (249.6 g)',
          active: sampleItem === '250 cm³ Water',
          onSelect: () => setSampleItem('250 cm³ Water'),
        },
      ];
    }
    if (mode === 'standard_solution') {
      return [
        {
          id: 'std01',
          label: '0.1 M in 250 cm³',
          labelSi: '0.1 M · 250 cm³',
          active: targetConc === 0.1 && flaskVol === 250,
          onSelect: () => {
            setTargetConc(0.1);
            setFlaskVol(250);
          },
        },
        {
          id: 'std05',
          label: '0.5 M in 250 cm³',
          labelSi: '0.5 M · 250 cm³',
          active: targetConc === 0.5 && flaskVol === 250,
          onSelect: () => {
            setTargetConc(0.5);
            setFlaskVol(250);
          },
        },
        {
          id: 'std10',
          label: '1.0 M in 500 cm³',
          labelSi: '1.0 M · 500 cm³',
          active: targetConc === 1.0 && flaskVol === 500,
          onSelect: () => {
            setTargetConc(1.0);
            setFlaskVol(500);
          },
        },
      ];
    }
    if (mode === 'molar_vol_o2') {
      return [
        {
          id: 'km22',
          label: '2.20 g KMnO₄ (22°C)',
          labelSi: '2.20 g KMnO₄ (22°C)',
          active: Math.abs(kmno4Mass - 2.2) < 0.05 && roomTempC === 22,
          onSelect: () => {
            setKmno4Mass(2.2);
            setRoomTempC(22);
          },
        },
        {
          id: 'km28',
          label: '2.80 g KMnO₄ (27°C · NIE)',
          labelSi: '2.80 g KMnO₄ (27°C)',
          active: Math.abs(kmno4Mass - 2.8) < 0.05 && roomTempC === 27,
          onSelect: () => {
            setKmno4Mass(2.8);
            setRoomTempC(27);
          },
        },
        {
          id: 'km34',
          label: '3.40 g KMnO₄ (32°C)',
          labelSi: '3.40 g KMnO₄ (32°C)',
          active: Math.abs(kmno4Mass - 3.4) < 0.05 && roomTempC === 32,
          onSelect: () => {
            setKmno4Mass(3.4);
            setRoomTempC(32);
          },
        },
      ];
    }
    return [
      {
        id: 'mg_light',
        label: '0.031 g Mg (25°C)',
        labelSi: '0.031 g Mg (25°C)',
        active: Math.abs(mgMass - 0.031) < 0.002 && roomTempC === 25,
        onSelect: () => {
          setMgMass(0.031);
          setRoomTempC(25);
        },
      },
      {
        id: 'mg_std',
        label: '0.041 g Mg (27°C · NIE)',
        labelSi: '0.041 g Mg (27°C)',
        active: Math.abs(mgMass - 0.041) < 0.002 && roomTempC === 27,
        onSelect: () => {
          setMgMass(0.041);
          setRoomTempC(27);
        },
      },
      {
        id: 'mg_high',
        label: '0.055 g Mg (32°C)',
        labelSi: '0.055 g Mg (32°C)',
        active: Math.abs(mgMass - 0.055) < 0.002 && roomTempC === 32,
        onSelect: () => {
          setMgMass(0.055);
          setRoomTempC(32);
        },
      },
    ];
  }, [mode, sampleItem, targetConc, flaskVol, kmno4Mass, mgMass, roomTempC]);

  const isBalanced = Math.abs(beamDiff) < 0.2;
  const gasTopY = 30 + clamp(((mode === 'molar_vol_o2' ? gasOut.vGas ?? 200 : gasOut.vH2 ?? 40) / (mode === 'molar_vol_o2' ? 320 : 80)) * 90, 12, 95);

  const readoutText =
    mode === 'glassware_balance'
      ? `${isSi ? 'රයිඩර එකතුව' : 'Rider Sum'} = ${riderTotal.toFixed(2)} g · Δ = ${beamDiff > 0 ? `+${beamDiff}` : beamDiff} g`
      : mode === 'standard_solution'
        ? `${targetConc} M Na₂CO₃ · ${flaskVol} cm³ → m = ${solMassG} g`
        : mode === 'molar_vol_o2'
          ? `O₂ = ${gasOut.mO2} g · V_wet = ${gasOut.vGas} cm³ · V_m = ${gasOut.vmStp} dm³`
          : `Mg = ${mgMass.toFixed(3)} g · H₂ = ${gasOut.vH2} cm³ · A_r(Mg) = ${gasOut.ar}`;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={
            mode === 'glassware_balance'
              ? isSi
                ? 'සිව්-දඬු රයිඩර තුලාව'
                : '4-Beam Rider Balance'
              : mode === 'standard_solution'
                ? isSi
                  ? 'පරිමාමිතික ප්ලාස්කු පිළියෙළ කිරීම'
                  : 'Volumetric Flask Preparation'
                : isSi
                  ? 'වායු එකතු කිරීමේ ද්‍රෝණිය'
                  : 'Pneumatic Trough & Gas Eudiometer'
          }
          readout={readoutText}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
        />

        <svg viewBox="0 0 540 200" fill="currentColor" className="h-auto w-full select-none">
          <defs>
            <linearGradient id="gbgGlassGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e293b" stopOpacity="0.82" />
              <stop offset="35%" stopColor="#94a3b8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.82" />
            </linearGradient>
            <linearGradient id="gbgMetalGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          {mode === 'glassware_balance' && (
            <>
              <polygon points="248,162 288,162 268,110" fill="url(#gbgMetalGrad)" stroke="#64748b" strokeWidth="1.5" />
              <line
                x1="92"
                y1={96 - smoothTilt + Math.sin(animTime * 4) * (isBalanced ? 0.6 : 1.5)}
                x2="438"
                y2={96 + smoothTilt - Math.sin(animTime * 4) * (isBalanced ? 0.6 : 1.5)}
                stroke="url(#gbgMetalGrad)"
                strokeWidth="4.5"
              />
              <rect x="66" y={108 - smoothTilt} width="60" height="8" rx="2" fill="#38bdf8" />
              <line x1="96" y1={96 - smoothTilt} x2="96" y2={108 - smoothTilt} stroke="#94a3b8" strokeWidth="1.5" />
              <circle cx="96" cy={96 - smoothTilt} r="13" fill="#e2e8f0" fillOpacity="0.38" stroke="#94a3b8" />

              <rect x="442" y="62" width="44" height="68" rx="4" fill="#0f172a" stroke="#64748b" strokeWidth="1.5" />
              <line x1="446" y1="96" x2="482" y2="96" stroke="#34d399" strokeWidth="1.5" />
              <circle cx="464" cy={clamp(96 + smoothTilt * 1.4, 70, 122)} r="4.5" fill={isBalanced ? '#34d399' : '#f43f5e'} />
              <text x="270" y="34" textAnchor="middle" fill={isBalanced ? '#34d399' : '#7dd3fc'} fontSize="11.5" fontFamily="monospace">
                {isBalanced
                  ? isSi
                    ? 'ශූන්‍ය ලකුණේදී තුලනය විය!'
                    : 'BALANCED AT ZERO MARK!'
                  : isSi
                    ? `රයිඩර සීරුමාරු කරන්න (ඉලක්කය ${targetSampleMass} g)`
                    : `Move riders (${targetSampleMass} g target)`}
              </text>
              <text x="270" y="184" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
                {isSi ? 'රයිඩර එකතුව' : 'Rider Total'} = {riderTotal.toFixed(2)} g
              </text>
            </>
          )}

          {mode === 'standard_solution' && (
            <>
              <rect x="254" y="24" width="32" height="78" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
              <circle cx="270" cy="136" r="44" fill="#0284c7" fillOpacity="0.46" stroke="#cbd5e1" strokeWidth="2" />
              <rect x="256" y="64" width="28" height="38" fill="#0284c7" fillOpacity="0.46" />
              {[0, 1, 2, 3].map((idx) => (
                <circle
                  key={idx}
                  cx={270 + Math.cos(animTime * 2.5 + idx * 1.5) * 18}
                  cy={140 + Math.sin(animTime * 2.5 + idx * 1.5) * 10}
                  r="2.4"
                  fill="#bae6fd"
                  fillOpacity="0.7"
                />
              ))}
              <line x1="248" y1="64" x2="292" y2="64" stroke="#34d399" strokeWidth="2.2" />
              <path d="M 256 61 Q 270 67 284 61" fill="none" stroke="#bae6fd" strokeWidth="2" />
              <text x="308" y="68" fill="#34d399" fontSize="11" fontFamily="monospace">
                {flaskVol} cm³ {isSi ? 'ලකුණ' : 'Mark'}
              </text>
              <text x="270" y="194" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
                {isSi
                  ? `ද්‍රාව්‍ය ${solMassG} g කිරා ගන්න · සමජාතීය කිරීමට 10× පෙරළන්න`
                  : `Weigh ${solMassG} g solute · Invert 10× for homogenization`}
              </text>
            </>
          )}

          {(mode === 'molar_vol_o2' || mode === 'ar_mg') && (
            <>
              <rect x="180" y="112" width="260" height="72" rx="4" fill="#0284c7" fillOpacity="0.28" stroke="#64748b" strokeWidth="2" />
              <rect x="305" y="24" width="48" height="126" rx="3" fill="url(#gbgGlassGrad)" stroke="#cbd5e1" strokeWidth="2" />
              <rect x="307" y={gasTopY} width="44" height={148 - gasTopY} fill="#0284c7" fillOpacity="0.48" />
              <rect x="65" y="66" width="66" height="84" rx="6" fill="url(#gbgGlassGrad)" stroke="#94a3b8" strokeWidth="2" />
              <rect x="70" y="110" width="56" height="36" rx="3" fill={mode === 'ar_mg' ? '#38bdf8' : '#7e22ce'} fillOpacity="0.45" />
              <path d="M 131 88 Q 228 88 329 144" fill="none" stroke="#cbd5e1" strokeWidth="2.5" />

              {[0, 1, 2, 3].map((idx) => {
                const by = 144 - ((animTime * 48 + idx * 24) % Math.max(18, 140 - gasTopY));
                return (
                  <circle
                    key={idx}
                    cx={322 + (idx % 3) * 7 + Math.sin(animTime * 5 + idx) * 2}
                    cy={Math.max(gasTopY + 6, by)}
                    r="2.6"
                    fill="#fef08a"
                    fillOpacity="0.85"
                  />
                );
              })}

              <text x="329" y={Math.max(42, gasTopY - 6)} textAnchor="middle" fill="#fcd34d" fontSize="10" fontFamily="monospace">
                {mode === 'molar_vol_o2' ? (isSi ? 'O₂ වායුව' : 'O₂ Gas') : isSi ? 'H₂ වායුව' : 'H₂ Gas'}
              </text>
              <text x="98" y="166" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
                {mode === 'molar_vol_o2' ? 'KMnO₄(s) + Δ' : isSi ? 'Mg + තනුක HCl' : 'Mg + dil. HCl'}
              </text>
            </>
          )}
        </svg>
      </div>

      <LabExampleBar examples={examples} />

      {mode === 'glassware_balance' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <LabSlider
            label="100 g"
            valueText={`${b100} g`}
            min={0}
            max={200}
            step={100}
            value={b100}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setB100(v);
            }}
          />
          <LabSlider
            label="10 g"
            valueText={`${b10} g`}
            min={0}
            max={90}
            step={10}
            value={b10}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setB10(v);
            }}
          />
          <LabSlider
            label="1 g"
            valueText={`${b1} g`}
            min={0}
            max={9}
            step={1}
            value={b1}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setB1(v);
            }}
          />
          <LabSlider
            label="0.05 g"
            valueText={`${b01.toFixed(2)} g`}
            min={0}
            max={0.95}
            step={0.05}
            value={b01}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setB01(v);
            }}
          />
        </div>
      )}

      {mode === 'standard_solution' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <LabSlider
            label={isSi ? 'අපේක්ෂිත මවුලිකතාව' : 'Target Molarity'}
            valueText={`${targetConc} mol dm⁻³`}
            min={0.1}
            max={1.0}
            step={0.1}
            value={targetConc}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setTargetConc(v);
            }}
          />
          <div className="glass-subtle rounded-xl p-3">
            <div className="mb-2 text-xs font-medium text-slate-800 dark:text-slate-100">
              {isSi ? 'ප්ලාස්කු පරිමාව' : 'Flask Volume'}
            </div>
            <div className="flex flex-wrap gap-2">
              {[100, 250, 500].map((v) => (
                <LabChip
                  key={v}
                  selected={flaskVol === v}
                  onClick={() => {
                    onSetInteraction?.('interacted', true);
                    setFlaskVol(v);
                  }}
                  className="font-mono"
                >
                  {v} cm³
                </LabChip>
              ))}
            </div>
          </div>
        </div>
      )}

      {(mode === 'molar_vol_o2' || mode === 'ar_mg') && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {mode === 'molar_vol_o2' ? (
            <LabSlider
              label={isSi ? 'KMnO₄ නියැදි ස්කන්ධය' : 'KMnO₄ Sample Mass'}
              valueText={`${kmno4Mass.toFixed(2)} g`}
              min={1.5}
              max={3.6}
              step={0.1}
              value={kmno4Mass}
              onChange={(v) => {
                onSetInteraction?.('interacted', true);
                setKmno4Mass(v);
              }}
            />
          ) : (
            <LabSlider
              label={isSi ? 'Mg පටි ස්කන්ධය' : 'Mg Ribbon Mass'}
              valueText={`${mgMass.toFixed(3)} g`}
              min={0.025}
              max={0.06}
              step={0.002}
              value={mgMass}
              onChange={(v) => {
                onSetInteraction?.('interacted', true);
                setMgMass(v);
              }}
            />
          )}
          <LabSlider
            label={isSi ? 'ජල ද්‍රෝණි උෂ්ණත්වය' : 'Water Trough Temp'}
            valueText={`${roomTempC} °C`}
            min={22}
            max={34}
            step={1}
            value={roomTempC}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setRoomTempC(v);
            }}
          />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        {mode === 'glassware_balance' && (
          <LabButton
            variant="emerald"
            onClick={() => {
              onSetInteraction?.('interacted', true);
              autoBalanceRiders();
            }}
          >
            <Scale className="h-3.5 w-3.5" />
            {t('lab.autoBalance')}
          </LabButton>
        )}
      </div>
    </div>
  );
};
