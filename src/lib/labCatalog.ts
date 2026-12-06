import { PHYSICS_PRACTICALS } from './labCatalogPhysics.ts';
import { CHEMISTRY_PRACTICALS } from './labCatalogChemistry.ts';
import type { LabPractical, LabSubject } from './labTypes.ts';

export * from './labTypes.ts';
export { PHYSICS_PRACTICALS, CHEMISTRY_PRACTICALS };

export const ALL_LAB_PRACTICALS: LabPractical[] = [
  ...PHYSICS_PRACTICALS,
  ...CHEMISTRY_PRACTICALS,
];

export function getPracticalsBySubject(subject: LabSubject): LabPractical[] {
  return subject === 'physics' ? PHYSICS_PRACTICALS : CHEMISTRY_PRACTICALS;
}

export function getPracticalById(id: string): LabPractical | undefined {
  return ALL_LAB_PRACTICALS.find((p) => p.id === id);
}

const UNIT_TITLES_SI: Record<string, string> = {
  Measurement: 'මිනුම්',
  Mechanics: 'යාන්ත්‍ර විද්‍යාව',
  'Mechanics (Hydrostatics)': 'යාන්ත්‍ර විද්‍යාව (ද්‍රවස්ථිතිය)',
  'Mechanics (SHM)': 'යාන්ත්‍ර විද්‍යාව (සරල අනුවර්තී චලිතය)',
  'Mechanics (Boyle / Pressure)': 'යාන්ත්‍ර විද්‍යාව (බොයිල් නියමය / පීඩනය)',
  'Oscillations & Waves': 'දෝලන හා තරංග',
  Optics: 'ප්‍රකාශ විද්‍යාව',
  'Thermal Physics': 'තාප භෞතික විද්‍යාව',
  'Current Electricity': 'ධාරා විද්‍යුතය',
  Electronics: 'ඉලෙක්ට්‍රොනික විද්‍යාව',
  'Properties of Matter': 'පදාර්ථයේ ගුණ',
  'Atomic Structure': 'පරමාණුක ව්‍යුහය',
  'Structure & Bonding': 'ව්‍යුහය හා බන්ධන',
  'Chemical Calculations': 'රසායනික ගණනය කිරීම්',
  'Gaseous State': 'වායුමය අවස්ථාව',
  Energetics: 'ශක්ති විද්‍යාව',
  'Inorganic Chemistry (s-Block)': 'අකාබනික රසායනය (s-ගොනුව)',
  'Inorganic Chemistry (Anions)': 'අකාබනික රසායනය (ඇනායන)',
  'Inorganic Chemistry (Nitrogen)': 'අකාබනික රසායනය (නයිට්‍රජන්)',
  'Inorganic Chemistry (Halogens)': 'අකාබනික රසායනය (හැලජන)',
  'Inorganic Chemistry (Redox Titration)': 'අකාබනික රසායනය (රෙඩොක්ස් අනුමාපන)',
  'Inorganic Chemistry (d-Block)': 'අකාබනික රසායනය (d-ගොනුව)',
  'Inorganic Chemistry (Cations)': 'අකාබනික රසායනය (කැටායන)',
  Hydrocarbons: 'හයිඩ්‍රොකාබන',
  'Oxygenated Organic Compounds': 'ඔක්සිජන් අඩංගු කාබනික සංයෝග',
  'Nitrogenous Organic Compounds': 'නයිට්‍රජන් අඩංගු කාබනික සංයෝග',
  'Chemical Kinetics': 'රසායනික චාලක විද්‍යාව',
  'Chemical Equilibrium': 'රසායනික සමතුලිතතාව',
  'Ionic Equilibrium': 'අයනික සමතුලිතතාව',
  'Ionic Equilibrium (Titration)': 'අයනික සමතුලිතතාව (අනුමාපන)',
  'Solubility Equilibrium': 'ද්‍රාව්‍යතා සමතුලිතතාව',
  'Phase Equilibrium': 'කලාප සමතුලිතතාව',
  Electrochemistry: 'විද්‍යුත් රසායනය',
  'Industrial & Environmental Chemistry': 'කර්මාන්ත හා පාරිසරික රසායනය',
  'Analytical / Environmental Chemistry': 'විශ්ලේෂණ / පාරිසරික රසායනය',
  'Environmental Chemistry': 'පාරිසරික රසායනය',
};

export function getLocalizedUnitTitle(title: string, lang: 'en' | 'si'): string {
  if (lang === 'si') return UNIT_TITLES_SI[title] ?? title;
  return title;
}

export function getUnitOptionsForSubject(
  subject: LabSubject,
  lang: 'en' | 'si' = 'en'
): Array<{ code: string; title: string; count: number }> {
  const list = getPracticalsBySubject(subject);
  const map = new Map<string, { code: string; title: string; count: number }>();
  for (const item of list) {
    const prev = map.get(item.unitCode);
    if (prev) {
      prev.count += 1;
    } else {
      map.set(item.unitCode, {
        code: item.unitCode,
        title: getLocalizedUnitTitle(item.unitTitle, lang),
        count: 1,
      });
    }
  }
  return Array.from(map.values());
}
