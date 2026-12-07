import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Plus, RotateCcw } from 'lucide-react';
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

export const KineticsEquilibriumEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'sulfur_clock');

  const [concVal, setConcVal] = useState(1.0);
  const [tempFactor, setTempFactor] = useState(1.0);
  const [elapsedS, setElapsedS] = useState(0);
  const [clockRunning, setClockRunning] = useState(false);
  const [visualPaused, setVisualPaused] = useState(false);
  const [animTime, setAnimTime] = useState(0);

  const [fescnStress, setFescnStress] = useState<'Control' | '+FeCl3' | '+KSCN' | '+Na2HPO4' | '+NaOH' | 'Warm'>('Control');
  const [no2TempC, setNo2TempC] = useState(25);
  const [saltName, setSaltName] = useState<'NaCl' | 'CH3COONa' | 'NH4Cl' | 'FeCl3' | 'AlCl3' | 'CH3COONH4' | 'Na2CO3'>('NH4Cl');

  useEffect(() => {
    setElapsedS(0);
    setClockRunning(false);
    setVisualPaused(false);
    setTempFactor(1.0);
    setFescnStress('Control');
    setNo2TempC(25);
    setSaltName('NH4Cl');
    setConcVal(mode === 'mg_hcl_rate' ? 1.0 : mode === 'sulfur_clock' ? 20 : 2);
  }, [practical.id, mode, resetSignal]);

  const targetTimeS = useMemo(() => {
    if (mode === 'mg_hcl_rate') return Number((24 / (Math.max(0.25, concVal) * tempFactor)).toFixed(1));
    if (mode === 'sulfur_clock') return Number((940 / (Math.max(5, concVal) * tempFactor)).toFixed(1));
    return Number((62 / (Math.max(0.5, concVal) * tempFactor)).toFixed(1));
  }, [mode, concVal, tempFactor]);

  const clockRunningRef = useRef(clockRunning);
  clockRunningRef.current = clockRunning;
  const elapsedRef = useRef(elapsedS);
  elapsedRef.current = elapsedS;
  const targetRef = useRef(targetTimeS);
  targetRef.current = targetTimeS;

  useLabRaf(!visualPaused, (dt) => {
    setAnimTime((s) => s + dt);
    if (clockRunningRef.current) {
      const next = elapsedRef.current + dt * 5.2;
      if (next >= targetRef.current) {
        elapsedRef.current = targetRef.current;
        setElapsedS(targetRef.current);
        setClockRunning(false);
      } else {
        elapsedRef.current = next;
        setElapsedS(next);
      }
    }
  });

  const saltMap: Record<typeof saltName, { ph: number; nature: string; natureSi: string; color: string }> = {
    NaCl: { ph: 7.0, nature: 'Neutral', natureSi: 'උදාසීන', color: '#22c55e' },
    CH3COONa: { ph: 8.8, nature: 'Basic (Anion Hydrolysis)', natureSi: 'භාෂ්මික (ඇනායන ජල විච්ඡේදනය)', color: '#0284c7' },
    NH4Cl: { ph: 5.1, nature: 'Acidic (Cation Hydrolysis)', natureSi: 'ආම්ලික (කැටායන ජල විච්ඡේදනය)', color: '#f97316' },
    FeCl3: { ph: 2.3, nature: 'Strongly Acidic ([Fe(H₂O)₆]³⁺)', natureSi: 'තද ආම්ලික ([Fe(H₂O)₆]³⁺)', color: '#dc2626' },
    AlCl3: { ph: 3.1, nature: 'Strongly Acidic ([Al(H₂O)₆]³⁺)', natureSi: 'තද ආම්ලික ([Al(H₂O)₆]³⁺)', color: '#ea580c' },
    CH3COONH4: { ph: 7.0, nature: 'Neutral (Weak Acid + Weak Base)', natureSi: 'උදාසීන (දුබල අම්ල + භෂ්ම)', color: '#10b981' },
    Na2CO3: { ph: 11.4, nature: 'Strongly Basic (CO₃²⁻)', natureSi: 'තද භාෂ්මික (CO₃²⁻)', color: '#6d28d9' },
  };

  const stressLabelSi: Record<typeof fescnStress, string> = {
    Control: 'පාලන',
    '+FeCl3': '+FeCl₃',
    '+KSCN': '+KSCN',
    '+Na2HPO4': '+Na₂HPO₄',
    '+NaOH': '+NaOH',
    Warm: 'රත් කිරීම',
  };

  const handleCapture = () => {
    if (mode === 'mg_hcl_rate' || mode === 'sulfur_clock' || mode === 'iodine_clock') {
      const tObs = elapsedS > 0 ? Number(elapsedS.toFixed(1)) : targetTimeS;
      const invT = mode === 'mg_hcl_rate' ? Number((1 / Math.max(0.1, tObs)).toFixed(4)) : Number((1000 / Math.max(0.1, tObs)).toFixed(2));
      onCaptureRow({ conc: concVal, t: tObs, invT });
    } else if (mode === 'le_chatelier_fescn') {
      const shiftMap: Record<typeof fescnStress, [string, string]> = isSi
        ? {
            Control: ['සමතුලිතතාවයේ ඇත', 'ඇම්බර්-තැඹිලි'],
            '+FeCl3': ['ඉදිරියට විස්ථාපනය වේ (→)', 'තද ලේ-රතු පැහැය'],
            '+KSCN': ['ඉදිරියට විස්ථාපනය වේ (→)', 'තද ලේ-රතු පැහැය'],
            '+Na2HPO4': ['පසුපසට විස්ථාපනය වේ (←)', 'පාහේ අවර්ණයි (Fe³⁺ ආවරණය විය)'],
            '+NaOH': ['පසුපසට විස්ථාපනය වේ (←)', 'රතු-දුඹුරු Fe(OH)₃ අවක්ෂේපය සෑදේ'],
            Warm: ['පසුපසට විස්ථාපනය වේ (←, ΔH < 0)', 'ලා කහ-තැඹිලි පැහැය'],
          }
        : {
            Control: ['At equilibrium', 'Amber-orange'],
            '+FeCl3': ['Shifts forward (→)', 'Deep blood-red'],
            '+KSCN': ['Shifts forward (→)', 'Deep blood-red'],
            '+Na2HPO4': ['Shifts backward (←)', 'Almost colourless (Fe³⁺ masked)'],
            '+NaOH': ['Shifts backward (←)', 'Red-brown Fe(OH)₃ ppt formed'],
            Warm: ['Shifts backward (←, ΔH < 0)', 'Lighter yellow-orange'],
          };
      onCaptureRow({
        perturbation: isSi ? stressLabelSi[fescnStress] : fescnStress,
        shift: shiftMap[fescnStress][0],
        colour: shiftMap[fescnStress][1],
      });
    } else if (mode === 'le_chatelier_no2') {
      onCaptureRow({
        temp: no2TempC,
        system: 'NO₂ / N₂O₄',
        colour:
          no2TempC < 15
            ? isSi
              ? 'ලා පිදුරු-කහ (N₂O₄ වාසිදායකයි)'
              : 'Pale straw-yellow (N₂O₄ favoured)'
            : no2TempC > 45
              ? isSi
                ? 'තද රතු-දුඹුරු (NO₂ වාසිදායකයි)'
                : 'Deep reddish-brown (NO₂ favoured)'
              : isSi
                ? 'මධ්‍යම ඇම්බර්-දුඹුරු'
                : 'Medium amber-brown',
      });
    } else {
      onCaptureRow({
        salt: saltName,
        pH: saltMap[saltName].ph,
        nature: isSi ? saltMap[saltName].natureSi : saltMap[saltName].nature,
      });
    }
  };

  const progress = Math.min(1, elapsedS / Math.max(0.1, targetTimeS));
  const isKinetic = mode === 'mg_hcl_rate' || mode === 'sulfur_clock' || mode === 'iodine_clock';

  const examples: LabExamplePreset[] = useMemo(() => {
    if (isKinetic) {
      return [
        {
          id: 't25',
          label: 'Room Temp 25 °C (1× Rate)',
          labelSi: 'කාමර උෂ්ණ. 25 °C (1× වේගය)',
          active: tempFactor === 1.0,
          onSelect: () => {
            setTempFactor(1.0);
            setElapsedS(0);
            setClockRunning(false);
          },
        },
        {
          id: 't35',
          label: 'Warm 35 °C (2× Rate)',
          labelSi: 'උණුසුම් 35 °C (2× වේගය)',
          active: tempFactor === 2.0,
          onSelect: () => {
            setTempFactor(2.0);
            setElapsedS(0);
            setVisualPaused(false);
            setClockRunning(true);
          },
        },
        {
          id: 't45',
          label: 'Hot 45 °C (3.5× Rate)',
          labelSi: 'උණු 45 °C (3.5× වේගය)',
          active: tempFactor === 3.5,
          onSelect: () => {
            setTempFactor(3.5);
            setElapsedS(0);
            setVisualPaused(false);
            setClockRunning(true);
          },
        },
      ];
    }
    if (mode === 'le_chatelier_fescn') {
      return [
        { id: 'f_fe', label: 'Add FeCl₃ (Forward →)', labelSi: 'FeCl₃ එක් කරන්න (→)', active: fescnStress === '+FeCl3', onSelect: () => setFescnStress('+FeCl3') },
        { id: 'f_po4', label: 'Add Na₂HPO₄ (Mask Fe³⁺ ←)', labelSi: 'Na₂HPO₄ එක් කරන්න (←)', active: fescnStress === '+Na2HPO4', onSelect: () => setFescnStress('+Na2HPO4') },
        { id: 'f_warm', label: 'Warm Bath (Exothermic ←)', labelSi: 'රත් කරන්න (←)', active: fescnStress === 'Warm', onSelect: () => setFescnStress('Warm') },
      ];
    }
    if (mode === 'le_chatelier_no2') {
      return [
        { id: 'ice', label: 'Ice Bath 5 °C (Pale N₂O₄)', labelSi: 'අයිස් තාපකය 5 °C', active: no2TempC === 5, onSelect: () => setNo2TempC(5) },
        { id: 'rt', label: 'Room 25 °C (Amber)', labelSi: 'කාමර 25 °C', active: no2TempC === 25, onSelect: () => setNo2TempC(25) },
        { id: 'hot', label: 'Hot Bath 65 °C (Deep Brown NO₂)', labelSi: 'උණු තාපකය 65 °C', active: no2TempC === 65, onSelect: () => setNo2TempC(65) },
      ];
    }
    return [
      { id: 'nh4', label: 'Acidic Salt (NH₄Cl · pH 5.1)', labelSi: 'ආම්ලික ලවණය (NH₄Cl)', active: saltName === 'NH4Cl', onSelect: () => setSaltName('NH4Cl') },
      { id: 'na2co3', label: 'Basic Salt (Na₂CO₃ · pH 11.4)', labelSi: 'භාෂ්මික ලවණය (Na₂CO₃)', active: saltName === 'Na2CO3', onSelect: () => setSaltName('Na2CO3') },
      { id: 'fecl3', label: 'Hydrolysed Fe³⁺ (FeCl₃ · pH 2.3)', labelSi: 'FeCl₃ (pH 2.3)', active: saltName === 'FeCl3', onSelect: () => setSaltName('FeCl3') },
    ];
  }, [isKinetic, tempFactor, mode, fescnStress, no2TempC, saltName]);

  const readoutText = isKinetic
    ? `${isSi ? 'ගත වූ කාලය' : 'Elapsed'} = ${elapsedS.toFixed(1)} s / ${isSi ? 'අන්තය' : 'End'} = ${targetTimeS} s`
    : mode === 'le_chatelier_fescn'
      ? `Fe³⁺ + SCN⁻ ⇌ [Fe(SCN)]²⁺ · ${isSi ? stressLabelSi[fescnStress] : fescnStress}`
      : mode === 'le_chatelier_no2'
        ? `2NO₂ ⇌ N₂O₄ · ${isSi ? 'තාපකය' : 'Bath'} = ${no2TempC} °C`
        : `${saltName}(aq) · pH = ${saltMap[saltName].ph.toFixed(1)} · ${isSi ? saltMap[saltName].natureSi : saltMap[saltName].nature}`;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? 'ප්‍රතික්‍රියා ශීඝ්‍රතා නැවතුම් ඔරලෝසුව හා සමතුලිතතා පීඨිකාව' : 'Kinetics Stopwatch & Chemical Equilibrium Bench'}
          readout={readoutText}
          running={!visualPaused}
          onToggleRun={() => setVisualPaused((p) => !p)}
        />

        <svg viewBox="0 0 540 195" fill="currentColor" className="h-auto w-full select-none">
          {mode === 'sulfur_clock' && (
            <>
              <circle cx="270" cy="96" r="60" fill="#f8fafc" stroke="#64748b" strokeWidth="2.5" />
              <text x="270" y="108" textAnchor="middle" fill="#0f172a" fontSize="34" fontWeight="bold" fontFamily="monospace">X</text>
              <circle cx="270" cy="96" r="57" fill="#fef08a" fillOpacity={Math.min(0.97, progress)} />
              {progress > 0.05 &&
                [0, 1, 2, 3, 4].map((idx) => (
                  <circle
                    key={idx}
                    cx={270 + Math.cos(animTime * 2 + idx * 1.2) * (15 + idx * 6)}
                    cy={96 + Math.sin(animTime * 2 + idx * 1.2) * (12 + idx * 5)}
                    r="3.2"
                    fill="#fde047"
                    fillOpacity={Math.min(0.85, progress)}
                  />
                ))}
              <text x="270" y="178" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                {elapsedS >= targetTimeS
                  ? isSi
                    ? 'කොලොයිඩීය සල්ෆර් මගින් "X" ලකුණ සම්පූර්ණයෙන් වැසී ගියේය!'
                    : 'Ink "X" completely obscured by colloidal S(s)!'
                  : isSi
                    ? 'ප්ලාස්කුව තුළින් පහළ කඩදාසියේ "X" ලකුණ නිරීක්ෂණය කරන්න'
                    : 'Looking down into flask onto paper "X" mark'}
              </text>
            </>
          )}

          {mode === 'iodine_clock' && (
            <>
              <polygon
                points="230,42 310,42 342,154 198,154"
                fill={elapsedS >= targetTimeS ? '#1e3a8a' : '#e2e8f0'}
                fillOpacity={elapsedS >= targetTimeS ? 0.92 : 0.25}
                stroke="#cbd5e1"
                strokeWidth="2"
              />
              {elapsedS >= targetTimeS ? (
                <circle cx="270" cy="115" r={18 + (animTime % 1) * 32} fill="none" stroke="#60a5fa" strokeOpacity={1 - (animTime % 1)} strokeWidth="2.5" />
              ) : (
                [0, 1, 2].map((idx) => (
                  <circle key={idx} cx={270 + Math.sin(animTime * 3 + idx * 2) * 26} cy={124 + Math.cos(animTime * 2.5 + idx) * 14} r="2.4" fill="#bae6fd" fillOpacity="0.65" />
                ))
              )}
              <text x="270" y="178" textAnchor="middle" fill="#7dd3fc" fontSize="10.5" fontFamily="monospace">
                {elapsedS >= targetTimeS
                  ? isSi
                    ? 'හදිසි තද නිල් පිෂ්ඨ-අයඩීන් වර්ණය මතු විය!'
                    : 'Sudden Deep Starch-Blue Flash!'
                  : isSi
                    ? 'අවර්ණ ප්‍රමාද අවධිය (S₂O₃²⁻ මගින් I₂ පරිභෝජනය වේ)...'
                    : 'Colourless lag phase (S₂O₃²⁻ consuming I₂)...'}
              </text>
            </>
          )}

          {mode === 'mg_hcl_rate' && (
            <>
              <rect x="115" y="62" width="78" height="94" rx="8" fill="#0284c7" fillOpacity="0.34" stroke="#cbd5e1" strokeWidth="2" />
              <rect x="136" y="142" width="36" height="6" rx="2" fill="#cbd5e1" />
              {(clockRunning || progress < 1) &&
                [0, 1, 2, 3].map((idx) => (
                  <circle key={idx} cx={134 + idx * 12 + Math.sin(animTime * 6 + idx) * 2} cy={142 - ((animTime * 55 + idx * 16) % 68)} r="2.3" fill="#f8fafc" fillOpacity="0.85" />
                ))}
              <path d="M 154 62 L 154 44 L 242 44 L 242 96" fill="none" stroke="#94a3b8" strokeWidth="2.5" />
              <rect x="242" y="80" width="225" height="34" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
              <rect x={248 + progress * 155} y="82" width="18" height="30" fill="#f59e0b" />
              <line x1={266 + progress * 155} y1="97" x2="476" y2="97" stroke="#94a3b8" strokeWidth="3" />
              <text x="355" y="140" textAnchor="middle" fill="#34d399" fontSize="11" fontFamily="monospace">
                {isSi ? 'එකතු වූ H₂ වායු පරිමාව' : 'H₂ Gas Collected'} = {(progress * 40).toFixed(1)} cm³
              </text>
            </>
          )}

          {mode === 'le_chatelier_fescn' && (
            <>
              <rect x="236" y="34" width="68" height="128" rx="28" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
              <rect
                x="238"
                y="76"
                width="64"
                height="84"
                rx="22"
                fill={
                  fescnStress === '+FeCl3' || fescnStress === '+KSCN'
                    ? '#7f1d1d'
                    : fescnStress === '+Na2HPO4'
                      ? '#fef3c7'
                      : fescnStress === '+NaOH'
                        ? '#9a3412'
                        : fescnStress === 'Warm'
                          ? '#f59e0b'
                          : '#d97706'
                }
                fillOpacity="0.9"
              />
              {fescnStress === '+NaOH' && <ellipse cx="270" cy="150" rx="22" ry="6" fill="#7c2d12" />}
              {[0, 1, 2].map((idx) => (
                <circle key={idx} cx={270 + Math.cos(animTime * 2 + idx * 2) * 14} cy={118 + Math.sin(animTime * 2.5 + idx) * 16} r="2.5" fill="#fef08a" fillOpacity="0.45" />
              ))}
              <text x="270" y="182" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                Fe³⁺ + SCN⁻ ⇌ [Fe(SCN)]²⁺ · ΔH &lt; 0
              </text>
            </>
          )}

          {mode === 'le_chatelier_no2' && (
            <>
              <rect x="195" y="40" width="150" height="122" rx="8" fill="#0284c7" fillOpacity="0.22" stroke="#38bdf8" strokeWidth="1.5" />
              <ellipse cx="270" cy="100" rx="34" ry="46" fill="#92400e" fillOpacity={0.18 + (no2TempC / 80) * 0.72} stroke="#cbd5e1" strokeWidth="2" />
              {[0, 1, 2, 3].map((idx) => (
                <circle
                  key={idx}
                  cx={270 + Math.sin(animTime * (1.5 + no2TempC / 35) + idx * 1.6) * 18}
                  cy={100 + Math.cos(animTime * (1.8 + no2TempC / 35) + idx * 1.3) * 28}
                  r="2.4"
                  fill="#fb923c"
                  fillOpacity={0.25 + (no2TempC / 80) * 0.65}
                />
              ))}
              <text x="270" y="182" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                {isSi ? `මුද්‍රා තැබූ NO₂ / N₂O₄ ඇම්පියුලය (${no2TempC} °C)` : `Sealed NO₂ / N₂O₄ Ampoule (${no2TempC} °C)`}
              </text>
            </>
          )}

          {mode === 'salt_hydrolysis' && (
            <>
              <rect x="232" y="42" width="76" height="114" rx="8" fill={saltMap[saltName].color} fillOpacity="0.74" stroke="#cbd5e1" strokeWidth="2" />
              <text x="270" y="106" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="bold" fontFamily="monospace">
                pH {saltMap[saltName].ph.toFixed(1)}
              </text>
              <text x="270" y="180" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                {isSi ? `සාර්වත්‍ර දර්ශකය · ${saltMap[saltName].natureSi}` : `Universal Indicator · ${saltMap[saltName].nature}`}
              </text>
            </>
          )}
        </svg>
      </div>

      <LabExampleBar examples={examples} />

      {isKinetic && (
        <div className="space-y-3">
          <LabSlider
            label={
              mode === 'sulfur_clock'
                ? isSi
                  ? '0.1 M Na₂S₂O₃ පරිමාව'
                  : 'Volume of 0.1 M Na₂S₂O₃'
                : mode === 'iodine_clock'
                  ? isSi
                    ? 'I⁻ සාන්ද්‍රණය'
                    : 'I⁻ Concentration'
                  : isSi
                    ? 'HCl මවුලිකතාව'
                    : 'HCl Molarity'
            }
            valueText={`${concVal} ${mode === 'sulfur_clock' ? 'cm³' : 'mol dm⁻³'}`}
            min={mode === 'sulfur_clock' ? 10 : 0.5}
            max={mode === 'sulfur_clock' ? 50 : 2.5}
            step={mode === 'sulfur_clock' ? 10 : 0.5}
            value={concVal}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setConcVal(v);
              setElapsedS(0);
              setClockRunning(false);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <LabButton
              variant="emerald"
              onClick={() => {
                onSetInteraction?.('interacted', true);
                setElapsedS(0);
                setVisualPaused(false);
                setClockRunning(true);
              }}
            >
              <Play className="h-3.5 w-3.5" />
              {isSi ? 'ඔරලෝසුව අරඹන්න' : 'Start Clock'}
            </LabButton>
            <LabButton
              variant="secondary"
              onClick={() => {
                onSetInteraction?.('interacted', true);
                setElapsedS(targetTimeS);
                setClockRunning(false);
              }}
            >
              {isSi ? `අන්ත ලක්ෂ්‍යයට (${targetTimeS} s)` : `Finish Run (${targetTimeS} s)`}
            </LabButton>
            <LabButton
              onClick={() => {
                setElapsedS(0);
                setClockRunning(false);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('common.reset')}
            </LabButton>
          </div>
        </div>
      )}

      {mode === 'le_chatelier_fescn' && (
        <div className="flex flex-wrap gap-1.5">
          {(['Control', '+FeCl3', '+KSCN', '+Na2HPO4', '+NaOH', 'Warm'] as const).map((s) => (
            <LabChip
              key={s}
              selected={fescnStress === s}
              onClick={() => {
                onSetInteraction?.('interacted', true);
                setFescnStress(s);
              }}
            >
              {isSi ? stressLabelSi[s] : s}
            </LabChip>
          ))}
        </div>
      )}

      {mode === 'le_chatelier_no2' && (
        <LabSlider
          label={isSi ? 'ජල තාපක උෂ්ණත්වය' : 'Water Bath Temperature'}
          valueText={`${no2TempC} °C`}
          min={0}
          max={70}
          step={5}
          value={no2TempC}
          onChange={(v) => {
            onSetInteraction?.('interacted', true);
            setNo2TempC(v);
          }}
        />
      )}

      {mode === 'salt_hydrolysis' && (
        <div className="flex flex-wrap gap-1.5">
          {(['NaCl', 'CH3COONa', 'NH4Cl', 'FeCl3', 'AlCl3', 'CH3COONH4', 'Na2CO3'] as const).map((s) => (
            <LabChip
              key={s}
              selected={saltName === s}
              onClick={() => {
                onSetInteraction?.('interacted', true);
                setSaltName(s);
              }}
              className="font-mono"
            >
              {s}
            </LabChip>
          ))}
        </div>
      )}

      <LabButton
        variant="primary"
        disabled={isKinetic && elapsedS < targetTimeS - 0.05 && elapsedS <= 0}
        onClick={handleCapture}
      >
        <Plus className="h-3.5 w-3.5" />
        {t('lab.recordReading')}
      </LabButton>
    </div>
  );
};
