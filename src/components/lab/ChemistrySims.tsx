import React from 'react';
import type { ChemistrySimEngineId } from '../../lib/labTypes.ts';
import type { SimEngineProps } from './physics/types.ts';
import { AtomicVseprEngine } from './chemistry/AtomicVseprEngine.tsx';
import { GlasswareBalanceGasEngine } from './chemistry/GlasswareBalanceGasEngine.tsx';
import { ThermochemistryEngine } from './chemistry/ThermochemistryEngine.tsx';
import { TitrationBenchEngine } from './chemistry/TitrationBenchEngine.tsx';
import { InorganicFlameEngine } from './chemistry/InorganicFlameEngine.tsx';
import { KineticsEquilibriumEngine } from './chemistry/KineticsEquilibriumEngine.tsx';
import { OrganicElectrochemEngine } from './chemistry/OrganicElectrochemEngine.tsx';

export const ChemistrySims: React.FC<SimEngineProps> = (props) => {
  const engine = props.practical.simEngine as ChemistrySimEngineId;

  switch (engine) {
    case 'atomic_vsepr':
      return <AtomicVseprEngine {...props} />;
    case 'glassware_gas':
      return <GlasswareBalanceGasEngine {...props} />;
    case 'thermochemistry':
      return <ThermochemistryEngine {...props} />;
    case 'titration_bench':
      return <TitrationBenchEngine {...props} />;
    case 'inorganic_flame':
      return <InorganicFlameEngine {...props} />;
    case 'kinetics_equil':
      return <KineticsEquilibriumEngine {...props} />;
    case 'organic_electrochem':
      return <OrganicElectrochemEngine {...props} />;
    default:
      return <InorganicFlameEngine {...props} />;
  }
};
