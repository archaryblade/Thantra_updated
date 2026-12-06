import type { LabPractical } from './labTypes.ts';

export type ApparatusIconKind =
  | 'glassware'
  | 'gauge'
  | 'optics'
  | 'thermal'
  | 'electric'
  | 'balance'
  | 'stand'
  | 'burner'
  | 'chemical';

export interface ApparatusSpec {
  id: string;
  name: string;
  nameSi: string;
  iconKind: ApparatusIconKind;
  spec: string;
  specSi: string;
  role: string;
  roleSi: string;
}

export interface StepCoachInfo {
  whyEn: string;
  whySi: string;
  taskKind: 'place_apparatus' | 'bench_action' | 'record_readings';
  requiredReadings: number;
}

function inferIconKind(raw: string, engine: string): ApparatusIconKind {
  const s = raw.toLowerCase();
  if (/(vernier|micrometer|spherometer|microscope|ruler|scale|tape|pin|gauge)/.test(s)) return 'gauge';
  if (/(prism|lens|spectrometer|mirror|glass block|cobalt|ray|lamp|crosshair)/.test(s)) return 'optics';
  if (/(bunsen|burner|spirit lamp|heater|steam|crucible|flame)/.test(s)) return 'burner';
  if (/(balance|weight|mass|hanger|rider|load)/.test(s)) return 'balance';
  if (/(thermometer|calorimeter|bath|ice|copper bar|jacket|ether|cooling)/.test(s)) return 'thermal';
  if (/(cell|battery|voltmeter|ammeter|galvanometer|jockey|bridge|diode|transistor|gate|ic|coil|rheostat|magnet|cathode|electrode|wire)/.test(s)) return 'electric';
  if (/(stand|clamp|pulley|pendulum|spring|bosshead|tripod|board)/.test(s)) return 'stand';
  if (/(hcl|naoh|kmno4|acid|solution|salt|reagent|phenolphthalein|starch|ether|ethanol|oil|water|indicator|litmus|sample|ribbon)/.test(s)) return 'chemical';
  if (engine === 'optics_ray') return 'optics';
  if (engine === 'electricity_logic') return 'electric';
  if (engine === 'thermal_gas' || engine === 'thermochemistry') return 'thermal';
  return 'glassware';
}

function inferSpecDetails(raw: string): { spec: string; specSi: string; role: string; roleSi: string } {
  const s = raw.toLowerCase();
  if (s.includes('vernier')) {
    return {
      spec: 'LC 0.1 mm · 0–150 mm',
      specSi: 'කුඩාම මිනුම 0.1 mm · 0–150 mm',
      role: 'Measures internal, external diameters & depth accurately without parallax.',
      roleSi: 'අභ්‍යන්තර, බාහිර විෂ්කම්භ හා ගැඹුර නිවැරදිව මැනීමට.',
    };
  }
  if (s.includes('micrometer') || s.includes('screw')) {
    return {
      spec: 'LC 0.01 mm · Pitch 0.5 mm',
      specSi: 'කුඩාම මිනුම 0.01 mm · පිච් 0.5 mm',
      role: 'Ratchet ensures uniform gripping pressure on thin wires or sheets.',
      roleSi: 'සිහින් කම්බි හා තහඩු ඝනකම සම පීඩනයෙන් මැනීමට.',
    };
  }
  if (s.includes('spherometer')) {
    return {
      spec: 'LC 0.01 mm · a ≈ 40 mm',
      specSi: 'කුඩාම මිනුම 0.01 mm · පාද දුර 40 mm',
      role: 'Measures sagitta h of spherical lenses and mirrors for radius R.',
      roleSi: 'ගෝලීය පෘෂ්ඨවල උස h මැන වක්‍රතා අරය R සෙවීමට.',
    };
  }
  if (s.includes('travelling microscope') || s.includes('microscope')) {
    return {
      spec: 'LC 0.01 mm · 0–150 mm Vernier',
      specSi: 'කුඩාම මිනුම 0.01 mm · වර්නියර් පරිමාණය',
      role: 'Tracks capillary bore diameters and real/apparent optical depth.',
      roleSi: 'කේශික කුහර විෂ්කම්භ හා දෘශ්‍ය ගැඹුර මැනීමට.',
    };
  }
  if (s.includes('burette')) {
    return {
      spec: '50.00 cm³ · LC 0.05 cm³',
      specSi: '50.00 cm³ · කුඩාම මිනුම 0.05 cm³',
      role: 'Delivers titrant dropwise down to the half-division (0.05 cm³).',
      roleSi: 'අනුමාපන ද්‍රාවණය බිංදුවෙන් බිංදුව (0.05 cm³) මැන එක් කිරීමට.',
    };
  }
  if (s.includes('pipette')) {
    return {
      spec: '25.0 cm³ · ±0.03 cm³ Class A',
      specSi: '25.0 cm³ · ±0.03 cm³ සම්මත',
      role: 'Transfers an exact aliquot into the titration conical flask.',
      roleSi: 'නිශ්චිත ද්‍රාවණ පරිමාවක් කේතුක ප්ලාස්කුවට මැන ගැනීමට.',
    };
  }
  if (s.includes('volumetric flask')) {
    return {
      spec: '250.0 cm³ · ±0.15 cm³ @ 27 °C',
      specSi: '250.0 cm³ · ±0.15 cm³ @ 27 °C',
      role: 'Prepares primary standard solutions up to the etched ring mark.',
      roleSi: 'නියමිත සාන්ද්‍රණයකින් සම්මත ද්‍රාවණ පිළියෙළ කිරීමට.',
    };
  }
  if (s.includes('thermometer')) {
    return {
      spec: '-10 to 110 °C · ±0.5 °C',
      specSi: '-10 සිට 110 °C · ±0.5 °C',
      role: 'Reads equilibrium temperature at eye level avoiding parallax.',
      roleSi: 'ඇස් මට්ටමින් නිවැරදි තාප සමතුලිත උෂ්ණත්වය කියවීමට.',
    };
  }
  if (s.includes('calorimeter') || s.includes('polystyrene')) {
    return {
      spec: 'Insulated Vessel · Known m_c c_c',
      specSi: 'තාප පරිවාරක භාජනය · දන්නා m_c c_c',
      role: 'Minimizes heat exchange with surroundings during thermal mixing.',
      roleSi: 'තාප මිශ්‍රණයේදී පරිසරය සමඟ තාප හුවමාරුව අවම කිරීමට.',
    };
  }
  if (s.includes('galvanometer')) {
    return {
      spec: 'Centre-Zero ±30 mA · Null Detector',
      specSi: 'මධ්‍ය-ශූන්‍ය ±30 mA · ශූන්‍ය අනාවරකය',
      role: 'Detects exact bridge balance point when deflection returns to zero.',
      roleSi: 'ධාරාව ශූන්‍ය වන නිවැරදි සමතුලිත ලක්ෂ්‍යය හඳුනා ගැනීමට.',
    };
  }
  if (s.includes('spectrometer')) {
    return {
      spec: '1′ Arc Vernier · Collimator + Telescope',
      specSi: '1′ කෝණික වර්නියරය · කොලිමේටරය + දුරේක්ෂය',
      role: 'Measures prism apex angle A and minimum deviation D precisely.',
      roleSi: 'ප්‍රිස්ම ශීර්ෂ කෝණය A හා අවම අපගමනය D මැනීමට.',
    };
  }
  if (s.includes('stopwatch') || s.includes('timer')) {
    return {
      spec: '0.1 s Resolution · Digital',
      specSi: '0.1 s විභේදනය · ඩිජිටල්',
      role: 'Times 20 full oscillations or reaction clock endpoints.',
      roleSi: 'දෝලන 20 ක කාලය හෝ ප්‍රතික්‍රියා කාලය මැනීමට.',
    };
  }
  if (s.includes('bunsen') || s.includes('burner')) {
    return {
      spec: 'Collar-Controlled Blue Flame',
      specSi: 'වායු කපාටය සහිත නිල් දැල්ල',
      role: 'Provides non-luminous clean heating or flame emission excitation.',
      roleSi: 'නිර්දීප්ත තාපනය සහ පහන් සිළු පරීක්ෂාව සඳහා.',
    };
  }
  return {
    spec: 'NIE Standard Lab Spec',
    specSi: 'NIE සම්මත විද්‍යාගාර උපකරණය',
    role: 'Positioned and calibrated on bench before recording measurements.',
    roleSi: 'පාඨාංක ගැනීමට පෙර මේසය මත නිවැරදිව සවිකර ක්‍රමාංකනය කෙරේ.',
  };
}

export function getApparatusSpecs(practical: LabPractical): ApparatusSpec[] {
  return practical.apparatus.map((item, idx) => {
    const details = inferSpecDetails(item);
    return {
      id: `${practical.id}-app-${idx}`,
      name: item,
      nameSi: item,
      iconKind: inferIconKind(item, practical.simEngine),
      spec: details.spec,
      specSi: details.specSi,
      role: details.role,
      roleSi: details.roleSi,
    };
  });
}

export function getStepCoachInfo(practical: LabPractical, stepIdx: number): StepCoachInfo {
  const total = practical.steps.length;
  const step = practical.steps[stepIdx];
  const hl = (step?.highlightControl || '').toLowerCase();
  const txt = `${step?.title || ''} ${step?.instruction || ''}`.toLowerCase();

  if (stepIdx === 0) {
    return {
      taskKind: 'place_apparatus',
      requiredReadings: 0,
      whyEn:
        'Assembling and inspecting every instrument first checks zero error, least count, and safe bench alignment before taking data.',
      whySi:
        'පරීක්ෂණය ඇරඹීමට පෙර සියලු උපකරණ නිවැරදිව මේසය මත තැබීමෙන් ශූන්‍ය දෝෂ, කුඩාම මිනුම සහ ආරක්ෂිත පෙළගැස්ම තහවුරු වේ.',
    };
  }

  if (stepIdx >= total - 1 || /(record|repeat|plot|graph|capture|concordant|tabulate)/.test(txt)) {
    const minReq = practical.graphConfig ? 3 : 2;
    return {
      taskKind: 'record_readings',
      requiredReadings: minReq,
      whyEn: practical.graphConfig
        ? `Logging at least ${minReq} spread-out readings minimizes random error and yields a reliable best-fit gradient on your graph.`
        : `Taking ${minReq}+ consistent readings verifies repeatability (concordancy) and reduces human timing or meniscus error.`,
      whySi: practical.graphConfig
        ? `අවම වශයෙන් පාඨාංක ${minReq} ක් වත් සටහන් කිරීමෙන් අහඹු දෝෂ අඩු වී නිවැරදි හොඳම ගැළපුම් රේඛාවක් ලැබේ.`
        : `එකඟ පාඨාංක ${minReq} ක් හෝ ඊට වැඩි ගණනක් ගැනීමෙන් නිරීක්ෂණවල නිරවද්‍යතාව හා පුනරාවර්තන හැකියාව තහවුරු වේ.`,
    };
  }

  if (hl.includes('starch') || txt.includes('meniscus') || txt.includes('titrate')) {
    return {
      taskKind: 'bench_action',
      requiredReadings: 1,
      whyEn:
        'Eye-level meniscus reading and controlled dropwise addition near the endpoint prevent parallax and over-titration overshoot.',
      whySi:
        'ඇස් මට්ටමින් මෙනිස්කසය කියවීම හා අන්ත ලක්ෂ්‍යය අසලදී බිංදුවෙන් බිංදුව එක් කිරීම අසම්පාත හා අධි-අනුමාපන දෝෂ වළක්වයි.',
    };
  }

  if (txt.includes('null') || txt.includes('balance') || txt.includes('equilibrium') || txt.includes('resonance')) {
    return {
      taskKind: 'bench_action',
      requiredReadings: 1,
      whyEn:
        'At true balance, null point, or resonance, the net error signal drops to zero, giving maximum measurement sensitivity.',
      whySi:
        'නිවැරදි තුලන, ශූන්‍ය හෝ අනුනාද ලක්ෂ්‍යයේදී දෝෂ සංඥාව ශූන්‍ය වන බැවින් මැනුම් සංවේදීතාව උපරිම වේ.',
    };
  }

  return {
    taskKind: 'bench_action',
    requiredReadings: 1,
    whyEn:
      'Varying the independent control directly on the apparatus reveals the physical response so you can capture accurate measurements.',
    whySi:
      'මේසය මත ඇති උපකරණය කෙලින්ම වෙනස් කිරීමෙන් භෞතික හෝ රසායනික ප්‍රතිචාරය නිරීක්ෂණය කර නිවැරදි පාඨාංක ගත හැක.',
  };
}
