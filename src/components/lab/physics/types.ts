import type { LabPractical } from '../../../lib/labTypes.ts';
import type { LabWorkbenchMode, WorkbenchBenchState } from '../../../lib/labWorkbenchDefs.ts';

export type WorkbenchCoachMode = LabWorkbenchMode;
export type BenchViewPreset = 'overview' | 'meniscus' | 'loupe';

export interface SimEngineProps {
  practical: LabPractical;
  activeStep: number;
  onCaptureRow: (row: Record<string, number | string>) => void;
  coachMode?: WorkbenchCoachMode;
  viewPreset?: BenchViewPreset;
  audioEnabled?: boolean;
  allApparatusPlaced?: boolean;
  benchState?: WorkbenchBenchState;
  onSetInteraction?: (key: string, value: boolean | number | string) => void;
  onSetInteractions?: (patch: Record<string, boolean | number | string>) => void;
  resetSignal?: number;
  onBenchInteraction?: (actionId: string) => void;
  onSandboxWarning?: (warning: string | null) => void;
}
