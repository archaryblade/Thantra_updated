import type { LabPractical } from './labTypes.ts';
import type { Language } from './i18n.ts';
import { PHYSICS_PRACTICALS } from './labCatalogPhysics.ts';
import { CHEMISTRY_PRACTICALS } from './labCatalogChemistry.ts';
import { PHYSICS_PRACTICALS_SI, type LabPracticalSiOverlay } from './labCatalogPhysicsSi.ts';
import { CHEMISTRY_PRACTICALS_SI } from './labCatalogChemistrySi.ts';

export type { LabPracticalSiOverlay };

const ALL_OVERLAYS_SI: Record<string, LabPracticalSiOverlay> = {
  ...PHYSICS_PRACTICALS_SI,
  ...CHEMISTRY_PRACTICALS_SI,
};

let cachedApparatusSiMap: Map<string, string> | null = null;

function buildApparatusSiMap(): Map<string, string> {
  if (cachedApparatusSiMap) return cachedApparatusSiMap;
  const map = new Map<string, string>();
  const all = [...PHYSICS_PRACTICALS, ...CHEMISTRY_PRACTICALS];
  for (const practical of all) {
    const si = ALL_OVERLAYS_SI[practical.id];
    if (!si) continue;
    practical.apparatus.forEach((item, idx) => {
      const tr = si.apparatus[idx];
      if (tr) {
        map.set(item, tr);
        map.set(item.toLowerCase().trim(), tr);
      }
    });
  }
  cachedApparatusSiMap = map;
  return map;
}

export function getPracticalSi(id: string): LabPracticalSiOverlay | undefined {
  return ALL_OVERLAYS_SI[id];
}

export function translateApparatusItemSi(raw: string): string {
  const map = buildApparatusSiMap();
  return map.get(raw) ?? map.get(raw.toLowerCase().trim()) ?? raw;
}

export function getLocalizedPractical(practical: LabPractical, lang: Language): LabPractical {
  if (lang !== 'si') return practical;
  const si = ALL_OVERLAYS_SI[practical.id];
  if (!si) return practical;

  return {
    ...practical,
    aim: si.aim || practical.aim,
    apparatus: si.apparatus.length === practical.apparatus.length ? si.apparatus : practical.apparatus,
    steps: practical.steps.map((s, idx) => {
      const tr = si.steps[idx];
      return tr
        ? { ...s, title: tr.title, instruction: tr.instruction }
        : s;
    }),
    precautions: si.precautions.length > 0 ? si.precautions : practical.precautions,
    preLabQuestions: si.preLabQuestions.length > 0 ? si.preLabQuestions : practical.preLabQuestions,
    postLabQuestions: si.postLabQuestions.length > 0 ? si.postLabQuestions : practical.postLabQuestions,
    tableColumns: practical.tableColumns.map((col) => {
      const tr = si.tableColumns[col.key];
      if (!tr) return col;
      return {
        ...col,
        label: tr.label || col.label,
        unit: tr.unit ?? col.unit,
      };
    }),
    graphConfig: practical.graphConfig
      ? {
          ...practical.graphConfig,
          xLabel: si.graphConfig?.xLabel || practical.graphConfig.xLabel,
          yLabel: si.graphConfig?.yLabel || practical.graphConfig.yLabel,
          deriveFromRegression: practical.graphConfig.deriveFromRegression
            ? {
                ...practical.graphConfig.deriveFromRegression,
                label: si.graphConfig?.deriveLabel || practical.graphConfig.deriveFromRegression.label,
                formulaDesc: si.graphConfig?.formulaDesc || practical.graphConfig.deriveFromRegression.formulaDesc,
              }
            : undefined,
        }
      : undefined,
    standardValue: practical.standardValue
      ? {
          ...practical.standardValue,
          label: si.standardValueLabel || practical.standardValue.label,
        }
      : undefined,
  };
}
