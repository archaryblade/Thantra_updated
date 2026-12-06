import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Plus } from 'lucide-react';
import type { SimEngineProps } from '../physics/types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { useLabRaf } from '../useLabRaf.ts';
import { LabViewportTabs } from '../LabViewportTabs.tsx';
import { SmilesStructure } from './SmilesStructure.tsx';
import {
  LabButton,
  LabCanvasHeader,
  LabChip,
  LabExampleBar,
  LabSlider,
  type LabExamplePreset,
} from '../LabControls.tsx';

interface OrgCase {
  substrate: string;
  reagent: string;
  result: string;
  hex: string;
  smiles?: string;
  ppt?: string;
  effervescence?: boolean;
}

const ORG_CASES: Record<string, OrgCase[]> = {
  alkene_alkyne: [
    { substrate: 'Ethene (C₂H₄)', reagent: 'Br₂ water', result: 'Red-brown decolourizes rapidly (electrophilic addition)', hex: '#e2e8f0', smiles: 'C=C' },
    { substrate: 'Ethyne (C₂H₂)', reagent: 'Ammoniacal AgNO₃', result: 'Grey-white Ag₂C₂ acetylide precipitate formed', hex: '#cbd5e1', ppt: '#f8fafc', smiles: 'C#C' },
    { substrate: 'Cyclohexane', reagent: 'Br₂ water (dark)', result: 'No decolourization — orange-brown top layer remains', hex: '#ea580c', smiles: 'C1CCCCC1' },
  ],
  alcohols: [
    { substrate: 'Ethanol (1°)', reagent: 'Acidified K₂Cr₂O₇ + warm', result: 'Orange turns emerald green Cr³⁺ (oxidized)', hex: '#15803d', smiles: 'CCO' },
    { substrate: 'Ethanol', reagent: 'Clean Na piece', result: 'Brisk H₂ effervescence leaving ethoxide solution', hex: '#e2e8f0', effervescence: true, smiles: 'CCO' },
    { substrate: 'Propan-2-ol (2°)', reagent: 'I₂ + NaOH (Iodoform)', result: 'Pale yellow CHI₃ antiseptic crystals precipitate', hex: '#fef08a', ppt: '#facc15', smiles: 'CC(O)C' },
  ],
  phenol: [
    { substrate: 'Phenol', reagent: 'Neutral FeCl₃(aq)', result: 'Intense deep violet-purple phenoxide complex', hex: '#6d28d9', smiles: 'Oc1ccccc1' },
    { substrate: 'Phenol', reagent: 'Br₂ water', result: 'Decolourizes + dense white 2,4,6-tribromophenol ppt', hex: '#f8fafc', ppt: '#ffffff', smiles: 'Oc1ccccc1' },
    { substrate: 'Phenol', reagent: 'Na₂CO₃(aq)', result: 'No CO₂ effervescence (weaker acid than H₂CO₃)', hex: '#e2e8f0', smiles: 'Oc1ccccc1' },
  ],
  carbonyls: [
    { substrate: 'Ethanal (Aldehyde)', reagent: '2,4-DNP', result: 'Bright orange-yellow hydrazone crystalline ppt', hex: '#f97316', ppt: '#fb923c', smiles: 'CC=O' },
    { substrate: 'Ethanal (Aldehyde)', reagent: 'Tollens’ [Ag(NH₃)₂]⁺', result: 'Reflective metallic silver mirror coats tube wall', hex: '#cbd5e1', smiles: 'CC=O' },
    { substrate: 'Propanone (Ketone)', reagent: 'Fehling’s A+B', result: 'Remains deep blue (no Cu₂O brick-red ppt)', hex: '#1d4ed8', smiles: 'CC(=O)C' },
  ],
  carboxylic_acids: [
    { substrate: 'Ethanoic Acid', reagent: 'Na₂CO₃ / NaHCO₃', result: 'Brisk CO₂ effervescence turning limewater milky', hex: '#e2e8f0', effervescence: true, smiles: 'CC(=O)O' },
    { substrate: 'Ethanoic Acid', reagent: 'Ethanol + conc. H₂SO₄', result: 'Sweet fruity ethyl ethanoate ester odour', hex: '#fef3c7', smiles: 'CC(=O)OCC' },
  ],
  soap_prep: [
    { substrate: '1. Oil + EtOH + 6M NaOH', reagent: 'Saponification', result: 'Homogeneous viscous pale saponified paste', hex: '#fef3c7', smiles: 'CCCCCCCCCC(=O)OCC(O)CO' },
    { substrate: '2. Sat. NaCl (Salting-out)', reagent: 'Common-ion effect', result: 'White soap curds float cleanly above brine', hex: '#f8fafc', ppt: '#ffffff', smiles: 'CCCCCCCCCCCC(=O)[O-]' },
    { substrate: '3. Hard Water Ca²⁺ test', reagent: 'Lather test', result: 'Curdy scum forms instead of creamy lather', hex: '#cbd5e1', ppt: '#e2e8f0', smiles: 'CCCCCCCCCC(=O)[O-]' },
  ],
  steam_distillation: [
    { substrate: 'Water + Clove / Cinnamon', reagent: 'Steam co-distillation (98.5 °C)', result: 'Milky scented essential oil emulsion distils below 100 °C', hex: '#fef3c7', smiles: 'COc1cc(CC=C)ccc1O' },
    { substrate: 'NaCl + Separating Funnel', reagent: 'Salting-out + Drying', result: 'Clear aromatic eugenol / cinnamaldehyde oil layer', hex: '#f59e0b', smiles: 'O=C/C=C/c1ccccc1' },
  ],
  biodiesel: [
    { substrate: 'Oil + CH₃O⁻Na⁺ (55 °C)', reagent: 'Transesterification', result: 'Triglyceride breaks into FAME esters + glycerol', hex: '#d97706', smiles: 'COC(=O)CCCCCCCCCCC' },
    { substrate: 'Settling Funnel', reagent: 'Phase Separation', result: 'Upper golden biodiesel floats over dense bottom glycerol', hex: '#facc15', ppt: '#78350f', smiles: 'OCC(O)CO' },
  ],
};

function wrapLines(text: string, maxLen = 38): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxLen) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

export const OrganicElectrochemEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'alkene_alkyne');

  const [caseIdx, setCaseIdx] = useState(0);
  const [bathTempC, setBathTempC] = useState(3);
  const [metalIdx, setMetalIdx] = useState(1);
  const [saltIdx, setSaltIdx] = useState(4);
  const [cellActive, setCellActive] = useState(true);
  const [running, setRunning] = useState(true);
  const [animTime, setAnimTime] = useState(0);

  const runningRef = useRef(running);
  runningRef.current = running;

  useEffect(() => {
    setCaseIdx(0);
    setBathTempC(3);
    setMetalIdx(1);
    setSaltIdx(4);
    setCellActive(true);
    setRunning(true);
    setAnimTime(0);
  }, [practical.id, resetSignal]);

  useLabRaf(running, (dt) => {
    setAnimTime((s) => s + dt);
  });

  const stripMetals = ['Mg', 'Zn', 'Fe', 'Pb', 'Cu', 'Ag'];
  const saltIons = ['Na', 'Mg', 'Zn', 'Fe', 'Pb', 'Cu', 'Ag'];
  const e0: Record<string, number> = { Na: -2.71, Mg: -2.37, Zn: -0.76, Fe: -0.44, Pb: -0.13, Cu: 0.34, Ag: 0.80 };

  const dispResult = (() => {
    const m = stripMetals[metalIdx] || 'Zn';
    const s = saltIons[saltIdx] || 'Cu';
    if (m === s) return isSi ? 'ශුද්ධ ප්‍රතික්‍රියාවක් නැත (එකම ලෝහය)' : 'No net reaction (same metal/ion)';
    return e0[m] < e0[s]
      ? `${m} displaces ${s}ⁿ⁺ (ΔE° = +${(e0[s] - e0[m]).toFixed(2)} V)`
      : isSi
        ? `ප්‍රතික්‍රියාවක් නැත (${m} සක්‍රීයතාවය ${s} ට වඩා අඩුය)`
        : `No reaction (${m} less reactive than ${s})`;
  })();

  const handleCapture = () => {
    onSetInteraction?.('interacted', true);
    if (mode === 'aniline_azo') {
      onCaptureRow({
        temp: `${bathTempC} °C`,
        reagent: bathTempC <= 5 ? 'Alkaline 2-naphthol' : 'Warm aqueous decomposition',
        result: bathTempC <= 5 ? 'Bright scarlet-red azo dye precipitate' : 'Vigorous N₂ gas bubbles & dark tar (diazonium decomposed!)',
      });
    } else if (mode === 'electrochem_series') {
      const m = stripMetals[metalIdx] || 'Zn';
      const s = saltIons[saltIdx] || 'Cu';
      onCaptureRow({ metal: m, salt: `${s}ⁿ⁺ salt`, result: dispResult });
    } else if (mode === 'ag_agcl_electrode') {
      onCaptureRow({ stage: 'Anodized Ag/AgCl in sat. KCl (vs SHE)', emf: cellActive ? 0.197 : 0 });
    } else if (mode === 'steam_distillation') {
      const list = ORG_CASES.steam_distillation;
      const item = list[caseIdx % list.length];
      onCaptureRow({ stage: item.substrate, tempC: 98.5, result: item.result });
    } else if (mode === 'soap_prep' || mode === 'biodiesel') {
      const list = ORG_CASES[mode];
      const item = list[caseIdx % list.length];
      onCaptureRow({ stage: item.substrate, result: item.result });
    } else {
      const list = ORG_CASES[mode] || ORG_CASES.alkene_alkyne;
      const item = list[caseIdx % list.length];
      onCaptureRow({ substrate: item.substrate, reagent: item.reagent, result: item.result });
    }
  };

  if (mode === 'aniline_azo') {
    const safe = bathTempC <= 5;
    const azoExamples: LabExamplePreset[] = [
      { id: 'ice', label: 'Ice-Salt Bath (3 °C · Safe)', labelSi: 'අයිස්-ලුණු තාපකය (3 °C)', active: bathTempC === 3, onSelect: () => setBathTempC(3) },
      { id: 'warm', label: 'Warm Water (18 °C · Decomposes)', labelSi: 'උණු ජලය (18 °C · වියෝජනය)', active: bathTempC === 18, onSelect: () => setBathTempC(18) },
    ];
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
          <LabCanvasHeader
            title={isSi ? 'ඩයසෝනීකරණ හා ඇසෝ සායම් සංයෝග තාපකය' : 'Diazotization & Azo Dye Coupling Bath'}
            readout={`${bathTempC} °C · ${safe ? (isSi ? 'ස්ථායී රතු ඇසෝ සායම' : 'Diazonium Stable → Scarlet Azo Dye') : isSi ? 'අධික උෂ්ණත්වය → N₂ වියෝජනය!' : 'OVERHEATED → N₂ Decomposition!'}`}
            running={running}
            onToggleRun={() => setRunning((r) => !r)}
          />
          <svg viewBox="0 0 540 190" fill="currentColor" className="h-auto w-full select-none">
            <rect x="190" y="46" width="160" height="114" rx="8" fill={safe ? '#0284c7' : '#7f1d1d'} fillOpacity="0.25" stroke="#38bdf8" strokeWidth="1.5" />
            {safe && (
              <>
                <rect x="202" y="130" width="18" height="14" rx="2" fill="#bae6fd" fillOpacity="0.7" />
                <rect x="320" y="134" width="18" height="14" rx="2" fill="#bae6fd" fillOpacity="0.7" />
              </>
            )}
            <rect x="242" y="28" width="56" height="116" rx="22" fill={safe ? '#e11d48' : '#78350f'} fillOpacity="0.84" stroke="#cbd5e1" strokeWidth="2" />
            {!safe &&
              [0, 1, 2, 3].map((idx) => (
                <circle key={idx} cx={256 + idx * 9} cy={126 - ((animTime * 55 + idx * 18) % 86)} r="2.6" fill="#fde047" fillOpacity="0.85" />
              ))}
            <text x="270" y="178" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
              {safe
                ? isSi
                  ? 'අයිස්-ලුණු තාපකය (0–5 °C) Ar-N₂⁺ සුරකී → රතු ඇසෝ සායම'
                  : 'Ice-Salt Bath (0–5 °C) Preserves Ar-N₂⁺ → Scarlet Azo Dye'
                : isSi
                  ? 'N₂ වායුව පිටවේ (>10 °C) — ඩයසෝනියම් ෆීනෝල් බවට වියෝජනය වේ'
                  : 'N₂ Gas Evolving (>10 °C) — Diazonium Decomposing to Phenol'}
            </text>
          </svg>
        </div>

        <LabExampleBar examples={azoExamples} />

        <LabSlider
          label={isSi ? 'ඩයසෝනීකරණ තාපක උෂ්ණත්වය' : 'Diazotization Bath Temperature'}
          valueText={`${bathTempC} °C`}
          min={0}
          max={25}
          step={1}
          value={bathTempC}
          onChange={(v) => {
            onSetInteraction?.('interacted', true);
            setBathTempC(v);
          }}
        />

        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" /> {t('lab.recordReading')}
        </LabButton>
      </div>
    );
  }

  if (mode === 'steam_distillation') {
    const list = ORG_CASES.steam_distillation;
    const item = list[caseIdx % list.length];
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
          <LabCanvasHeader
            title={isSi ? 'හුමාල ආසවන හා ලීබිග් ජල ඝනීභවන උපකරණය (98.5 °C)' : 'Steam Distillation & Liebig Water Condenser (98.5 °C)'}
            readout={`${item.substrate} · ${item.reagent}`}
            running={running}
            onToggleRun={() => setRunning((r) => !r)}
          />

          <svg viewBox="0 0 540 195" fill="currentColor" className="h-auto w-full select-none">
            <circle cx="88" cy="134" r="34" fill="#0284c7" fillOpacity="0.32" stroke="#cbd5e1" strokeWidth="2" />
            <rect x="78" y="84" width="20" height="22" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.5" />
            <text x="88" y="182" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
              {isSi ? 'හුමාල ජනකය' : 'Steam Gen'}
            </text>

            <circle cx="204" cy="134" r="34" fill="#92400e" fillOpacity="0.45" stroke="#cbd5e1" strokeWidth="2" />
            <rect x="194" y="80" width="20" height="26" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.5" />
            <text x="204" y="182" textAnchor="middle" fill="#fcd34d" fontSize="9.5" fontFamily="monospace">
              {isSi ? 'කරාබු + ජලය' : 'Clove + Water'}
            </text>

            <path d="M 88 84 L 88 64 L 200 64 L 200 132" fill="none" stroke="#94a3b8" strokeWidth="2.4" />
            <circle cx={88 + ((animTime * 45) % 112)} cy="64" r="2.6" fill="#e2e8f0" />

            <path d="M 204 80 L 204 56 L 418 112" fill="none" stroke="#cbd5e1" strokeWidth="2.5" />
            <polygon points="244,55 384,92 378,116 238,79" fill="#0ea5e9" fillOpacity="0.28" stroke="#38bdf8" strokeWidth="1.8" />
            <line x1="366" y1="114" x2="366" y2="132" stroke="#38bdf8" strokeWidth="2" />
            <line x1="256" y1="40" x2="256" y2="58" stroke="#38bdf8" strokeWidth="2" />
            <text x="315" y="48" textAnchor="middle" fill="#7dd3fc" fontSize="9.5" fontFamily="monospace">
              {isSi ? 'ලීබිග් ඝනීභවනය' : 'Liebig Condenser (Cooling H₂O)'}
            </text>

            <circle cx="422" cy={116 + ((animTime * 48) % 34)} r="2.8" fill="#fef08a" />
            <polygon points="410,136 434,136 452,174 392,174" fill={item.hex} fillOpacity="0.58" stroke="#cbd5e1" strokeWidth="2" />
            <text x="422" y="188" textAnchor="middle" fill="#6ee7b7" fontSize="9.5" fontFamily="monospace">
              {isSi ? 'කිරි වැනි ආස්‍රැතය' : 'Milky Distillate'}
            </text>
          </svg>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {list.map((c, idx) => (
            <LabChip
              key={c.substrate}
              selected={caseIdx === idx}
              onClick={() => {
                onSetInteraction?.('interacted', true);
                setCaseIdx(idx);
              }}
            >
              {c.substrate}
            </LabChip>
          ))}
        </div>

        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" /> {t('lab.recordReading')}
        </LabButton>
      </div>
    );
  }

  if (mode === 'electrochem_series' || mode === 'ag_agcl_electrode') {
    const m = stripMetals[metalIdx] || 'Zn';
    const s = saltIons[saltIdx] || 'Cu';
    const reacts = e0[m] < e0[s] && m !== s;
    const cellExamples: LabExamplePreset[] =
      mode === 'electrochem_series'
        ? [
            {
              id: 'daniell',
              label: 'Zn | Cu²⁺ Daniell (1.10 V)',
              labelSi: 'Zn | Cu²⁺ ඩැනියෙල් කෝෂය (1.10 V)',
              active: m === 'Zn' && s === 'Cu',
              onSelect: () => {
                setMetalIdx(1);
                setSaltIdx(5);
              },
            },
            {
              id: 'mg_ag',
              label: 'Mg | Ag⁺ High EMF (3.17 V)',
              labelSi: 'Mg | Ag⁺ ඉහළ EMF (3.17 V)',
              active: m === 'Mg' && s === 'Ag',
              onSelect: () => {
                setMetalIdx(0);
                setSaltIdx(6);
              },
            },
            {
              id: 'pb_cu',
              label: 'Pb | Cu²⁺ (+0.47 V)',
              labelSi: 'Pb | Cu²⁺ (+0.47 V)',
              active: m === 'Pb' && s === 'Cu',
              onSelect: () => {
                setMetalIdx(3);
                setSaltIdx(5);
              },
            },
            {
              id: 'noreact',
              label: 'Cu | Fe²⁺ (No Reaction)',
              labelSi: 'Cu | Fe²⁺ (ප්‍රතික්‍රියාවක් නැත)',
              active: m === 'Cu' && s === 'Fe',
              onSelect: () => {
                setMetalIdx(4);
                setSaltIdx(3);
              },
            },
          ]
        : [
            { id: 'closed', label: 'Close Voltmeter (+0.197 V)', labelSi: 'වෝල්ට්මීටරය වසන්න', active: cellActive, onSelect: () => setCellActive(true) },
            { id: 'open', label: 'Open Circuit (0.000 V)', labelSi: 'විවෘත පරිපථය', active: !cellActive, onSelect: () => setCellActive(false) },
          ];

    return (
      <div className="space-y-4">
        <LabViewportTabs
          preset="electrochem_3d"
          accentColor={mode === 'electrochem_series' ? (reacts ? 0x38bdf8 : 0x64748b) : 0x0284c7}
          secondaryColor={mode === 'electrochem_series' ? 0x10b981 : 0x34d399}
          caption3d={
            mode === 'electrochem_series'
              ? dispResult
              : `E(Ag|AgCl|sat. KCl) = ${cellActive ? '+0.197 V' : '0.000 V'} vs SHE`
          }
        >
        <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
          <LabCanvasHeader
            title={
              mode === 'electrochem_series'
                ? isSi
                  ? 'ගැල්වනික් හා විස්ථාපන අර්ධ-කෝෂ'
                  : 'Galvanic & Displacement Half-Cells'
                : isSi
                  ? 'Ag / AgCl සමුද්දේශ ඉලෙක්ට්‍රෝඩ කෝෂය'
                  : 'Ag / AgCl Reference Electrode Cell'
            }
            readout={mode === 'electrochem_series' ? dispResult : `E(Ag|AgCl|sat. KCl) = ${cellActive ? '+0.197 V' : '0.000 V'} vs SHE`}
            running={running}
            onToggleRun={() => setRunning((r) => !r)}
          />

          <svg viewBox="0 0 540 195" fill="currentColor" className="h-auto w-full select-none">
            <defs>
              <linearGradient id="elecCellGlass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#1e293b" stopOpacity="0.65" />
                <stop offset="35%" stopColor="#94a3b8" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            <rect x="120" y="64" width="94" height="94" rx="6" fill="url(#elecCellGlass)" stroke="#cbd5e1" strokeWidth="2" />
            <rect x="122" y="88" width="90" height="68" rx="4" fill="#0284c7" fillOpacity="0.3" />
            <rect x="142" y="42" width="16" height="98" rx="2" fill={reacts ? '#f59e0b' : '#94a3b8'} />
            <text x="167" y="174" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
              {mode === 'electrochem_series' ? `${m}(s) | ${m}ⁿ⁺` : 'Ag / AgCl (sat. KCl)'}
            </text>

            <rect x="326" y="64" width="94" height="94" rx="6" fill="url(#elecCellGlass)" stroke="#cbd5e1" strokeWidth="2" />
            <rect x="328" y="88" width="90" height="68" rx="4" fill="#10b981" fillOpacity="0.26" />
            <rect x="382" y="42" width="16" height="98" rx="2" fill="#cbd5e1" />
            <text x="373" y="174" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
              {mode === 'electrochem_series' ? `${s}(s) | ${s}ⁿ⁺` : 'Pt | H₂(1 atm) SHE'}
            </text>

            <path d="M 190 112 L 190 54 Q 270 42 350 54 L 350 112" fill="none" stroke="#e2e8f0" strokeWidth="10" strokeOpacity="0.35" />
            <path d="M 190 112 L 190 54 Q 270 42 350 54 L 350 112" fill="none" stroke="#cbd5e1" strokeWidth="1.5" />
            <text x="270" y="72" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
              {isSi ? 'KNO₃ ලවණ සේතුව' : 'KNO₃ Salt Bridge'}
            </text>

            <path d="M 150 42 L 150 22 L 390 22 L 390 42" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
            <circle cx="270" cy="22" r="18" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
            <text x="270" y="26" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="bold" fontFamily="monospace">
              V
            </text>

            {((mode === 'electrochem_series' && reacts) || (mode === 'ag_agcl_electrode' && cellActive)) &&
              [0, 1, 2].map((idx) => (
                <circle key={idx} cx={160 + ((animTime * 80 + idx * 75) % 220)} cy="22" r="3" fill="#fde047" />
              ))}
          </svg>
        </div>
        </LabViewportTabs>

        <LabExampleBar examples={cellExamples} />

        {mode === 'electrochem_series' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="glass-subtle flex flex-wrap gap-1.5 rounded-xl p-2.5">
              {stripMetals.map((mName, i) => (
                <LabChip
                  key={mName}
                  selected={metalIdx === i}
                  onClick={() => {
                    onSetInteraction?.('interacted', true);
                    setMetalIdx(i);
                  }}
                  className="font-mono"
                >
                  {isSi ? `ලෝහය: ${mName}` : `Strip: ${mName}`}
                </LabChip>
              ))}
            </div>
            <div className="glass-subtle flex flex-wrap gap-1.5 rounded-xl p-2.5">
              {saltIons.map((mName, i) => (
                <LabChip
                  key={mName}
                  selected={saltIdx === i}
                  onClick={() => {
                    onSetInteraction?.('interacted', true);
                    setSaltIdx(i);
                  }}
                  className="font-mono"
                >
                  {isSi ? `ලවණය: ${mName}ⁿ⁺` : `Salt: ${mName}ⁿ⁺`}
                </LabChip>
              ))}
            </div>
          </div>
        ) : (
          <LabChip
            selected={cellActive}
            onClick={() => {
              onSetInteraction?.('interacted', true);
              setCellActive((v) => !v);
            }}
          >
            {isSi
              ? `වෝල්ට්මීටරය (${cellActive ? 'සංවෘත' : 'විවෘත'})`
              : `Toggle High-Impedance Voltmeter (${cellActive ? 'Closed' : 'Open'})`}
          </LabChip>
        )}

        <div className="flex flex-wrap gap-2">
          <LabButton variant="primary" onClick={handleCapture}>
            <Plus className="h-3.5 w-3.5" /> {t('lab.recordReading')}
          </LabButton>
          {mode === 'electrochem_series' && (
            <LabButton
              onClick={() => {
                const nextSalt = saltIons.indexOf(m);
                const nextMetal = stripMetals.indexOf(s);
                if (nextSalt >= 0 && nextMetal >= 0) {
                  setMetalIdx(nextMetal);
                  setSaltIdx(nextSalt);
                }
              }}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {isSi ? 'අර්ධ කෝෂ මාරු කරන්න' : 'Swap Half-Cells'}
            </LabButton>
          )}
        </div>
      </div>
    );
  }

  const list = ORG_CASES[mode] || ORG_CASES.alkene_alkyne;
  const item = list[caseIdx % list.length];
  const obsLines = wrapLines(item.result, 36);
  const orgExamples: LabExamplePreset[] = list.map((c, idx) => ({
    id: c.substrate,
    label: `${c.substrate} + ${c.reagent}`,
    active: caseIdx === idx,
    onSelect: () => setCaseIdx(idx),
  }));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? 'කාබනික ක්‍රියාකාරී කාණ්ඩ හා සංස්ලේෂණ පීඨිකාව' : 'Organic Functional Group & Synthesis Bench'}
          readout={`${item.substrate} · ${item.reagent}`}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-center">
          <svg viewBox="0 0 420 185" fill="currentColor" className="h-auto w-full select-none md:col-span-8">
            <defs>
              <linearGradient id="orgTubeGlass" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#1e293b" stopOpacity="0.7" />
                <stop offset="35%" stopColor="#94a3b8" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.75" />
              </linearGradient>
            </defs>
            <rect x="34" y="28" width="48" height="126" rx="22" fill="url(#orgTubeGlass)" stroke="#cbd5e1" strokeWidth="2" />
            <rect x="36" y="76" width="44" height="76" rx="19" fill={item.hex} fillOpacity="0.78" />
            <path d="M 38 76 Q 58 81 78 76" fill="none" stroke="#e2e8f0" strokeWidth="1.5" strokeOpacity="0.7" />
            {item.ppt && (
              <>
                <ellipse cx="58" cy="144" rx="17" ry="6" fill={item.ppt} />
                {[0, 1, 2].map((idx) => (
                  <circle key={idx} cx={48 + idx * 10} cy={112 + ((animTime * 18 + idx * 12) % 30)} r="1.8" fill={item.ppt} fillOpacity="0.7" />
                ))}
              </>
            )}
            {item.effervescence &&
              [0, 1, 2].map((idx) => (
                <circle key={idx} cx={48 + idx * 9 + Math.sin(animTime * 6 + idx) * 2} cy={142 - ((animTime * 46 + idx * 18) % 60)} r="2.2" fill="#f8fafc" fillOpacity="0.82" />
              ))}

            <rect x="102" y="30" width="308" height="122" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
            <text x="118" y="54" fill="#7dd3fc" fontSize="12" fontWeight="bold" fontFamily="monospace">
              {item.substrate}
            </text>
            <text x="118" y="74" fill="#fcd34d" fontSize="11" fontFamily="monospace">
              {item.reagent}
            </text>
            {obsLines.map((line, idx) => (
              <text key={idx} x="118" y={98 + idx * 17} fill="#6ee7b7" fontSize="11" fontFamily="sans-serif">
                {line}
              </text>
            ))}
          </svg>

          {item.smiles && (
            <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900/75 p-2.5 md:col-span-4">
              <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                {isSi ? 'අණුක ව්‍යුහය' : '2D Skeletal Formula'}
              </div>
              <SmilesStructure smiles={item.smiles} label={item.substrate} width={145} height={95} />
            </div>
          )}
        </div>
      </div>

      <LabExampleBar examples={orgExamples} />

      <div className="flex flex-wrap gap-1.5">
        {list.map((c, idx) => (
          <LabChip
            key={c.substrate}
            selected={caseIdx === idx}
            onClick={() => {
              onSetInteraction?.('interacted', true);
              setCaseIdx(idx);
            }}
          >
            {c.substrate}
          </LabChip>
        ))}
      </div>

      <LabButton variant="primary" onClick={handleCapture}>
        <Plus className="h-3.5 w-3.5" /> {t('lab.recordReading')}
      </LabButton>
    </div>
  );
};
