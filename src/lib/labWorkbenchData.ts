import type { LabPractical } from './labTypes.ts';
import { translateApparatusItemSi } from './labCatalogSi.ts';

export type ApparatusIconKind =
  | 'glassware'
  | 'gauge'
  | 'optics'
  | 'thermal'
  | 'electric'
  | 'balance'
  | 'stand'
  | 'burner'
  | 'chemical'
  | 'specimen'
  | 'timer';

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
  taskKind: 'bench_action' | 'record_readings';
  requiredReadings: number;
}

function inferIconKind(raw: string, engine: string): ApparatusIconKind {
  const s = raw.toLowerCase();
  if (/(stopwatch|timer|clock)/.test(s)) return 'timer';
  if (/(wooden block|pvc|hollow cylinder|metal sphere|copper wire|steel ball|brass pieces|slide|paper sheets|bob|ribbon|bottle|nail)/.test(s)) {
    return 'specimen';
  }
  if (/(vernier|micrometer|spherometer|microscope|ruler|metre rule|scale|tape|\bpin\b|pins|gauge|manometer|protractor|plumb|fiducial)/.test(s)) {
    return 'gauge';
  }
  if (/(prism|lens|spectrometer|mirror|glass block|glass slab|glass plate|cobalt|ray|lamp|crosshair|partition|lycopodium)/.test(s)) {
    return 'optics';
  }
  if (/(bunsen|burner|spirit lamp|heater|steam|crucible|flame|boiler)/.test(s)) return 'burner';
  if (/(balance|weight|mass|hanger|rider|load|lead shots)/.test(s)) return 'balance';
  if (/(thermometer|calorimeter|bath|ice|copper bar|jacket|ether|cooling|polystyrene)/.test(s)) return 'thermal';
  if (/(sonometer|tuning fork|stand|clamp|pulley|pendulum|spring|bosshead|tripod|board|cork|frame|wedge)/.test(s)) return 'stand';
  if (/(hcl|naoh|kmno4|\bacid\b|acidic|solution|salt|reagent|phenolphthalein|starch|ether|ethanol|oil|water|indicator|litmus|sample|cuso4|nacl|methanol|ki|mncl2|h2so4|kcl|brine|agar)/.test(s)) {
    return 'chemical';
  }
  if (/(\bcell\b|battery|voltmeter|ammeter|milliammeter|microammeter|galvanometer|jockey|bridge|diode|transistor|gate|\bic\b|ics\b|740\d|743\d|748\d|coil|rheostat|magnet|cathode|electrode|breadboard|potentiometer|switch|\bresistor\b|\bled\b|supply|accumulator|\bwire\b)/.test(s)) {
    return 'electric';
  }
  if (engine === 'optics_ray') return 'optics';
  if (engine === 'electricity_logic') return 'electric';
  if (engine === 'thermal_gas' || engine === 'thermochemistry') return 'thermal';
  return 'glassware';
}

function inferSpecDetails(raw: string): { spec: string; specSi: string; role: string; roleSi: string } {
  const s = raw.toLowerCase();
  if (s.includes('vernier')) {
    return {
      spec: 'LC 0.1 mm · 0–150 mm Steel Scale',
      specSi: 'කුඩාම මිනුම 0.1 mm · 0–150 mm වානේ පරිමාණය',
      role: 'Measures internal, external diameters & depth accurately without parallax.',
      roleSi: 'අභ්‍යන්තර, බාහිර විෂ්කම්භ හා ගැඹුර නිවැරදිව මැනීමට.',
    };
  }
  if (s.includes('wooden block')) {
    return {
      spec: 'Machined Hardwood Prism · L × W × H',
      specSi: 'මටසිළුටු දැව කුට්ටිය · L × W × H',
      role: 'Test specimen for external jaw clamping across three orthogonal faces.',
      roleSi: 'බාහිර හනු මගින් දිග, පළල හා උස මැනීමේ නියැදිය.',
    };
  }
  if (s.includes('pvc') || s.includes('hollow cylinder')) {
    return {
      spec: 'Rigid PVC Cylinder · Bore & Depth',
      specSi: 'කුහර PVC නළය · අභ්‍යන්තර විෂ්කම්භය හා ගැඹුර',
      role: 'Target cavity for inside jaws (inner bore) and depth probe stem.',
      roleSi: 'අභ්‍යන්තර හනු හා ගැඹුරු දණ්ඩ භාවිතයෙන් මැනීම සඳහා.',
    };
  }
  if (s.includes('metal sphere') || s.includes('steel ball')) {
    return {
      spec: 'Turned Chrome Steel Bearing · Ø ≈ 18–25 mm',
      specSi: 'වානේ ගෝල නියැදිය · Ø ≈ 18–25 mm',
      role: 'Curved metallic specimen for multi-axis diameter averaging.',
      roleSi: 'අක්ෂ කිහිපයක් ඔස්සේ මධ්‍යන්‍ය විෂ්කම්භය මැනීමට.',
    };
  }
  if (s.includes('micrometer') || s.includes('screw')) {
    return {
      spec: 'LC 0.01 mm · Pitch 0.5 mm · Ratchet',
      specSi: 'කුඩාම මිනුම 0.01 mm · පිච් 0.5 mm',
      role: 'Ratchet ensures uniform gripping pressure on thin wires or sheets.',
      roleSi: 'සිහින් කම්බි හා තහඩු ඝනකම සම පීඩනයෙන් මැනීමට.',
    };
  }
  if (s.includes('spherometer')) {
    return {
      spec: 'LC 0.01 mm · Tripod Leg Pitch a ≈ 40 mm',
      specSi: 'කුඩාම මිනුම 0.01 mm · පාද දුර 40 mm',
      role: 'Measures sagitta h of spherical lenses and mirrors for radius R.',
      roleSi: 'ගෝලීය පෘෂ්ඨවල උස h මැන වක්‍රතා අරය R සෙවීමට.',
    };
  }
  if (s.includes('travelling microscope') || s.includes('microscope')) {
    return {
      spec: 'LC 0.01 mm · Dual Vernier Rail',
      specSi: 'කුඩාම මිනුම 0.01 mm · වර්නියර් පීල්ල',
      role: 'Tracks capillary bore diameters and real/apparent optical depth.',
      roleSi: 'කේශික කුහර විෂ්කම්භ හා දෘශ්‍ය ගැඹුර මැනීමට.',
    };
  }
  if (s.includes('burette')) {
    return {
      spec: '50.00 cm³ Borosilicate · LC 0.05 cm³',
      specSi: '50.00 cm³ බොරෝසිලිකේට් · කුඩාම මිනුම 0.05 cm³',
      role: 'Delivers titrant dropwise down to the half-division (0.05 cm³).',
      roleSi: 'අනුමාපන ද්‍රාවණය බිංදුවෙන් බිංදුව (0.05 cm³) මැන එක් කිරීමට.',
    };
  }
  if (s.includes('pipette')) {
    return {
      spec: '25.0 cm³ Class A Bulb · ±0.03 cm³',
      specSi: '25.0 cm³ සම්මත පිපෙට්ටුව · ±0.03 cm³',
      role: 'Transfers an exact aliquot into the titration conical flask.',
      roleSi: 'නිශ්චිත ද්‍රාවණ පරිමාවක් කේතුක ප්ලාස්කුවට මැන ගැනීමට.',
    };
  }
  if (s.includes('volumetric flask')) {
    return {
      spec: '250.0 cm³ Class A · ±0.15 cm³ @ 27 °C',
      specSi: '250.0 cm³ සම්මත · ±0.15 cm³ @ 27 °C',
      role: 'Prepares primary standard solutions up to the etched ring mark.',
      roleSi: 'නියමිත සාන්ද්‍රණයකින් සම්මත ද්‍රාවණ පිළියෙළ කිරීමට.',
    };
  }
  if (s.includes('measuring cylinder') || s.includes('eudiometer')) {
    return {
      spec: 'Graduated Borosilicate · 0.5 cm³ Subdivisions',
      specSi: 'ක්‍රමාංකිත වීදුරු නළය · 0.5 cm³ බෙදීම්',
      role: 'Measures collected gas or displaced liquid volume at eye-level meniscus.',
      roleSi: 'එකතු වූ වායු හෝ ද්‍රව පරිමාව ඇස් මට්ටමින් මැනීමට.',
    };
  }
  if (s.includes('thermometer')) {
    return {
      spec: '-10 to 110 °C · LC 0.1–0.5 °C',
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
      spec: 'Centre-Zero ±30 div · Null Detector',
      specSi: 'මධ්‍ය-ශූන්‍ය ±30 · ශූන්‍ය අනාවරකය',
      role: 'Detects exact bridge balance point when deflection returns to zero.',
      roleSi: 'ධාරාව ශූන්‍ය වන නිවැරදි සමතුලිත ලක්ෂ්‍යය හඳුනා ගැනීමට.',
    };
  }
  if (s.includes('potentiometer') || s.includes('metre bridge') || s.includes('bridge')) {
    return {
      spec: '100.0 cm Uniform Constantan Wire · mm Scale',
      specSi: '100.0 cm ඒකාකාර ප්‍රතිරෝධ කම්බිය · mm පරිමාණය',
      role: 'Measures potential gradient or resistance ratio at zero galvanometer current.',
      roleSi: 'ශූන්‍ය ධාරා අවස්ථාවේදී විභව අනුක්‍රමණය හෝ ප්‍රතිරෝධ අනුපාතය මැනීමට.',
    };
  }
  if (s.includes('voltmeter') || s.includes('ammeter') || s.includes('milliammeter') || s.includes('microammeter')) {
    return {
      spec: 'Moving-Coil / Digital Meter · Anti-Parallax Mirror',
      specSi: 'මිනුම් මීටරය · අසම්පාත රහිත පරිමාණය',
      role: 'Monitors branch potential difference or circuit current.',
      roleSi: 'පරිපථයේ විභව අන්තරය හෝ විද්‍යුත් ධාරාව මැනීමට.',
    };
  }
  if (s.includes('74') || s.includes('transistor') || s.includes('diode') || s.includes('breadboard')) {
    return {
      spec: '5 V TTL / Silicon Junction Semiconductor Rig',
      specSi: '5 V TTL / සිලිකන් අර්ධ සන්නායක පුවරුව',
      role: 'Demonstrates non-linear I–V characteristics, gain β, or Boolean logic.',
      roleSi: 'අර්ධ සන්නායක I–V ලක්ෂණ, ලාභය හෝ තාර්කික ද්වාර පරීක්ෂාව.',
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
  if (s.includes('prism') || s.includes('lens') || s.includes('glass slab') || s.includes('mirror')) {
    return {
      spec: 'Optical Crown Glass (n ≈ 1.50–1.52)',
      specSi: 'ප්‍රකාශ ක්‍රවුන් වීදුරු (n ≈ 1.50–1.52)',
      role: 'Refracts or reflects monochromatic light along measured beam paths.',
      roleSi: 'ආලෝක කිරණ වර්තනය හෝ පරාවර්තනය මැනීම සඳහා.',
    };
  }
  if (s.includes('tuning fork') || s.includes('sonometer') || s.includes('resonance tube')) {
    return {
      spec: 'Acoustic Standing-Wave Rig · 256–512 Hz',
      specSi: 'ධ්වනි ස්ථාවර තරංග උපකරණය · 256–512 Hz',
      role: 'Excites stationary transverse wire modes or air-column resonance.',
      roleSi: 'තන්තු හෝ වායු කුළුණු අනුනාද තරංග ඇති කිරීමට.',
    };
  }
  if (s.includes('stopwatch') || s.includes('timer')) {
    return {
      spec: '0.01–0.1 s Digital Quartz Chronometer',
      specSi: '0.01–0.1 s ඩිජිටල් කාල මාපකය',
      role: 'Times 20 full oscillations or reaction clock endpoints accurately.',
      roleSi: 'දෝලන 20 ක කාලය හෝ ප්‍රතික්‍රියා කාලය මැනීමට.',
    };
  }
  if (s.includes('bunsen') || s.includes('burner') || s.includes('heater') || s.includes('steam')) {
    return {
      spec: 'Controlled Thermal Source · Air Collar',
      specSi: 'පාලිත තාප ප්‍රභවය · වායු කපාටය',
      role: 'Provides clean blue heating flame, steam chest, or flame excitation.',
      roleSi: 'නිර්දීප්ත තාපනය, හුමාල සැපයුම සහ පහන් සිළු පරීක්ෂාව සඳහා.',
    };
  }
  if (s.includes('slotted') || s.includes('weight') || s.includes('mass') || s.includes('balance') || s.includes('lead shots')) {
    return {
      spec: 'Calibrated Brass/Steel Masses · ±0.1 g',
      specSi: 'ක්‍රමාංකිත ස්කන්ධ කට්ටලය / තුලාව',
      role: 'Applies known gravitational tension, load, or counter-balance force.',
      roleSi: 'නිශ්චිත ගුරුත්ව බර, ආතතිය හෝ ස්කන්ධ තුලනය යෙදීමට.',
    };
  }
  if (s.includes('u-tube') || s.includes("hare's") || s.includes('capillary') || s.includes('quill')) {
    return {
      spec: 'Uniform Bore Borosilicate Capillary / Manometer',
      specSi: 'ඒකාකාර කුහර වීදුරු නළය / මැනෝමීටරය',
      role: 'Supports balanced liquid heads, air columns, or capillary meniscus rise.',
      roleSi: 'ද්‍රව කඳන්, සිරවූ වායු කඳන් හෝ කේශික නැග්ම මැනීමට.',
    };
  }
  if (/(acid|naoh|hcl|h2so4|kmno4|solution|oil|water|indicator|starch|phenol|kcl|brine|ethanol|methanol)/.test(s)) {
    return {
      spec: 'Analytical Grade Reagent / Working Fluid',
      specSi: 'විශ්ලේෂණ ශ්‍රේණියේ ප්‍රතිකාරකය / ද්‍රවය',
      role: 'Standardized reagent prepared at ambient temperature (~27 °C).',
      roleSi: 'සම්මත සාන්ද්‍රණයෙන් යුත් පරීක්ෂණ ද්‍රාවණය (~27 °C).',
    };
  }
  return {
    spec: 'Calibrated Bench Component · Ready',
    specSi: 'ක්‍රමාංකිත විද්‍යාගාර උපාංගය · සූදානම්',
    role: 'Mounted cleanly on the bench for direct interactive control and capture.',
    roleSi: 'සෘජු පාලනය සහ පාඨාංක සටහන් කිරීම සඳහා මේසය මත සූදානම් කර ඇත.',
  };
}

export function getApparatusSpecs(practical: LabPractical): ApparatusSpec[] {
  return practical.apparatus.map((item, idx) => {
    const details = inferSpecDetails(item);
    return {
      id: `${practical.id}-app-${idx}`,
      name: item,
      nameSi: translateApparatusItemSi(item),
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

  if (stepIdx === 0) {
    return {
      taskKind: 'bench_action',
      requiredReadings: 0,
      whyEn:
        'Check zero offset, least count, and initial instrument alignment before varying the independent parameter.',
      whySi:
        'ස්වායත්ත විචල්‍යය වෙනස් කිරීමට පෙර ශූන්‍ය දෝෂය, කුඩාම මිනුම සහ උපකරණ පෙළගැස්ම තහවුරු කර ගන්න.',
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
