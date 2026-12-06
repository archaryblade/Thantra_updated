export type LabSubject = 'physics' | 'chemistry';

export type PhysicsSimEngineId =
  | 'precision_gauge'
  | 'mechanics_osc'
  | 'hydrostatics_fluid'
  | 'waves_acoustics'
  | 'optics_ray'
  | 'thermal_gas'
  | 'electricity_logic';

export type ChemistrySimEngineId =
  | 'atomic_vsepr'
  | 'glassware_gas'
  | 'thermochemistry'
  | 'titration_bench'
  | 'inorganic_flame'
  | 'kinetics_equil'
  | 'organic_electrochem';

export type LabSimEngineId = PhysicsSimEngineId | ChemistrySimEngineId;

export interface LabStep {
  title: string;
  instruction: string;
  highlightControl?: string;
}

export interface LabQuestion {
  q: string;
  a: string;
}

export interface LabTableColumn {
  key: string;
  label: string;
  unit?: string;
}

export interface LabGraphConfig {
  xKey: string;
  yKey: string;
  xLabel: string;
  yLabel: string;
  deriveFromRegression?: {
    label: string;
    unit: string;
    formulaDesc: string;
    /** mathjs expression with variables `slope`, `intercept`, and optional `simParams` scalars */
    expr: string;
    standardValue: number;
  };
}

export interface LabStandardValue {
  label: string;
  value: number;
  unit: string;
}

export interface LabPractical {
  id: string;
  numberLabel: string;
  subject: LabSubject;
  unitCode: string;
  unitTitle: string;
  title: string;
  titleSi: string;
  aim: string;
  apparatus: string[];
  theoryFormula: string;
  steps: LabStep[];
  precautions: string[];
  preLabQuestions: LabQuestion[];
  postLabQuestions: LabQuestion[];
  tableColumns: LabTableColumn[];
  graphConfig?: LabGraphConfig;
  standardValue?: LabStandardValue;
  sampleRows: Array<Record<string, number | string>>;
  simEngine: LabSimEngineId;
  simParams: Record<string, string | number | boolean | string[]>;
}
