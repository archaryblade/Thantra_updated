import React from 'react';
import type { PhysicsSimEngineId } from '../../lib/labTypes.ts';
import type { SimEngineProps } from './physics/types.ts';
import { PrecisionGaugeEngine } from './physics/PrecisionGaugeEngine.tsx';
import { MechanicsOscillationEngine } from './physics/MechanicsOscillationEngine.tsx';
import { HydrostaticsFluidsEngine } from './physics/HydrostaticsFluidsEngine.tsx';
import { WavesAcousticsEngine } from './physics/WavesAcousticsEngine.tsx';
import { OpticsRayEngine } from './physics/OpticsRayEngine.tsx';
import { ThermalGasEngine } from './physics/ThermalGasEngine.tsx';
import { ElectricityLogicEngine } from './physics/ElectricityLogicEngine.tsx';

export const PhysicsSims: React.FC<SimEngineProps> = (props) => {
  const engine = props.practical.simEngine as PhysicsSimEngineId;

  switch (engine) {
    case 'precision_gauge':
      return <PrecisionGaugeEngine {...props} />;
    case 'mechanics_osc':
      return <MechanicsOscillationEngine {...props} />;
    case 'hydrostatics_fluid':
      return <HydrostaticsFluidsEngine {...props} />;
    case 'waves_acoustics':
      return <WavesAcousticsEngine {...props} />;
    case 'optics_ray':
      return <OpticsRayEngine {...props} />;
    case 'thermal_gas':
      return <ThermalGasEngine {...props} />;
    case 'electricity_logic':
      return <ElectricityLogicEngine {...props} />;
    default:
      return <PrecisionGaugeEngine {...props} />;
  }
};
