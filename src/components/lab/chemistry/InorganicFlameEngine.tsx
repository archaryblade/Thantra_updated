import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Plus } from 'lucide-react';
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

interface FlameSpec {
  ion: string;
  flame: string;
  flameSi: string;
  cobalt: string;
  cobaltSi: string;
  hex: string;
  cobaltHex: string;
}

const FLAME_IONS: FlameSpec[] = [
  { ion: 'Li⁺', flame: 'Crimson Red', flameSi: 'තද රතු (ක්‍රිම්සන්)', cobalt: 'Purple-Red', cobaltSi: 'දම්-රතු', hex: '#e11d48', cobaltHex: '#a855f7' },
  { ion: 'Na⁺', flame: 'Golden Yellow', flameSi: 'රන්වන් කහ', cobalt: 'Invisible (Absorbed)', cobaltSi: 'අදෘශ්‍යමාන (අවශෝෂිත)', hex: '#facc15', cobaltHex: '#1e3a8a' },
  { ion: 'K⁺', flame: 'Lilac / Pale Violet', flameSi: 'ලිලැක් / ලා දම්', cobalt: 'Deep Crimson-Purple', cobaltSi: 'තද ක්‍රිම්සන්-දම්', hex: '#c084fc', cobaltHex: '#9333ea' },
  { ion: 'Mg²⁺', flame: 'No characteristic colour', flameSi: 'විශේෂිත දැල්ල වර්ණයක් නැත', cobalt: 'None', cobaltSi: 'නැත', hex: '#64748b', cobaltHex: '#1e293b' },
  { ion: 'Ca²⁺', flame: 'Brick Red', flameSi: 'ගඩොල් රතු', cobalt: 'Light Greenish', cobaltSi: 'ලා කොළ පැහැති', hex: '#ea580c', cobaltHex: '#65a30d' },
  { ion: 'Sr²⁺', flame: 'Crimson Red', flameSi: 'තද රතු', cobalt: 'Purple', cobaltSi: 'දම්', hex: '#dc2626', cobaltHex: '#7e22ce' },
  { ion: 'Ba²⁺', flame: 'Apple Green', flameSi: 'ඇපල් කොළ', cobalt: 'Bluish Green', cobaltSi: 'නිල්-කොළ', hex: '#84cc16', cobaltHex: '#0d9488' },
];

interface TubeReaction {
  key: string;
  sample: string;
  sampleSi: string;
  reagent: string;
  reagentSi: string;
  result: string;
  resultSi: string;
  liquidHex: string;
  pptHex?: string;
  effervescence?: boolean;
  brownRing?: boolean;
}

const QUAL_SETS: Record<string, TubeReaction[]> = {
  s_block_metals: [
    { key: 'Na', sample: 'Na', sampleSi: 'Na ලෝහය', reagent: 'Cold H₂O + Phenolphthalein', reagentSi: 'සිසිල් H₂O + ෆීනෝල්ෆ්තැලීන්', result: 'Melts into silvery ball, fizzes rapidly, deep pink alkaline solution', resultSi: 'රිදී බෝලයක් සේ දියවී වේගයෙන් බුබුළු නංවමින් තද රෝස භාෂ්මික ද්‍රාවණයක් සාදයි', liquidHex: '#ec4899', effervescence: true },
    { key: 'Mg', sample: 'Mg', sampleSi: 'Mg ලෝහය', reagent: 'Boiling H₂O / Steam', reagentSi: 'නටන H₂O / හුමාලය', result: 'Slowly forms faint pink with boiling water; bright white glow with steam', resultSi: 'නටන ජලය සමඟ සෙමින් ලා රෝස පැහැ ගැන්වේ; හුමාලය සමඟ දීප්තිමත් සුදු දැල්ලක් දෙයි', liquidHex: '#f472b6', effervescence: true },
    { key: 'Ca', sample: 'Ca', sampleSi: 'Ca ලෝහය', reagent: 'Cold H₂O', reagentSi: 'සිසිල් H₂O', result: 'Sinks and evolves steady H₂ stream; milky white Ca(OH)₂ suspension', resultSi: 'ගිලී නියත H₂ ධාරාවක් පිටකරමින් කිරි සුදු Ca(OH)₂ අවලම්බනයක් සාදයි', liquidHex: '#cbd5e1', pptHex: '#f8fafc', effervescence: true },
  ],
  anions: [
    { key: 'CO3', sample: 'CO₃²⁻', sampleSi: 'CO₃²⁻', reagent: 'Dil. HCl + Limewater', reagentSi: 'තනුක HCl + හුණු දියර', result: 'Brisk effervescence; CO₂ turns limewater milky', resultSi: 'වේගවත් බුබුළු; CO₂ මගින් හුණු දියර කිරි පැහැ ගන්වයි', liquidHex: '#cbd5e1', pptHex: '#f8fafc', effervescence: true },
    { key: 'SO3', sample: 'SO₃²⁻', sampleSi: 'SO₃²⁻', reagent: 'Dil. HCl + K₂Cr₂O₇ paper', reagentSi: 'තනුක HCl + K₂Cr₂O₇ කඩදාසි', result: 'Choking SO₂ turns orange acidified dichromate green', resultSi: 'සැර SO₂ වායුව තැඹිලි ඩයික්‍රෝමේට් කඩදාසි කොළ පැහැ කරයි', liquidHex: '#16a34a', effervescence: true },
    { key: 'S2O3', sample: 'S₂O₃²⁻', sampleSi: 'S₂O₃²⁻', reagent: 'Dil. HCl', reagentSi: 'තනුක HCl', result: 'Pale yellow colloidal S precipitate settles + choking SO₂ gas', resultSi: 'ලා කහ කොලොයිඩීය S අවක්ෂේපය + සැර SO₂ වායුව', liquidHex: '#fef08a', pptHex: '#facc15', effervescence: true },
    { key: 'S2', sample: 'S²⁻', sampleSi: 'S²⁻', reagent: 'Dil. HCl + Pb(OAc)₂ paper', reagentSi: 'තනුක HCl + Pb(OAc)₂ කඩදාසි', result: 'Rotten-egg H₂S turns lead acetate strip shiny black', resultSi: 'කුණු බිත්තර ගඳැති H₂S වායුව ලෙඩ් ඇසිටේට් තීරුව කළු කරයි', liquidHex: '#1e293b', pptHex: '#0f172a', effervescence: true },
    { key: 'SO4', sample: 'SO₄²⁻', sampleSi: 'SO₄²⁻', reagent: 'BaCl₂ + dil. HCl', reagentSi: 'BaCl₂ + තනුක HCl', result: 'Dense white BaSO₄ precipitate insoluble in HCl', resultSi: 'තනුක HCl හි අද්‍රාව්‍ය ඝන සුදු BaSO₄ අවක්ෂේපය', liquidHex: '#94a3b8', pptHex: '#ffffff' },
    { key: 'NO2', sample: 'NO₂⁻', sampleSi: 'NO₂⁻', reagent: 'Dil. HCl / Starch-KI', reagentSi: 'තනුක HCl / පිෂ්ඨ-KI', result: 'Brown NO₂ gas immediately + deep blue colour with starch-KI', resultSi: 'දුඹුරු NO₂ වායුව + පිෂ්ඨ-KI සමඟ තද නිල් පැහැය', liquidHex: '#92400e', effervescence: true },
    { key: 'NO3', sample: 'NO₃⁻', sampleSi: 'NO₃⁻', reagent: 'Brown Ring (FeSO₄ + conc. H₂SO₄)', reagentSi: 'දුඹුරු වළය (FeSO₄ + සාන්ද්‍ර H₂SO₄)', result: 'Distinct brown [Fe(H₂O)₅NO]²⁺ ring at junction', resultSi: 'ස්තර දෙක අතර පැහැදිලි දුඹුරු [Fe(H₂O)₅NO]²⁺ වළය', liquidHex: '#b45309', brownRing: true },
  ],
  nitrogen_air: [
    { key: 's1', sample: 'Mg Burn', sampleSi: 'Mg දහනය', reagent: 'Air in covered crucible', reagentSi: 'වැසූ කෝවයක වාතය', result: 'White/grey ash of MgO + Mg₃N₂ formed', resultSi: 'MgO + Mg₃N₂ සුදු/අළු අළු සෑදේ', liquidHex: '#94a3b8', pptHex: '#cbd5e1' },
    { key: 's2', sample: 'Hydrolysis', sampleSi: 'ජල විච්ඡේදනය', reagent: 'Warm H₂O + Red litmus', reagentSi: 'උණු H₂O + රතු ලිට්මස්', result: 'Pungent NH₃ gas evolves turning moist red litmus blue', resultSi: 'තෙත් රතු ලිට්මස් නිල් කරන තියුණු NH₃ වායුව පිටවේ', liquidHex: '#2563eb', effervescence: true },
  ],
  halides: [
    { key: 'Cl', sample: 'Cl⁻', sampleSi: 'Cl⁻', reagent: 'AgNO₃ + dil. NH₃', reagentSi: 'AgNO₃ + තනුක NH₃', result: 'White curdy AgCl ppt; dissolves readily in dil. NH₃', resultSi: 'තනුක NH₃ හි පහසුවෙන් දියවන සුදු AgCl අවක්ෂේපය', liquidHex: '#cbd5e1', pptHex: '#ffffff' },
    { key: 'Br', sample: 'Br⁻', sampleSi: 'Br⁻', reagent: 'AgNO₃ + conc. NH₃ / Cl₂ + CHCl₃', reagentSi: 'AgNO₃ + සාන්ද්‍ර NH₃ / Cl₂ + CHCl₃', result: 'Cream AgBr ppt; orange-brown Br₂ in bottom CHCl₃ layer', resultSi: 'ක්‍රීම් පැහැ AgBr අවක්ෂේපය; CHCl₃ ස්තරයේ තැඹිලි-දුඹුරු Br₂', liquidHex: '#ea580c', pptHex: '#fef3c7' },
    { key: 'I', sample: 'I⁻', sampleSi: 'I⁻', reagent: 'AgNO₃ / Cl₂ + CHCl₃', reagentSi: 'AgNO₃ / Cl₂ + CHCl₃', result: 'Yellow AgI ppt insoluble in NH₃; violet I₂ in CHCl₃ layer', resultSi: 'NH₃ හි අද්‍රාව්‍ය කහ AgI අවක්ෂේපය; CHCl₃ ස්තරයේ දම් I₂', liquidHex: '#7e22ce', pptHex: '#fde047' },
  ],
  ammonia_test: [
    { key: 'nh4', sample: 'NH₄⁺', sampleSi: 'NH₄⁺', reagent: 'Warm NaOH + Red litmus', reagentSi: 'උණු NaOH + රතු ලිට්මස්', result: 'Alkaline NH₃ turns red litmus blue + white HCl fumes', resultSi: 'භාෂ්මික NH₃ රතු ලිට්මස් නිල් කරයි + සුදු HCl දුමාර', liquidHex: '#2563eb', effervescence: true },
    { key: 'nessler', sample: 'NH₄⁺ / NH₃', sampleSi: 'NH₄⁺ / NH₃', reagent: 'Nessler’s Reagent', reagentSi: 'නෙස්ලර් ප්‍රතිකාරකය', result: 'Orange-brown precipitate / colouration (HgO·Hg(NH₂)I)', resultSi: 'තැඹිලි-දුඹුරු අවක්ෂේපය / වර්ණය', liquidHex: '#b45309', pptHex: '#92400e' },
  ],
  s_block_solubility: [
    { key: 'mg_so4', sample: 'Mg²⁺', sampleSi: 'Mg²⁺', reagent: 'NaOH / SO₄²⁻', reagentSi: 'NaOH / SO₄²⁻', result: 'White Mg(OH)₂ ppt with OH⁻; clear with SO₄²⁻ (high Ksp)', resultSi: 'OH⁻ සමඟ සුදු Mg(OH)₂ අවක්ෂේපය; SO₄²⁻ සමඟ පැහැදිලිය', liquidHex: '#cbd5e1', pptHex: '#ffffff' },
    { key: 'ba_so4', sample: 'Ba²⁺', sampleSi: 'Ba²⁺', reagent: 'SO₄²⁻ / CrO₄²⁻', reagentSi: 'SO₄²⁻ / CrO₄²⁻', result: 'Insoluble white BaSO₄ & yellow BaCrO₄ precipitate', resultSi: 'අද්‍රාව්‍ය සුදු BaSO₄ සහ කහ BaCrO₄ අවක්ෂේපය', liquidHex: '#fde047', pptHex: '#facc15' },
  ],
  thermal_stability: [
    { key: 'na', sample: 'NaNO₃', sampleSi: 'NaNO₃', reagent: 'Bunsen Heat + Splint', reagentSi: 'බන්සන් තාපය + ගිනි කූර', result: 'Melts cleanly evolving O₂ (relights glowing splint), no NO₂', resultSi: 'O₂ පමණක් පිටකරමින් දියවේ (දිලිසෙන කූර දැල්වේ), NO₂ නැත', liquidHex: '#cbd5e1', effervescence: true },
    { key: 'mg', sample: 'Mg(NO₃)₂ / MgCO₃', sampleSi: 'Mg(NO₃)₂ / MgCO₃', reagent: 'Bunsen Heat', reagentSi: 'බන්සන් තාපය', result: 'Dense brown NO₂ gas + O₂ (nitrate) or CO₂ turning limewater milky', resultSi: 'ඝන දුඹුරු NO₂ + O₂ හෝ හුණු දියර කිරි කරන CO₂', liquidHex: '#92400e', effervescence: true },
  ],
  d_block_colours: [
    { key: 'Cr3', sample: '[Cr(H₂O)₆]³⁺', sampleSi: '[Cr(H₂O)₆]³⁺', reagent: 'd³ Complex', reagentSi: 'd³ සංකීර්ණය', result: 'Violet / Emerald-green (chloride coordination)', resultSi: 'දම් / මරකත කොළ', liquidHex: '#15803d' },
    { key: 'Mn2', sample: '[Mn(H₂O)₆]²⁺', sampleSi: '[Mn(H₂O)₆]²⁺', reagent: 'd⁵ Complex', reagentSi: 'd⁵ සංකීර්ණය', result: 'Very pale pink', resultSi: 'ඉතා ලා රෝස', liquidHex: '#fbcfe8' },
    { key: 'Fe2', sample: '[Fe(H₂O)₆]²⁺', sampleSi: '[Fe(H₂O)₆]²⁺', reagent: 'd⁶ Complex', reagentSi: 'd⁶ සංකීර්ණය', result: 'Pale apple-green', resultSi: 'ලා ඇපල් කොළ', liquidHex: '#86efac' },
    { key: 'Fe3', sample: '[Fe(H₂O)₆]³⁺', sampleSi: '[Fe(H₂O)₆]³⁺', reagent: 'd⁵ Complex', reagentSi: 'd⁵ සංකීර්ණය', result: 'Yellow-brown (hydrolysed)', resultSi: 'කහ-දුඹුරු (ජල විච්ඡේදිත)', liquidHex: '#d97706' },
    { key: 'Co2', sample: '[Co(H₂O)₆]²⁺', sampleSi: '[Co(H₂O)₆]²⁺', reagent: 'd⁷ Complex', reagentSi: 'd⁷ සංකීර්ණය', result: 'Rose pink', resultSi: 'රෝස පැහැය', liquidHex: '#f43f5e' },
    { key: 'Ni2', sample: '[Ni(H₂O)₆]²⁺', sampleSi: '[Ni(H₂O)₆]²⁺', reagent: 'd⁸ Complex', reagentSi: 'd⁸ සංකීර්ණය', result: 'Emerald green', resultSi: 'මරකත කොළ', liquidHex: '#10b981' },
    { key: 'Cu2', sample: '[Cu(H₂O)₆]²⁺', sampleSi: '[Cu(H₂O)₆]²⁺', reagent: 'd⁹ Complex', reagentSi: 'd⁹ සංකීර්ණය', result: 'Sky blue', resultSi: 'අහස් නිල්', liquidHex: '#0ea5e9' },
    { key: 'Zn2', sample: '[Zn(H₂O)₆]²⁺', sampleSi: '[Zn(H₂O)₆]²⁺', reagent: 'd¹⁰ Complex', reagentSi: 'd¹⁰ සංකීර්ණය', result: 'Colourless (full 3d¹⁰ subshell)', resultSi: 'අවර්ණ (පූර්ණ 3d¹⁰ උප කවචය)', liquidHex: '#e2e8f0' },
  ],
  d_block_complexes: [
    { key: 'cu_nh3', sample: 'Cu²⁺', sampleSi: 'Cu²⁺', reagent: 'Excess NH₄OH', reagentSi: 'අතිරික්ත NH₄OH', result: 'Deep royal-blue [Cu(NH₃)₄(H₂O)₂]²⁺ complex', resultSi: 'තද නිල් [Cu(NH₃)₄(H₂O)₂]²⁺ සංකීර්ණය', liquidHex: '#1d4ed8' },
    { key: 'cu_cl', sample: 'Cu²⁺', sampleSi: 'Cu²⁺', reagent: 'Conc. HCl', reagentSi: 'සාන්ද්‍ර HCl', result: 'Yellow-green tetrahedral [CuCl₄]²⁻', resultSi: 'කහ-කොළ චතුස්තලීය [CuCl₄]²⁻', liquidHex: '#84cc16' },
    { key: 'co_cl', sample: 'Co²⁺', sampleSi: 'Co²⁺', reagent: 'Conc. HCl', reagentSi: 'සාන්ද්‍ර HCl', result: 'Deep royal blue [CoCl₄]²⁻', resultSi: 'තද නිල් [CoCl₄]²⁻', liquidHex: '#1e3a8a' },
    { key: 'cr_oh', sample: 'Cr³⁺', sampleSi: 'Cr³⁺', reagent: 'Excess NaOH', reagentSi: 'අතිරික්ත NaOH', result: 'Grey-green ppt redissolves to dark green [Cr(OH)₄]⁻', resultSi: 'අළු-කොළ අවක්ෂේපය දියවී තද කොළ [Cr(OH)₄]⁻ සාදයි', liquidHex: '#065f46' },
  ],
  mn_oxidation: [
    { key: 'mn7', sample: '+7 (MnO₄⁻)', sampleSi: '+7 (MnO₄⁻)', reagent: 'Alkaline / Neutral KMnO₄', reagentSi: 'භාෂ්මික / උදාසීන KMnO₄', result: 'Deep purple permanganate', resultSi: 'තද දම් පැහැ පර්මැංගනේට්', liquidHex: '#7e22ce' },
    { key: 'mn6', sample: '+6 (MnO₄²⁻)', sampleSi: '+6 (MnO₄²⁻)', reagent: 'Strong OH⁻ + Reductant', reagentSi: 'ප්‍රබල OH⁻ + ඔක්සිහාරකය', result: 'Emerald green manganate(VI)', resultSi: 'මරකත කොළ මැංගනේට්(VI)', liquidHex: '#10b981' },
    { key: 'mn4', sample: '+4 (MnO₂)', sampleSi: '+4 (MnO₂)', reagent: 'Neutral Redox', reagentSi: 'උදාසීන රෙඩොක්ස්', result: 'Dark brown-black MnO₂ solid', resultSi: 'තද දුඹුරු-කළු MnO₂ ඝනය', liquidHex: '#78350f', pptHex: '#451a03' },
    { key: 'mn2', sample: '+2 (Mn²⁺)', sampleSi: '+2 (Mn²⁺)', reagent: 'Acidified H₂SO₄ + SO₃²⁻', reagentSi: 'ආම්ලික H₂SO₄ + SO₃²⁻', result: 'Almost colourless / very pale pink', resultSi: 'පාහේ අවර්ණ / ඉතා ලා රෝස', liquidHex: '#fce7f3' },
  ],
  d_block_cations: [
    { key: 'cr3', sample: 'Cr³⁺', sampleSi: 'Cr³⁺', reagent: 'Excess NaOH + H₂O₂', reagentSi: 'අතිරික්ත NaOH + H₂O₂', result: 'Green [Cr(OH)₄]⁻ oxidizes to bright yellow CrO₄²⁻ solution', resultSi: 'කොළ [Cr(OH)₄]⁻ දීප්තිමත් කහ CrO₄²⁻ බවට ඔක්සිකරණය වේ', liquidHex: '#facc15' },
    { key: 'ni', sample: 'Ni²⁺', sampleSi: 'Ni²⁺', reagent: 'DMG + NH₄OH', reagentSi: 'DMG + NH₄OH', result: 'Strawberry rose-red [Ni(DMG)₂] precipitate', resultSi: 'ස්ට්‍රෝබෙරි රෝස-රතු [Ni(DMG)₂] අවක්ෂේපය', liquidHex: '#fda4af', pptHex: '#e11d48' },
    { key: 'fe3', sample: 'Fe³⁺', sampleSi: 'Fe³⁺', reagent: 'K₄[Fe(CN)₆] / SCN⁻', reagentSi: 'K₄[Fe(CN)₆] / SCN⁻', result: 'Prussian blue ppt or blood-red [Fe(SCN)]²⁺', resultSi: 'ප්‍රෂියන් නිල් අවක්ෂේපය හෝ ලේ-රතු [Fe(SCN)]²⁺', liquidHex: '#991b1b', pptHex: '#1e3a8a' },
    { key: 'fe2', sample: 'Fe²⁺', sampleSi: 'Fe²⁺', reagent: 'K₃[Fe(CN)₆] / OH⁻', reagentSi: 'K₃[Fe(CN)₆] / OH⁻', result: 'Turnbull’s deep blue / dirty green Fe(OH)₂', resultSi: 'ටර්න්බුල් තද නිල් / අපිරිසිදු කොළ Fe(OH)₂', liquidHex: '#15803d', pptHex: '#1d4ed8' },
    { key: 'cu', sample: 'Cu²⁺', sampleSi: 'Cu²⁺', reagent: 'K₄[Fe(CN)₆]', reagentSi: 'K₄[Fe(CN)₆]', result: 'Chocolate-brown Cu₂[Fe(CN)₆] precipitate', resultSi: 'චොකලට්-දුඹුරු Cu₂[Fe(CN)₆] අවක්ෂේපය', liquidHex: '#78350f', pptHex: '#451a03' },
  ],
};

function wrapLines(text: string, maxLen = 40): string[] {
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

export const InorganicFlameEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'flame_test');

  const [flameIdx, setFlameIdx] = useState(0);
  const [cobaltGlass, setCobaltGlass] = useState(false);
  const [rxnIdx, setRxnIdx] = useState(0);
  const [running, setRunning] = useState(true);
  const [animTime, setAnimTime] = useState(0);

  const runningRef = useRef(running);
  runningRef.current = running;

  useEffect(() => {
    setRxnIdx(0);
    setFlameIdx(0);
    setCobaltGlass(false);
    setRunning(true);
  }, [practical.id, resetSignal]);

  useLabRaf(running, (dt) => {
    setAnimTime((s) => s + dt);
  });

  const flameSpec = FLAME_IONS[flameIdx] || FLAME_IONS[0];
  const rxnList = QUAL_SETS[mode] || QUAL_SETS.anions;
  const rxn = rxnList[rxnIdx] || rxnList[0];

  const handleCapture = () => {
    if (mode === 'flame_test') {
      onCaptureRow({
        ion: flameSpec.ion,
        flame: isSi ? flameSpec.flameSi : flameSpec.flame,
        cobalt: isSi ? flameSpec.cobaltSi : flameSpec.cobalt,
      });
    } else if (mode === 'nitrogen_air') {
      onCaptureRow({ stage: isSi ? rxn.sampleSi : rxn.sample, result: isSi ? rxn.resultSi : rxn.result });
    } else if (mode === 'd_block_colours') {
      onCaptureRow({ ion: isSi ? rxn.sampleSi : rxn.sample, dCount: isSi ? rxn.reagentSi : rxn.reagent, colour: isSi ? rxn.resultSi : rxn.result });
    } else if (mode === 'mn_oxidation') {
      onCaptureRow({ state: rxn.sample.split(' ')[0], species: isSi ? rxn.sampleSi : rxn.sample, colour: isSi ? rxn.resultSi : rxn.result });
    } else {
      onCaptureRow({ sample: isSi ? rxn.sampleSi : rxn.sample, reagent: isSi ? rxn.reagentSi : rxn.reagent, result: isSi ? rxn.resultSi : rxn.result });
    }
  };

  if (mode === 'flame_test') {
    const shownHex = cobaltGlass ? flameSpec.cobaltHex : flameSpec.hex;
    const tipX = 258 + Math.sin(animTime * 9) * 3.5;
    const tipY = 34 + Math.cos(animTime * 11) * 4;
    const innerTipY = 82 + Math.sin(animTime * 12) * 3;

    const flameExamples: LabExamplePreset[] = [
      {
        id: 'na_mask',
        label: 'Test Na⁺ + Cobalt Filter',
        labelSi: 'Na⁺ + කොබෝල්ට් වීදුරුව',
        active: flameIdx === 1 && cobaltGlass,
        onSelect: () => {
          setFlameIdx(1);
          setCobaltGlass(true);
        },
      },
      {
        id: 'k_lilac',
        label: 'Test K⁺ Lilac Thru Cobalt',
        labelSi: 'K⁺ ලිලැක් (කොබෝල්ට් හරහා)',
        active: flameIdx === 2 && cobaltGlass,
        onSelect: () => {
          setFlameIdx(2);
          setCobaltGlass(true);
        },
      },
      {
        id: 'ba_green',
        label: 'Test Ba²⁺ Apple Green',
        labelSi: 'Ba²⁺ ඇපල් කොළ',
        active: flameIdx === 6 && !cobaltGlass,
        onSelect: () => {
          setFlameIdx(6);
          setCobaltGlass(false);
        },
      },
    ];

    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
          <LabCanvasHeader
            title={isSi ? 'නිර්දීප්ත බන්සන් දැල්ල හා කොබෝල්ට් නිල් වීදුරුව' : 'Non-Luminous Bunsen Flame & Cobalt Blue Glass Bench'}
            readout={`${flameSpec.ion} · ${cobaltGlass ? `${isSi ? 'කොබෝල්ට් වීදුරුව හරහා' : 'Cobalt'}: ${isSi ? flameSpec.cobaltSi : flameSpec.cobalt}` : `${isSi ? 'සෘජු දැල්ල' : 'Direct'}: ${isSi ? flameSpec.flameSi : flameSpec.flame}`}`}
            running={running}
            onToggleRun={() => setRunning((r) => !r)}
          />

          <svg viewBox="0 0 540 200" fill="currentColor" className="h-auto w-full select-none">
            <circle cx="258" cy="96" r={48 + Math.sin(animTime * 7) * 4} fill={shownHex} fillOpacity="0.16" />
            <rect x="242" y="138" width="32" height="46" fill="#475569" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="220" y="180" width="76" height="10" rx="2" fill="#334155" />

            <path d={`M 240 138 Q 232 90 ${tipX} ${tipY} Q 284 90 276 138 Z`} fill={shownHex} fillOpacity="0.88" />
            <path d={`M 248 138 Q 250 105 ${258 + Math.sin(animTime * 10) * 1.5} ${innerTipY} Q 266 105 268 138 Z`} fill="#38bdf8" fillOpacity="0.72" />

            <line x1="108" y1="88" x2="254" y2="88" stroke="#cbd5e1" strokeWidth="2.5" />
            <circle cx="256" cy="88" r="4" fill={shownHex} stroke="#ffffff" strokeWidth="1" />
            <text x="110" y="76" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
              Pt / {isSi ? 'නික්‍රෝම්' : 'Nichrome'} + {flameSpec.ion}
            </text>

            {cobaltGlass && (
              <>
                <rect x="292" y="42" width="95" height="96" rx="6" fill="#1d4ed8" fillOpacity="0.46" stroke="#60a5fa" strokeWidth="2" />
                <text x="340" y="154" textAnchor="middle" fill="#93c5fd" fontSize="9.5" fontFamily="monospace">
                  {isSi ? 'කොබෝල්ට් නිල් පෙරහන' : 'Cobalt Blue Filter'}
                </text>
              </>
            )}

            <text x="270" y="22" textAnchor="middle" fill={cobaltGlass ? '#93c5fd' : shownHex} fontSize="11" fontWeight="bold" fontFamily="monospace">
              {cobaltGlass
                ? `${isSi ? 'පෙරූ වර්ණය' : 'Filtered'}: ${isSi ? flameSpec.cobaltSi : flameSpec.cobalt}`
                : `${isSi ? 'විමෝචන දැල්ල' : 'Emission Flame'}: ${isSi ? flameSpec.flameSi : flameSpec.flame}`}
            </text>
          </svg>
        </div>

        <LabExampleBar examples={flameExamples} />

        <div className="flex flex-wrap gap-1.5">
          {FLAME_IONS.map((item, idx) => (
            <LabChip
              key={item.ion}
              selected={flameIdx === idx}
              onClick={() => {
                onSetInteraction?.('interacted', true);
                setFlameIdx(idx);
              }}
              className="font-mono font-semibold"
            >
              {item.ion}
            </LabChip>
          ))}
          <LabChip
            selected={cobaltGlass}
            onClick={() => {
              onSetInteraction?.('interacted', true);
              setCobaltGlass((c) => !c);
            }}
            className="ml-auto"
          >
            <Flame className="h-3.5 w-3.5" />
            {cobaltGlass ? (isSi ? 'කොබෝල්ට් වීදුරුව: සක්‍රීයයි' : 'Cobalt Blue Glass: ON') : isSi ? 'කොබෝල්ට් නිල් වීදුරුව භාවිත කරන්න' : 'Use Cobalt Blue Glass'}
          </LabChip>
        </div>

        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
      </div>
    );
  }

  const shownResult = isSi ? rxn.resultSi : rxn.result;
  const shownSample = isSi ? rxn.sampleSi : rxn.sample;
  const shownReagent = isSi ? rxn.reagentSi : rxn.reagent;
  const obsLines = wrapLines(shownResult, isSi ? 34 : 38);
  const rxnExamples: LabExamplePreset[] = rxnList.slice(0, 3).map((item, idx) => ({
    id: item.key,
    label: `${item.sample} + ${item.reagent}`,
    labelSi: `${item.sampleSi} + ${item.reagentSi}`,
    active: rxnIdx === idx,
    onSelect: () => setRxnIdx(idx),
  }));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? 'අකාබනික පරීක්ෂණ නළ හා ප්‍රතිකාරක පීඨිකාව' : 'Inorganic Test-Tube & Reagent Bench'}
          readout={`${shownSample} + ${shownReagent}`}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
        />

        <svg viewBox="0 0 540 190" fill="currentColor" className="h-auto w-full select-none">
          <rect x="88" y="32" width="48" height="128" rx="22" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <rect x="90" y="84" width="44" height="74" rx="19" fill={rxn.liquidHex} fillOpacity="0.76" />
          {rxn.brownRing && <rect x="90" y="108" width="44" height="6" fill="#451a03" stroke="#78350f" strokeWidth="1" />}
          {rxn.pptHex && (
            <>
              <ellipse cx="112" cy="148" rx="17" ry="6" fill={rxn.pptHex} />
              {[0, 1, 2].map((idx) => (
                <circle key={idx} cx={102 + idx * 10} cy={115 + ((animTime * 20 + idx * 12) % 30)} r="1.8" fill={rxn.pptHex} fillOpacity="0.7" />
              ))}
            </>
          )}
          {rxn.effervescence &&
            [0, 1, 2, 3].map((idx) => (
              <circle key={idx} cx={100 + idx * 8 + Math.sin(animTime * 6 + idx) * 2} cy={145 - ((animTime * 46 + idx * 18) % 62)} r="2.2" fill="#f8fafc" fillOpacity="0.82" />
            ))}

          <rect x="168" y="34" width="340" height="124" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          <text x="186" y="60" fill="#7dd3fc" fontSize="12" fontWeight="bold" fontFamily="monospace">
            {isSi ? 'නියැදිය' : 'Species'}: {shownSample}
          </text>
          <text x="186" y="80" fill="#fcd34d" fontSize="11" fontFamily="monospace">
            {isSi ? 'ප්‍රතිකාරකය' : 'Reagent'}: {shownReagent}
          </text>
          {obsLines.map((line, idx) => (
            <text key={idx} x="186" y={104 + idx * 17} fill="#6ee7b7" fontSize="11" fontFamily="sans-serif">
              {line}
            </text>
          ))}
        </svg>
      </div>

      <LabExampleBar examples={rxnExamples} />

      <div className="flex flex-wrap gap-1.5">
        {rxnList.map((item, idx) => (
          <LabChip
            key={item.key}
            selected={rxnIdx === idx}
            onClick={() => {
              onSetInteraction?.('interacted', true);
              setRxnIdx(idx);
            }}
          >
            {isSi ? item.sampleSi : item.sample}
          </LabChip>
        ))}
      </div>

      <LabButton variant="primary" onClick={handleCapture}>
        <Plus className="h-3.5 w-3.5" />
        {t('lab.recordReading')}
      </LabButton>
    </div>
  );
};
