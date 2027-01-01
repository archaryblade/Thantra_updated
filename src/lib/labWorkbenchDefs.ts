import type { LabPractical } from './labTypes.ts';
import { getPracticalSi } from './labCatalogSi.ts';
import { getApparatusSpecs, getStepCoachInfo, type ApparatusIconKind } from './labWorkbenchData.ts';

export type LabWorkbenchMode = 'guided' | 'sandbox';

export interface WorkbenchApparatusItem {
  id: string;
  name: string;
  nameSi: string;
  iconKind: ApparatusIconKind;
  slotId: string;
  slotLabel: string;
  slotLabelSi: string;
  spec: string;
  specSi: string;
  role: string;
  roleSi: string;
}

export interface WorkbenchBenchState {
  placedIds: string[];
  interactions: Record<string, boolean | number | string>;
  skippedStepIds: string[];
  attemptSeed: number;
  readingsCount: number;
}

export interface WorkbenchEvalContext {
  practical: LabPractical;
  state: WorkbenchBenchState;
  rows: Array<Record<string, number | string>>;
}

export interface WorkbenchStepDef {
  id: string;
  title: string;
  titleSi: string;
  instruction: string;
  instructionSi: string;
  why: string;
  whySi: string;
  highlightControl?: string;
  done: (ctx: WorkbenchEvalContext) => boolean;
}

export interface WorkbenchMistakeRule {
  id: string;
  severity: 'warning' | 'error';
  title: string;
  titleSi: string;
  message: string;
  messageSi: string;
  why: string;
  whySi: string;
  active: (ctx: WorkbenchEvalContext) => boolean;
}

export interface WorkbenchDefinition {
  apparatus: WorkbenchApparatusItem[];
  steps: WorkbenchStepDef[];
  mistakeRules: WorkbenchMistakeRule[];
}


function hasInteraction(ctx: WorkbenchEvalContext, key: string): boolean {
  return Boolean(ctx.state.interactions[key]);
}

function numInteraction(ctx: WorkbenchEvalContext, key: string, fallback = 0): number {
  const v = ctx.state.interactions[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function buildLatentFusionDef(practical: LabPractical): WorkbenchDefinition {
  const apparatus: WorkbenchApparatusItem[] = [
    {
      id: 'calorimeter',
      name: 'Copper Calorimeter + Stirrer',
      nameSi: 'තඹ කැලරිමීටරය හා කලතනය',
      iconKind: 'thermal',
      slotId: 'slot-cal',
      slotLabel: 'Bench Center',
      slotLabelSi: 'මේස මධ්‍යය',
      spec: 'm_c ≈ 62 g · c_c = 390 J/(kg·K)',
      specSi: 'm_c ≈ 62 g · c_c = 390 J/(kg·K)',
      role: 'Holds warm water; its heat capacity m_c c_c must be included in energy conservation.',
      roleSi: 'උණුසුම් ජලය රඳවයි; තාප ධාරිතාව m_c c_c ගණනයට ඇතුළත් කළ යුතුය.',
    },
    {
      id: 'jacket',
      name: 'Wooden Insulating Jacket & Lid',
      nameSi: 'ලී තාප පරිවාරක ආවරණය',
      iconKind: 'stand',
      slotId: 'slot-jacket',
      slotLabel: 'Outer Insulation',
      slotLabelSi: 'බාහිර පරිවරණය',
      spec: 'Polished wood sheath + felt collar',
      specSi: 'ලී ආවරණය හා පියන',
      role: 'Shields the calorimeter cup from convective draughts and room heat exchange.',
      roleSi: 'පරිසරය සමඟ සිදුවන සංවහන තාප හුවමාරුව අවම කරයි.',
    },
    {
      id: 'thermometer',
      name: '0.2 °C Thermometer',
      nameSi: '0.2 °C උෂ්ණත්වමානය',
      iconKind: 'gauge',
      slotId: 'slot-therm',
      slotLabel: 'Lid Bore',
      slotLabelSi: 'පියනේ සිදුර',
      spec: 'LC 0.2 °C · -10 to 50 °C',
      specSi: 'කුඩාම මිනුම 0.2 °C · -10–50 °C',
      role: 'Measures initial θ₁ and equilibrium θ₂ with eye-level meniscus reading.',
      roleSi: 'ඇස් මට්ටමින් θ₁ හා θ₂ උෂ්ණත්ව නිවැරදිව මැනීමට.',
    },
    {
      id: 'blotted_ice',
      name: 'Crushed Ice + Filter Paper',
      nameSi: 'කැබලි කළ අයිස් + පෙරහන් කඩදාසි',
      iconKind: 'chemical',
      slotId: 'slot-ice',
      slotLabel: 'Ice Prep Tray',
      slotLabelSi: 'අයිස් සූදානම් තැටිය',
      spec: '0.0 °C crushed ice, surface-dried',
      specSi: '0.0 °C පිසදැමූ අයිස් කැබලි',
      role: 'Dry 0 °C ice blotted on filter paper prevents 0 °C liquid water clinging to pieces.',
      roleSi: 'පෙරහන් කඩදාසියෙන් තෙතමනය පිසදැමූ වියළි 0 °C අයිස් සපයයි.',
    },
    {
      id: 'balance',
      name: 'Top-Pan Balance (0.1 g)',
      nameSi: 'ඉහළ තැටි තුලාව (0.1 g)',
      iconKind: 'balance',
      slotId: 'slot-bal',
      slotLabel: 'Weighing Pad',
      slotLabelSi: 'කිරුම් පුවරුව',
      spec: 'LC 0.1 g · Max 500 g',
      specSi: 'කුඩාම මිනුම 0.1 g · උපරිම 500 g',
      role: 'Weighs m_c, m_(c+w), and final m_(c+w+ice) to deduce m_ice = m₃ − m₂.',
      roleSi: 'm_c, m_(c+w), සහ m_ice = m₃ − m₂ ස්කන්ධ නිවැරදිව කිරා ගැනීමට.',
    },
  ];

  const steps: WorkbenchStepDef[] = [
    {
      id: 'assemble',
      title: 'Inspect Calorimeter Jacket & Zero Readings',
      titleSi: 'කැලරිමීටර ආවරණය හා ශූන්‍ය මිනුම් පරීක්ෂා කරන්න',
      instruction: 'Verify the wooden jacket is ON and inspect empty cup mass m_c and room temperature on the bench.',
      instructionSi: 'ලී පරිවාරක ආවරණය ON බව තහවුරු කර හිස් කැලරිමීටර ස්කන්ධය m_c පරීක්ෂා කරන්න.',
      why: 'Including the outer jacket prevents draught losses, and weighing m_c ensures m_c c_c is not omitted from the heat balance.',
      whySi: 'පරිවාරක ආවරණය තාප හානි වළක්වන අතර m_c කිරා ගැනීමෙන් කැලරිමීටරයේ තාප ධාරිතාව ගණනයට එක් වේ.',
      highlightControl: 'assembly',
      done: (ctx) => ctx.state.interactions['jacketPlaced'] !== false && (hasInteraction(ctx, 'interacted') || hasInteraction(ctx, 'inspectedApparatus')),
    },
    {
      id: 'warm_water',
      title: 'Warm Water to θ₁ ≈ θ_room + 5 °C (33–35 °C)',
      titleSi: 'ජලය θ₁ ≈ θ_room + 5 °C (33–35 °C) තෙක් රත් කරන්න',
      instruction: 'Set initial water temperature θ₁ around 33–35 °C (about 5 °C above 28 °C ambient) and read θ₁ in the Scale Loupe.',
      instructionSi: 'ආරම්භක ජල උෂ්ණත්වය θ₁ ≈ 33–35 °C වන සේ සකසා විශාලකයෙන් θ₁ කියවන්න.',
      why: 'Starting ~5 °C above room temperature balances heat lost during the warm phase with heat gained during the cool phase (Rumford radiation compensation).',
      whySi: 'කාමර උෂ්ණත්වයට වඩා ~5 °C ඉහළින් ඇරඹීමෙන් උණුසුම් අවධියේ තාප හානිය හා සිසිල් අවධියේ තාප ලාභය තුලනය වේ.',
      highlightControl: 'theta1',
      done: (ctx) =>
        numInteraction(ctx, 'theta1', 28) >= 31.5 &&
        hasInteraction(ctx, 'theta1Read'),
    },
    {
      id: 'blot_and_mix',
      title: 'Blot Dry Ice & Drop Pieces Into Calorimeter',
      titleSi: 'අයිස් වියළා කැලරිමීටරයට එක් කරන්න',
      instruction: 'Keep Filter Paper blotting ON, add dry crushed ice piece-by-piece, and stir gently until melted.',
      instructionSi: 'පෙරහන් කඩදාසි වියළීම සක්‍රීයව තබා වියළි අයිස් එක් කර සම්පූර්ණයෙන් දියවන තෙක් කලතන්න.',
      why: 'Wet clinging 0 °C water increases weighed m_ice without absorbing latent heat of fusion L_f, causing a lower calculated L_f.',
      whySi: 'තෙත් අයිස්වල ඇලී ඇති 0 °C ජලය ගුප්ත තාපය අවශෝෂණය නොකර ස්කන්ධය වැඩි කරන බැවින් L_f අගය අඩු වේ.',
      highlightControl: 'runMix',
      done: (ctx) =>
        hasInteraction(ctx, 'iceMixed') &&
        hasInteraction(ctx, 'iceBlotted') &&
        hasInteraction(ctx, 'stirred'),
    },
    {
      id: 'read_theta2',
      title: 'Inspect Final θ₂ (Above Dew Point) & Weigh m₃',
      titleSi: 'අවසන් θ₂ (තුෂාර අංකයට ඉහළින්) කියවා m₃ කිරන්න',
      instruction: 'Verify eye-level thermometer reading in the Scale Loupe so θ₂ stays above the dew point (~20.6 °C), avoiding condensation.',
      instructionSi: 'ඇස් මට්ටමින් විශාලකය හරහා θ₂ කියවන්න; ඝනීභවනය වැළැක්වීමට θ₂ > 20.6 °C විය යුතුය.',
      why: 'If the copper cup cools below dew point, water vapour condenses outside and dumps latent heat of vaporization L_v into the system.',
      whySi: 'තඹ බඳුන තුෂාර අංකයට වඩා සිසිල් වුවහොත් පිටත ජල වාෂ්ප ඝනීභවනය වී L_v තාපය මුදා හරී.',
      highlightControl: 'loupe',
      done: (ctx) =>
        hasInteraction(ctx, 'iceMixed') &&
        hasInteraction(ctx, 'theta2Read') &&
        numInteraction(ctx, 'theta2', 0) >= 20.6,
    },
    {
      id: 'compute_log',
      title: 'Calculate L_f & Log Reading to Table',
      titleSi: 'L_f ගණනය කර වගුවේ සටහන් කරන්න',
      instruction: 'Enter your calculated L_f from the energy balance formula (including m_c c_c), check within tolerance, and click Record Reading.',
      instructionSi: 'm_c c_c ඇතුළත් තාප තුලන සමීකරණයෙන් L_f ගණනය කර ඇතුළත් කර පාඨාංකය සටහන් කරන්න.',
      why: 'Real lab work requires deriving L_f from your own noisy balance and thermometer readings rather than reading a hidden constant.',
      whySi: 'සැබෑ විද්‍යාගාර පරීක්ෂණයකදී නියතය කෙලින්ම නොලැබෙන අතර මිනුම් වලින් L_f ගණනය කළ යුතුය.',
      highlightControl: 'record',
      done: (ctx) => ctx.rows.length >= 1,
    },
  ];

  const mistakeRules: WorkbenchMistakeRule[] = [
    {
      id: 'wet_ice',
      severity: 'error',
      title: 'Wet / Unblotted Ice Used',
      titleSi: 'තෙත් අයිස් භාවිතා කර ඇත',
      message: 'Clinging 0 °C water added extra mass to m_final without absorbing L_f, depressing your computed L_f by ~10%.',
      messageSi: 'අයිස් මත ඇලී තිබූ 0 °C ජලය නිසා m_ice වැඩි වී ගණනය කළ L_f අගය ~10% කින් පහළ වැටී ඇත.',
      why: 'Liquid water already at 0 °C undergoes no solid-to-liquid phase change.',
      whySi: 'දැනටමත් ද්‍රව අවස්ථාවේ ඇති 0 °C ජලය විලීන ගුප්ත තාපය අවශෝෂණය නොකරයි.',
      active: (ctx) => hasInteraction(ctx, 'iceMixed') && !hasInteraction(ctx, 'iceBlotted'),
    },
    {
      id: 'below_dew',
      severity: 'error',
      title: 'Cooled Below Room Dew Point (Condensation)',
      titleSi: 'තුෂාර අංකයට වඩා සිසිල් වී ඇත',
      message: 'Mist formed on the outer copper cup! Ambient water vapour released latent heat L_v into the calorimeter, warming θ₂.',
      messageSi: 'බාහිර පෘෂ්ඨය මත ජල වාෂ්ප ඝනීභවනය වීමෙන් මුදා හළ තාපය නිසා θ₂ ඉහළ ගොස් ඇත.',
      why: 'Too much ice dropped θ₂ below 20.6 °C. Reduce ice mass or raise θ₁.',
      whySi: 'අයිස් වැඩිපුර දැමීම නිසා θ₂ < 20.6 °C වී ඇත.',
      active: (ctx) => hasInteraction(ctx, 'iceMixed') && numInteraction(ctx, 'theta2', 25) < 20.6,
    },
    {
      id: 'no_jacket',
      severity: 'warning',
      title: 'Insulating Jacket / Lid Missing',
      titleSi: 'තාප පරිවාරක ආවරණය නොමැත',
      message: 'Unshielded calorimeter exchanges heat ~3× faster with room air during mixing, skewing θ₂.',
      messageSi: 'ආවරණය නොමැති නිසා පරිසරය සමඟ තාප හුවමාරුව 3× වේගවත් වේ.',
      why: 'The wooden jacket creates a stagnant air pocket around the polished copper vessel.',
      whySi: 'ලී ආවරණය මගින් සංවහන තාප හානිය අවම කරයි.',
      active: (ctx) => ctx.state.interactions['jacketPlaced'] === false && hasInteraction(ctx, 'iceMixed'),
    },
    {
      id: 'no_comp',
      severity: 'warning',
      title: 'No Radiation Heat-Loss Compensation',
      titleSi: 'තාප හුවමාරු තුලනය නොමැත',
      message: 'Starting θ₁ near room temperature means the cup spends the entire experiment colder than air and absorbs net room heat.',
      messageSi: 'θ₁ කාමර උෂ්ණත්වය අසලින් ඇරඹීම නිසා මුළු කාලය පුරාම පරිසරයෙන් තාපය උරා ගනී.',
      why: 'Set θ₁ ≈ 33–35 °C so θ₂ drops equally below 28 °C.',
      whySi: 'θ₁ ≈ 33–35 °C ලෙස ගැනීමෙන් තාප ලාභය හා හානිය තුලනය වේ.',
      active: (ctx) => hasInteraction(ctx, 'iceMixed') && !hasInteraction(ctx, 'heatCompensated'),
    },
    {
      id: 'parallax',
      severity: 'warning',
      title: 'Thermometer Parallax Offset Active',
      titleSi: 'උෂ්ණත්වමාන අසම්පාත දෝෂය',
      message: 'Eye level is shifted away from the mercury thread inside the Scale Loupe, biasing your θ reading.',
      messageSi: 'ඇස් මට්ටම රසදිය කඳට ලම්බක නොවීම නිසා කියවීමේ දෝෂයක් ඇති වේ.',
      why: 'Align eye level to 0.0 offset in the loupe before recording.',
      whySi: 'නිවැරදි කියවීම සඳහා ඇස් මට්ටම ශූන්‍යයට සකසන්න.',
      active: (ctx) => Math.abs(numInteraction(ctx, 'parallaxOffset', 0)) >= 0.25,
    },
  ];

  return { apparatus, steps, mistakeRules };
}

function buildHydrostaticsDef(practical: LabPractical, mode: string): WorkbenchDefinition {
  const baseApps = getApparatusSpecs(practical).map((a, idx) => ({
    ...a,
    slotId: `slot-${idx}`,
    slotLabel: idx === 0 ? 'Stand / Base' : `Bench Slot ${idx + 1}`,
    slotLabelSi: idx === 0 ? 'ආධාරකය / පාදම' : `මේස ස්ථානය ${idx + 1}`,
  }));

  if (mode === 'utube') {
    const steps: WorkbenchStepDef[] = [
      {
        id: 'assemble',
        title: 'Verify Vertical Glass U-Tube & mm Scale',
        titleSi: 'සිරස් වීදුරු U-නළය හා mm පරිමාණය පරීක්ෂා කරන්න',
        instruction: 'Check the vertical U-tube zero datum against the millimetre scale and verify zero trapped bubbles.',
        instructionSi: 'U-නළයේ සිරස් බව හා ශූන්‍ය මට්ටම mm පරිමාණයෙන් පරීක්ෂා කරන්න.',
        why: 'The U-tube must stand truly vertical against the millimetre scale so column heights h_w and h_l are true vertical heads.',
        whySi: 'U-නළය සිරස්ව පැවතීමෙන් පමණක් h_w සහ h_l නිවැරදි සිරස් පීඩන හිස් ලෙස මැනිය හැක.',
        done: (ctx) => hasInteraction(ctx, 'interacted') || hasInteraction(ctx, 'columnAdjusted') || hasInteraction(ctx, 'inspectedApparatus'),
      },
      {
        id: 'pour_water',
        title: 'Fill Lower U-Bend With Distilled Water',
        titleSi: 'U-වංගුව ආස්‍රැත ජලයෙන් පුරවන්න',
        instruction: 'Ensure water fills the U-bend cleanly with no trapped air bubbles.',
        instructionSi: 'වායු බුබුළු නොමැතිව පහළ U-වංගුව ජලයෙන් පුරවන්න.',
        why: 'An air bubble breaks hydrostatic pressure continuity between the left and right limbs.',
        whySi: 'වායු බුබුළක් සිරවුවහොත් දෙපස බාහු අතර ද්‍රවස්ථිතික පීඩන සම්බන්ධතාව බිඳ වැටේ.',
        done: (ctx) => !hasInteraction(ctx, 'airBubble') && (hasInteraction(ctx, 'columnAdjusted') || hasInteraction(ctx, 'interacted')),
      },
      {
        id: 'add_oil',
        title: 'Add Coconut Oil & Adjust h_l',
        titleSi: 'පොල්තෙල් එක් කර h_l වෙනස් කරන්න',
        instruction: 'Drag the oil column height h_l up or down and watch water level h_w respond above the common interface datum.',
        instructionSi: 'තෙල් කඳ උස h_l ඉහළ පහළ ඇද ජල කඳ h_w වෙනස් වන අයුරු නිරීක්ෂණය කරන්න.',
        why: 'At the horizontal oil–water interface datum, pressure in both limbs equals P_atm + h_w ρ_w g = P_atm + h_l ρ_l g.',
        whySi: 'පොදු තිරස් අතුරු මුහුණත් මට්ටමේදී දෙපස බාහුවල පීඩනය සමාන වේ.',
        done: (ctx) => hasInteraction(ctx, 'columnAdjusted'),
      },
      {
        id: 'record_plot',
        title: 'Record 4+ Heights & Plot h_w vs h_l',
        titleSi: 'උසවල් 4+ ක් සටහන් කර h_w එදිරිව h_l අඳින්න',
        instruction: 'Log multiple (h_l, h_w) pairs to verify linearity and deduce RD from the best-fit gradient.',
        instructionSi: 'නිවැරදි සාපේක්ෂ ඝනත්වය බෑවුමෙන් සෙවීමට (h_l, h_w) යුගල 4 ක් පමණ සටහන් කරන්න.',
        why: 'Plotting h_w against h_l cancels zero offset and averages out meniscus reading scatter.',
        whySi: 'ප්‍රස්තාරයේ බෑවුම ගැනීමෙන් ශූන්‍ය දෝෂ සහ අහඹු කියවීම් දෝෂ ඉවත් වේ.',
        done: (ctx) => ctx.rows.length >= 3,
      },
    ];

    const mistakeRules: WorkbenchMistakeRule[] = [
      {
        id: 'utube_bubble',
        severity: 'error',
        title: 'Air Bubble Trapped in U-Bend',
        titleSi: 'U-වංගුවේ වායු බුබුළක් සිරවී ඇත',
        message: 'A compressed pocket of air at the bottom bend breaks liquid pressure transmission, shifting h_w!',
        messageSi: 'පතුලේ වායු බුබුළක් සිරවීම නිසා පීඩන සම්ප්‍රේෂණය වෙනස් වී h_w වැරදි අගයක් ගනී!',
        why: 'Tap the U-tube gently or refill slowly down the wall to purge the bubble.',
        whySi: 'නළය මෘදුව තට්ටු කර වායු බුබුළ ඉවත් කරන්න.',
        active: (ctx) => hasInteraction(ctx, 'airBubble'),
      },
      {
        id: 'utube_miscible',
        severity: 'warning',
        title: 'Miscible Liquid Selected in U-Tube',
        titleSi: 'U-නළයේ මිශ්‍ර වන ද්‍රවයක් භාවිතා කර ඇත',
        message: 'Brine / aqueous salt solutions slowly mix with water across the junction! Use Hare’s apparatus for miscible liquids.',
        messageSi: 'ලුණු ද්‍රාවණය ජලය සමඟ මිශ්‍ර වන බැවින් තියුණු අතුරු මුහුණතක් නොසෑදේ — හෙයාර් උපකරණය භාවිතා කරන්න.',
        why: 'A U-tube requires two immiscible liquids (such as water + coconut oil or paraffin).',
        whySi: 'U-නළය සුදුසු වන්නේ අමිශ්‍ර ද්‍රව සඳහා පමණි.',
        active: (ctx) => hasInteraction(ctx, 'miscibleLiquid'),
      },
    ];

    return { apparatus: baseApps, steps, mistakeRules };
  }

  if (mode === 'hares') {
    const steps: WorkbenchStepDef[] = [
      {
        id: 'assemble',
        title: 'Inspect Inverted Hare’s U-Tube & Two Beakers',
        titleSi: 'උඩුකුරු U-නළය හා බීකර දෙක පරීක්ෂා කරන්න',
        instruction: 'Verify both glass limbs dip cleanly into the distilled water and CuSO₄ beakers.',
        instructionSi: 'වීදුරු බාහු දෙක ආස්‍රැත ජලය හා CuSO₄ බීකර තුළ නිවැරදිව ගිලී ඇති බව තහවුරු කරන්න.',
        why: 'An air cushion at the top T-junction keeps miscible CuSO₄ and water separated while sharing the same reduced pressure.',
        whySi: 'ඉහළ වායු කලාපය මිශ්‍ර වන ද්‍රව දෙක වෙන්ව තබා එකම අඩු පීඩනය යොදයි.',
        done: (ctx) => hasInteraction(ctx, 'interacted') || hasInteraction(ctx, 'columnAdjusted') || hasInteraction(ctx, 'inspectedApparatus'),
      },
      {
        id: 'suction',
        title: 'Apply Gentle Suction & Close Pinch Clip',
        titleSi: 'වාතය උරා පින්ච් ක්ලිප් එක වසන්න',
        instruction: 'Draw columns upward by reducing top air pressure, then seal the rubber pinch clip airtight.',
        instructionSi: 'ඉහළින් වාතය ඉවත් කර ද්‍රව කඳන් ඉහළට ඇද ක්ලිප් එක තදින් වසන්න.',
        why: 'If the pinch clip leaks, air enters and both columns slowly sink while you measure.',
        whySi: 'ක්ලිප් එකෙන් වාතය කාන්දු වුවහොත් කඳන් උස පහළ බසී.',
        done: (ctx) => !hasInteraction(ctx, 'clipLeak') && hasInteraction(ctx, 'columnAdjusted'),
      },
      {
        id: 'record',
        title: 'Measure h_w, h_l From Free Surfaces & Plot',
        titleSi: 'නිදහස් පෘෂ්ඨවල සිට h_w, h_l මැන සටහන් කරන්න',
        instruction: 'Log 4+ pairs of vertical heights above each beaker surface to compute RD from slope h_w/h_l.',
        instructionSi: 'බීකර දෙකේ නිදහස් මට්ටම්වල සිට උස මැන යුගල 4+ ක් සටහන් කරන්න.',
        why: 'Measuring from each beaker surface removes any beaker liquid level offset.',
        whySi: 'බීකර මට්ටම්වල වෙනස මැනුමට බලපෑම් නොකරයි.',
        done: (ctx) => ctx.rows.length >= 3,
      },
    ];

    const mistakeRules: WorkbenchMistakeRule[] = [
      {
        id: 'hares_leak',
        severity: 'error',
        title: 'Pinch Clip Air Leak Active',
        titleSi: 'පින්ච් ක්ලිප් එකෙන් වාතය කාන්දු වේ',
        message: 'Rubber tube clip is not airtight — internal pressure rises toward P_atm and both columns drift downward!',
        messageSi: 'ක්ලිප් එක තද නොවීම නිසා පීඩනය වැඩි වී ද්‍රව කඳන් පහළ බසී!',
        why: 'Seal the pinch clip tightly after drawing suction.',
        whySi: 'වාතය ඉවත් කළ පසු ක්ලිප් එක සම්පූර්ණයෙන් වසන්න.',
        active: (ctx) => hasInteraction(ctx, 'clipLeak'),
      },
    ];

    return { apparatus: baseApps, steps, mistakeRules };
  }

  return buildGenericDef(practical);
}

function buildGenericDef(practical: LabPractical): WorkbenchDefinition {
  const rawApps = getApparatusSpecs(practical);
  const siOverlay = getPracticalSi(practical.id);
  const apparatus: WorkbenchApparatusItem[] = rawApps.map((a, idx) => ({
    ...a,
    slotId: `slot-${idx}`,
    slotLabel: `Bench Slot ${idx + 1}`,
    slotLabelSi: `මේස ස්ථානය ${idx + 1}`,
  }));

  const steps: WorkbenchStepDef[] = practical.steps.map((s, idx) => {
    const coach = getStepCoachInfo(practical, idx);
    const total = practical.steps.length;
    const stepSi = siOverlay?.steps[idx];
    return {
      id: `step-${idx}`,
      title: s.title,
      titleSi: stepSi?.title || s.title,
      instruction: s.instruction,
      instructionSi: stepSi?.instruction || s.instruction,
      why: coach.whyEn,
      whySi: coach.whySi,
      highlightControl: s.highlightControl,
      done: (ctx) => {
        if (idx === total - 1) return ctx.rows.length >= coach.requiredReadings;
        if (idx === 0) {
          return (
            hasInteraction(ctx, 'interacted') ||
            hasInteraction(ctx, 'inspectedApparatus') ||
            ctx.rows.length >= 1
          );
        }
        return (
          hasInteraction(ctx, 'interacted') &&
          (ctx.rows.length >= Math.min(2, idx) || total <= 2)
        );
      },
    };
  });

  const mistakeRules: WorkbenchMistakeRule[] = [];

  if (practical.simEngine === 'titration_bench') {
    mistakeRules.push(
      {
        id: 'over_titrated',
        severity: 'error',
        title: 'Endpoint Overshot (Over-Titration)',
        titleSi: 'අන්ත ලක්ෂ්‍යය ඉක්මවා ඇත',
        message: 'More titrant was delivered than the equivalence volume — indicator colour intensity is overshot!',
        messageSi: 'සමකතා පරිමාව ඉක්මවා ද්‍රාවණය එක් කර ඇත — අගය වැඩි වේ!',
        why: 'Near the endpoint, switch to single-drop (+0.05 cm³) additions and swirl.',
        whySi: 'අන්ත ලක්ෂ්‍යය අසලදී +0.05 cm³ බැගින් බිංදුවෙන් බිංදුව එක් කරන්න.',
        active: (ctx) => hasInteraction(ctx, 'overTitrated'),
      },
      {
        id: 'missing_starch',
        severity: 'warning',
        title: 'Starch Not Added Near Straw-Yellow Stage',
        titleSi: 'ලා පිදුරු පැහැයේදී පිෂ්ඨ දර්ශකය එක් කර නැත',
        message: 'Without starch indicator added near the straw-yellow I₂ stage, the sharp blue-black transition cannot be seen clearly.',
        messageSi: 'පිෂ්ඨ දර්ශකය නොමැතිව තියුණු නිල්-කළු වර්ණ විපර්යාසය හඳුනාගැනීම අපහසුය.',
        why: 'Add starch only after most I₂ is reduced to pale straw yellow.',
        whySi: 'ද්‍රාවණය ලා කහ පැහැ වූ පසු පිෂ්ඨය එක් කරන්න.',
        active: (ctx) => hasInteraction(ctx, 'missingStarch'),
      },
      {
        id: 'titration_parallax',
        severity: 'warning',
        title: 'Burette Meniscus Parallax Offset',
        titleSi: 'බියුරෙට්ටු මෙනිස්කස අසම්පාත දෝෂය',
        message: 'Viewing meniscus above or below eye level shifts your reading by ±0.05–0.15 cm³.',
        messageSi: 'ඇස් මට්ටමින් බියුරෙට්ටුව නොබැලීමෙන් පරිමා කියවීමේ දෝෂ ඇති වේ.',
        why: 'Align eye level inside the Scale Loupe with the bottom of the concave meniscus.',
        whySi: 'අවතල මෙනිස්කසයේ පතුල ඇස් මට්ටමට ගන්න.',
        active: (ctx) => Math.abs(numInteraction(ctx, 'parallaxOffset', 0)) >= 0.04,
      }
    );
  } else if (practical.simEngine === 'mechanics_osc') {
    mistakeRules.push({
      id: 'large_angle',
      severity: 'warning',
      title: 'Large Pendulum Amplitude (> 15°)',
      titleSi: 'විශාල අවලම්බ විස්තාරය (> 15°)',
      message: 'Small-angle SHM approximation T = 2π√(L/g) breaks down at large release angles — nonlinear period increases!',
      messageSi: 'විශාල කෝණවලදී සරල අනුවර්තී චලිත සන්නිකර්ෂණය බිඳ වැටී ආවර්ත කාලය වැඩි වේ!',
      why: 'Release the bob with small angular displacement (< 10°) for SHM accuracy.',
      whySi: 'නිවැරදි SHM ආවර්ත කාලය සඳහා කුඩා කෝණයකින් (< 10°) නිදහස් කරන්න.',
      active: (ctx) => hasInteraction(ctx, 'largeAngle'),
    });
  } else if (practical.simEngine === 'precision_gauge') {
    mistakeRules.push({
      id: 'zero_error_uncorrected',
      severity: 'warning',
      title: 'Non-Zero Instrument Zero Error Present',
      titleSi: 'ශූන්‍ය දෝෂය පවතී',
      message: 'Check the zero error before logging! Subtract signed zero error: Reading = Observed − Zero Error.',
      messageSi: 'පාඨාංකය සටහන් කිරීමට පෙර ශූන්‍ය දෝෂය අඩු කර නිවැරදි කරන්න.',
      why: 'Every precision gauge must have its closed-jaw zero reading checked first.',
      whySi: 'මිනුමට පෙර ශූන්‍ය දෝෂය පරීක්ෂා කිරීම අනිවාර්ය වේ.',
      active: (ctx) => hasInteraction(ctx, 'zeroErrorPresent') && !hasInteraction(ctx, 'zeChecked'),
    });
  } else if (practical.simEngine === 'electricity_logic') {
    mistakeRules.push({
      id: 'shorted_cell',
      severity: 'error',
      title: 'Excessive Current / Polarization Warning',
      titleSi: 'අධික ධාරාව / ධ්‍රැවීකරණ දෝෂය',
      message: 'Drawing high current continuously heats the wire and polarizes the dry cell, dropping terminal EMF.',
      messageSi: 'අධික ධාරාවක් ඇදීමෙන් කම්බිය රත් වී කෝෂයේ වි.ගා.බ. අඩු වේ.',
      why: 'Open the tap key between readings and keep rheostat load moderate.',
      whySi: 'පාඨාංක අතර කාලයේදී ස්පර්ශ යතුර විවෘතව තබන්න.',
      active: (ctx) => hasInteraction(ctx, 'highCurrent'),
    });
  }

  return { apparatus, steps, mistakeRules };
}

export function getWorkbenchDef(practical: LabPractical): WorkbenchDefinition {
  const mode = String(practical.simParams.mode || '');
  const baseDef =
    mode === 'latent_fusion'
      ? buildLatentFusionDef(practical)
      : practical.simEngine === 'hydrostatics_fluid'
        ? buildHydrostaticsDef(practical, mode)
        : buildGenericDef(practical);

  const totalApparatus = baseDef.apparatus.length;
  const assembleStep: WorkbenchStepDef = {
    id: 'assemble_apparatus',
    title: 'Inspect Calibrated Bench Setup',
    titleSi: 'ක්‍රමාංකිත මේස සැකසුම පරීක්ෂා කරන්න',
    instruction:
      'The apparatus is pre-rigged on the live bench. Expand Apparatus in the toolbar above to inspect specifications and roles before taking readings.',
    instructionSi:
      'උපකරණ සජීවී මේසය මත කල්තියා සකසා ඇත. පාඨාංක ගැනීමට පෙර පිරිවිතර සහ කාර්යභාරය බැලීමට ඉහළ උපකරණ බොත්තම විවෘත කරන්න.',
    why: 'Verifying instrument ranges, least counts, and calibration before measuring prevents systematic errors in experimental data.',
    whySi:
      'මිනුම් ගැනීමට පෙර උපකරණවල පරාස, අවම මිනුම සහ ක්‍රමාංකනය පරීක්ෂා කිරීම ක්‍රමවත් දෝෂ වළක්වා ගැනීමට උපකාරී වේ.',
    highlightControl: 'apparatus',
    done: (ctx) => ctx.state.placedIds.length >= totalApparatus,
  };

  return {
    apparatus: baseDef.apparatus,
    steps: [assembleStep, ...baseDef.steps],
    mistakeRules: baseDef.mistakeRules,
  };
}
