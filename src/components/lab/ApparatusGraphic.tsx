import React from 'react';
import type { ApparatusIconKind } from '../../lib/labWorkbenchData.ts';

interface ApparatusGraphicProps {
  name: string;
  iconKind: ApparatusIconKind;
  className?: string;
}

/**
 * Crisp inline vector apparatus artwork for the Apparatus Box tiles and Spec Inspector.
 * Covers physical specimens (wooden block, PVC cylinder, steel sphere), precision gauges,
 * electrical rigs, acoustic tools, thermal gear, optics, and chemistry glassware.
 */
export const ApparatusGraphic: React.FC<ApparatusGraphicProps> = ({
  name,
  iconKind,
  className = 'h-12 w-12',
}) => {
  const s = name.toLowerCase();

  // 1. Wooden block / Drawing board
  if (s.includes('wooden block') || s.includes('drawing board')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <polygon points="10,26 42,16 54,23 22,33" fill="#d97706" stroke="#fde68a" strokeWidth="1.4" />
        <polygon points="10,26 22,33 22,50 10,43" fill="#92400e" stroke="#f59e0b" strokeWidth="1.4" />
        <polygon points="22,33 54,23 54,40 22,50" fill="#b45309" stroke="#f59e0b" strokeWidth="1.4" />
        <line x1="18" y1="26" x2="45" y2="18" stroke="#78350f" strokeWidth="1.1" opacity="0.7" />
        <line x1="25" y1="39" x2="50" y2="31" stroke="#78350f" strokeWidth="1.1" opacity="0.7" />
        <line x1="25" y1="45" x2="50" y2="37" stroke="#78350f" strokeWidth="1.1" opacity="0.7" />
      </svg>
    );
  }

  // 2. PVC tube / Hollow cylinder / Resonance tube
  if (s.includes('pvc') || s.includes('hollow cylinder') || s.includes('resonance tube')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M18,16 L46,16 L46,48 A14,6 0 0,1 18,48 Z"
          fill="#64748b"
          stroke="#cbd5e1"
          strokeWidth="1.6"
        />
        <ellipse cx="32" cy="16" rx="14" ry="6" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.6" />
        <ellipse cx="32" cy="16" rx="8.5" ry="3.4" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
        <line x1="23" y1="24" x2="23" y2="48" stroke="#cbd5e1" strokeWidth="1.4" opacity="0.55" />
      </svg>
    );
  }

  // 3. Metal sphere / Steel ball / Pendulum bob
  if (s.includes('metal sphere') || s.includes('steel ball') || s.includes('bob')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <radialGradient id="agSphereGrad" cx="35%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="42%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </radialGradient>
        </defs>
        {s.includes('bob') && (
          <>
            <line x1="32" y1="7" x2="32" y2="18" stroke="#fbbf24" strokeWidth="1.8" />
            <circle cx="32" cy="19" r="3" fill="none" stroke="#e2e8f0" strokeWidth="1.6" />
          </>
        )}
        <circle
          cx="32"
          cy={s.includes('bob') ? 37 : 33}
          r="17"
          fill="url(#agSphereGrad)"
          stroke="#cbd5e1"
          strokeWidth="1.6"
        />
        <ellipse cx="26" cy={s.includes('bob') ? 30 : 26} rx="5" ry="3" fill="#ffffff" opacity="0.65" />
      </svg>
    );
  }

  // 4. Micrometer screw gauge
  if (s.includes('micrometer')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M12,30 C12,16 32,16 32,30 L32,35 C32,46 14,46 14,35 Z"
          fill="none"
          stroke="#94a3b8"
          strokeWidth="5"
        />
        <rect x="13" y="27" width="7" height="5" fill="#e2e8f0" />
        <rect x="24" y="27" width="8" height="5" fill="#e2e8f0" />
        <rect x="32" y="25" width="15" height="9" rx="1.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.4" />
        <rect x="46" y="23" width="11" height="13" rx="2" fill="#475569" stroke="#cbd5e1" strokeWidth="1.4" />
        <line x1="34" y1="29.5" x2="46" y2="29.5" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="57" y="26" width="4" height="7" rx="1" fill="#f59e0b" />
      </svg>
    );
  }

  // 5. Spherometer
  if (s.includes('spherometer')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <ellipse cx="32" cy="24" rx="18" ry="6" fill="#fbbf24" stroke="#fde68a" strokeWidth="1.5" />
        <rect x="30" y="10" width="4" height="39" rx="1" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
        <rect x="27" y="8" width="10" height="4" rx="1.5" fill="#f59e0b" />
        <line x1="16" y1="26" x2="14" y2="50" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="48" y1="26" x2="50" y2="50" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="32" y1="29" x2="32" y2="52" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // 6. Travelling microscope
  if (s.includes('microscope')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="12" y="48" width="40" height="7" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="1.4" />
        <rect x="20" y="14" width="6" height="34" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
        <rect x="26" y="20" width="16" height="6" rx="1.5" fill="#64748b" />
        <rect x="36" y="12" width="8" height="24" rx="2" transform="rotate(-12 40 24)" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.6" />
        <circle cx="23" cy="23" r="3.2" fill="#f59e0b" />
      </svg>
    );
  }

  // 7. Vernier callipers
  if (s.includes('vernier')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="8" y="24" width="48" height="10" rx="1.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.5" />
        <polygon points="10,34 16,34 13,52 10,52" fill="#94a3b8" stroke="#475569" strokeWidth="1.3" />
        <polygon points="10,24 14,24 12,13 10,13" fill="#94a3b8" stroke="#475569" strokeWidth="1.2" />
        <rect x="22" y="20" width="16" height="18" rx="2" fill="#38bdf8" fillOpacity="0.35" stroke="#0284c7" strokeWidth="1.6" />
        <polygon points="22,34 27,34 25,52 22,52" fill="#64748b" stroke="#334155" strokeWidth="1.3" />
        {[14, 20, 26, 32, 38, 44, 50].map((x) => (
          <line key={x} x1={x} y1="24" x2={x} y2="28.5" stroke="#0f172a" strokeWidth="1.2" />
        ))}
      </svg>
    );
  }

  // 8. Metre rule / Optical bench / Brass pieces / Paper sheets / Microscope slide
  if (s.includes('rule') || s.includes('optical bench') || s.includes('brass')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="7" y="25" width="50" height="14" rx="2" fill="#fbbf24" stroke="#b45309" strokeWidth="1.6" />
        {[12, 17, 22, 27, 32, 37, 42, 47, 52].map((x, idx) => (
          <line
            key={x}
            x1={x}
            y1="25"
            x2={x}
            y2={idx % 2 === 0 ? 33 : 30}
            stroke="#451a03"
            strokeWidth="1.3"
          />
        ))}
      </svg>
    );
  }

  if (s.includes('paper') || s.includes('slide') || s.includes('white tile') || s.includes('spotting tile')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="13" y="20" width="38" height="28" rx="2" fill="#94a3b8" stroke="#64748b" strokeWidth="1.2" />
        <rect x="11" y="17" width="38" height="28" rx="2" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
        <rect x="9" y="14" width="38" height="28" rx="2" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1.6" />
        {s.includes('spotting') && (
          <>
            <circle cx="20" cy="23" r="3" fill="#bae6fd" stroke="#0284c7" strokeWidth="1" />
            <circle cx="29" cy="23" r="3" fill="#fde68a" stroke="#d97706" strokeWidth="1" />
            <circle cx="38" cy="23" r="3" fill="#fecdd3" stroke="#e11d48" strokeWidth="1" />
            <circle cx="20" cy="33" r="3" fill="#bbf7d0" stroke="#16a34a" strokeWidth="1" />
            <circle cx="29" cy="33" r="3" fill="#bae6fd" stroke="#0284c7" strokeWidth="1" />
          </>
        )}
      </svg>
    );
  }

  // 9. Protractor
  if (s.includes('protractor')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M10,44 A22,22 0 0,1 54,44 Z"
          fill="#38bdf8"
          fillOpacity="0.28"
          stroke="#7dd3fc"
          strokeWidth="2"
        />
        <path d="M21,44 A11,11 0 0,1 43,44 Z" fill="#0f172a" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="1.2" />
        <line x1="32" y1="22" x2="32" y2="27" stroke="#f8fafc" strokeWidth="1.5" />
        <line x1="16" y1="30" x2="20" y2="33" stroke="#f8fafc" strokeWidth="1.5" />
        <line x1="48" y1="30" x2="44" y2="33" stroke="#f8fafc" strokeWidth="1.5" />
      </svg>
    );
  }

  // 10. Bourdon Pressure Gauge
  if (s.includes('bourdon') || s.includes('pressure gauge')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="28" y="46" width="8" height="10" rx="1" fill="#d97706" />
        <circle cx="32" cy="28" r="19" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
        <circle cx="32" cy="28" r="14" fill="#f8fafc" />
        <line x1="32" y1="28" x2="41" y2="20" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="32" cy="28" r="2.5" fill="#334155" />
      </svg>
    );
  }

  // 11. U-Tube / Hare's Apparatus / Manometer / Capillary
  if (s.includes('u-tube') || s.includes("hare's") || s.includes('manometer') || s.includes('capillary') || s.includes('quill')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M19,12 L19,40 A13,13 0 0,0 45,40 L45,12"
          fill="none"
          stroke="#bae6fd"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M19,24 L19,40 A13,13 0 0,0 45,40 L45,18"
          fill="none"
          stroke="#0284c7"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <line x1="32" y1="10" x2="32" y2="52" stroke="#94a3b8" strokeWidth="2" strokeDasharray="2 2" />
      </svg>
    );
  }

  // 12. Tuning fork / Rubber hammer
  if (s.includes('tuning fork')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M23,12 L23,30 A9,9 0 0,0 41,30 L41,12"
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <line x1="32" y1="39" x2="32" y2="54" stroke="#cbd5e1" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M16,16 Q13,22 16,28" fill="none" stroke="#38bdf8" strokeWidth="1.6" />
        <path d="M48,16 Q51,22 48,28" fill="none" stroke="#38bdf8" strokeWidth="1.6" />
      </svg>
    );
  }

  if (s.includes('hammer') || s.includes('rubber pad')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <line x1="16" y1="50" x2="38" y2="26" stroke="#d97706" strokeWidth="4.5" strokeLinecap="round" />
        <rect x="30" y="13" width="22" height="13" rx="3" transform="rotate(42 41 19)" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.6" />
      </svg>
    );
  }

  // 13. Copper wire / Spring / Magnesium ribbon / Thread
  if (s.includes('wire') || s.includes('spring') || s.includes('ribbon') || s.includes('thread') || s.includes('coil')) {
    const strokeCol = s.includes('copper') || s.includes('coil') ? '#f97316' : '#cbd5e1';
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M14,22 C24,14 40,14 48,22 C54,28 14,34 18,40 C22,46 44,46 50,38"
          fill="none"
          stroke={strokeCol}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx="32" cy="32" r="16" fill="none" stroke={strokeCol} strokeWidth="2" opacity="0.55" />
      </svg>
    );
  }

  // 14. Calorimeter cup + stirrer
  if (s.includes('calorimeter') || s.includes('polystyrene')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="14" y="18" width="36" height="36" rx="4" fill="#92400e" stroke="#f59e0b" strokeWidth="2" />
        <rect x="19" y="21" width="26" height="28" rx="3" fill="#b45309" stroke="#fbbf24" strokeWidth="1.5" />
        <rect x="21" y="29" width="22" height="18" rx="2" fill="#0284c7" fillOpacity="0.6" />
        <line x1="25" y1="10" x2="25" y2="42" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="25" cy="42" rx="6" ry="2" fill="none" stroke="#e2e8f0" strokeWidth="1.8" />
        <rect x="12" y="16" width="40" height="4" rx="2" fill="#d97706" />
      </svg>
    );
  }

  // 15. Wooden insulating jacket & lid
  if (s.includes('jacket') || s.includes('lid') || s.includes('lagging')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="12" y="20" width="40" height="34" rx="5" fill="#78350f" stroke="#d97706" strokeWidth="2" />
        <rect x="18" y="24" width="28" height="24" rx="3" fill="#451a03" />
        <rect x="10" y="15" width="44" height="6" rx="2.5" fill="#92400e" stroke="#f59e0b" strokeWidth="1.5" />
        <circle cx="32" cy="18" r="2.2" fill="#e2e8f0" />
      </svg>
    );
  }

  // 16. Thermometer
  if (s.includes('thermometer')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="27" y="8" width="10" height="40" rx="5" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.8" />
        <rect x="30" y="20" width="4" height="26" fill="#ef4444" />
        <circle cx="32" cy="49" r="6.5" fill="#ef4444" stroke="#991b1b" strokeWidth="1.5" />
        {[14, 19, 24, 29, 34, 39].map((y) => (
          <line key={y} x1="27" y1={y} x2="31" y2={y} stroke="#334155" strokeWidth="1.2" />
        ))}
      </svg>
    );
  }

  // 17. Crushed ice / filter paper
  if (s.includes('ice') || s.includes('filter paper')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <ellipse cx="32" cy="48" rx="22" ry="6" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
        <polygon points="20,44 26,30 35,33 32,45" fill="#bae6fd" stroke="#38bdf8" strokeWidth="1.5" />
        <polygon points="31,45 36,28 45,35 42,46" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.5" />
        <polygon points="24,35 30,22 39,27 34,37" fill="#7dd3fc" stroke="#0284c7" strokeWidth="1.5" />
      </svg>
    );
  }

  // 18. Balance / masses / slotted weights
  if (iconKind === 'balance' || s.includes('balance') || s.includes('weight') || s.includes('mass') || s.includes('load')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="10" y="42" width="44" height="12" rx="3" fill="#334155" stroke="#64748b" strokeWidth="1.8" />
        <rect x="20" y="45" width="24" height="6" rx="1.5" fill="#0f172a" />
        <text x="32" y="50" textAnchor="middle" fill="#34d399" fontSize="6" fontFamily="monospace" fontWeight="bold">
          0.0g
        </text>
        <rect x="28" y="34" width="8" height="8" fill="#64748b" />
        <rect x="14" y="29" width="36" height="5" rx="2" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.5" />
        <rect x="26" y="18" width="12" height="11" rx="2" fill="#f59e0b" stroke="#fbbf24" strokeWidth="1.4" />
      </svg>
    );
  }

  // 19. Burette / Pipette / Dropper
  if (s.includes('burette') || s.includes('pipette') || s.includes('dropper')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="28" y="6" width="8" height="40" rx="2" fill="#bae6fd" fillOpacity="0.25" stroke="#38bdf8" strokeWidth="1.8" />
        <rect x="29.5" y="18" width="5" height="26" fill="#38bdf8" fillOpacity="0.55" />
        <rect x="24" y="44" width="16" height="4" rx="1.5" fill="#f43f5e" />
        <polygon points="30,48 34,48 32,57" fill="#38bdf8" />
        {[12, 18, 24, 30, 36].map((y) => (
          <line key={y} x1="28" y1={y} x2="32" y2={y} stroke="#e2e8f0" strokeWidth="1.2" />
        ))}
      </svg>
    );
  }

  // 20. Test tubes rack
  if (s.includes('test tube') || s.includes('boiling')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="12" y="44" width="40" height="5" rx="1.5" fill="#92400e" />
        <rect x="16" y="24" width="32" height="3" fill="#b45309" />
        {[20, 32, 44].map((cx, i) => (
          <g key={cx}>
            <rect x={cx - 4} y="14" width="8" height="30" rx="4" fill="#bae6fd" fillOpacity="0.28" stroke="#7dd3fc" strokeWidth="1.5" />
            <rect
              x={cx - 3}
              y={26 + i * 2}
              width="6"
              height={17 - i * 2}
              rx="3"
              fill={i === 0 ? '#38bdf8' : i === 1 ? '#fbbf24' : '#fb7185'}
              fillOpacity="0.7"
            />
          </g>
        ))}
      </svg>
    );
  }

  // 21. Burner / Kettle / Heater
  if (iconKind === 'burner' || s.includes('burner') || s.includes('heater') || s.includes('steam') || s.includes('lamp')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="18" y="48" width="28" height="7" rx="3" fill="#475569" stroke="#94a3b8" strokeWidth="1.5" />
        <rect x="28" y="28" width="8" height="20" rx="1.5" fill="#94a3b8" stroke="#cbd5e1" strokeWidth="1.2" />
        <path d="M32,8 C25,18 26,26 32,28 C38,26 39,18 32,8 Z" fill="#38bdf8" />
        <path d="M32,14 C29,20 29,25 32,27 C35,25 35,20 32,14 Z" fill="#fbbf24" />
      </svg>
    );
  }

  // 22. Optics / Prism / Lens / Mirror / Pins
  if (iconKind === 'optics' || s.includes('prism') || s.includes('lens') || s.includes('mirror') || s.includes('pin')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <polygon points="32,12 52,48 12,48" fill="#38bdf8" fillOpacity="0.28" stroke="#7dd3fc" strokeWidth="2.2" />
        <line x1="6" y1="34" x2="24" y2="30" stroke="#fbbf24" strokeWidth="2" />
        <line x1="24" y1="30" x2="40" y2="31" stroke="#f59e0b" strokeWidth="2" />
        <line x1="40" y1="31" x2="58" y2="40" stroke="#f43f5e" strokeWidth="2" />
      </svg>
    );
  }

  // 23. Electrical: Cell / Battery / Switch / Breadboard / Meter
  if (s.includes('cell') || s.includes('battery') || s.includes('supply') || s.includes('accumulator')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="16" y="18" width="32" height="34" rx="4" fill="#1e293b" stroke="#64748b" strokeWidth="1.8" />
        <rect x="22" y="13" width="6" height="5" rx="1" fill="#ef4444" />
        <rect x="36" y="13" width="6" height="5" rx="1" fill="#94a3b8" />
        <rect x="18" y="28" width="28" height="14" fill="#f59e0b" fillOpacity="0.85" />
        <text x="32" y="38" textAnchor="middle" fill="#0f172a" fontSize="9" fontFamily="monospace" fontWeight="bold">
          + V −
        </text>
      </svg>
    );
  }

  if (s.includes('magnet')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="10" y="24" width="22" height="16" rx="2" fill="#ef4444" stroke="#fca5a5" strokeWidth="1.4" />
        <rect x="32" y="24" width="22" height="16" rx="2" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.4" />
        <text x="21" y="35" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">N</text>
        <text x="43" y="35" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">S</text>
      </svg>
    );
  }

  if (iconKind === 'electric') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="12" y="14" width="40" height="36" rx="5" fill="#1e293b" stroke="#f59e0b" strokeWidth="2" />
        <circle cx="32" cy="30" r="12" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.6" />
        <line x1="32" y1="30" x2="39" y2="22" stroke="#f43f5e" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="20" cy="45" r="2.5" fill="#ef4444" />
        <circle cx="44" cy="45" r="2.5" fill="#38bdf8" />
      </svg>
    );
  }

  // 24. Timer / Stopwatch
  if (iconKind === 'timer') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="28" y="8" width="8" height="6" rx="1.5" fill="#94a3b8" />
        <circle cx="32" cy="34" r="19" fill="#0f172a" stroke="#2dd4bf" strokeWidth="2.4" />
        <line x1="32" y1="34" x2="32" y2="21" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="34" x2="41" y2="34" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="32" cy="34" r="2.5" fill="#f8fafc" />
      </svg>
    );
  }

  // 25. Stand / Tripod / Clamp / Pendulum / Sonometer
  if (iconKind === 'stand') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="14" y="49" width="36" height="6" rx="2" fill="#475569" stroke="#94a3b8" strokeWidth="1.4" />
        <rect x="19" y="12" width="4.5" height="38" fill="#cbd5e1" />
        <rect x="18" y="18" width="24" height="4" rx="1.5" fill="#64748b" />
        <line x1="39" y1="22" x2="39" y2="41" stroke="#fbbf24" strokeWidth="1.5" />
        <circle cx="39" cy="42" r="4.5" fill="#f59e0b" />
      </svg>
    );
  }

  // 26. Chemical / Solution Bottle / Specimen Bottle
  if (iconKind === 'chemical' || s.includes('bottle')) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect x="25" y="10" width="14" height="8" rx="2" fill="#0284c7" />
        <path
          d="M24,18 L40,18 L46,28 L46,52 C46,54 44,56 42,56 L22,56 C20,56 18,54 18,52 L18,28 Z"
          fill="#0f172a"
          fillOpacity="0.65"
          stroke="#38bdf8"
          strokeWidth="2"
        />
        <rect x="20" y="34" width="24" height="18" rx="2" fill="#22d3ee" fillOpacity="0.45" />
        <rect x="22" y="37" width="20" height="8" rx="1" fill="#f8fafc" fillOpacity="0.85" />
      </svg>
    );
  }

  // 27. Generic specimen (metallic block / cylinder / sample piece)
  if (iconKind === 'specimen') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <polygon points="14,24 34,15 50,23 30,32" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.4" />
        <polygon points="14,24 30,32 30,48 14,40" fill="#475569" stroke="#cbd5e1" strokeWidth="1.4" />
        <polygon points="30,32 50,23 50,39 30,48" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.4" />
      </svg>
    );
  }

  // 28. Default Glassware (Conical Flask / Beaker)
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="26" y="10" width="12" height="10" rx="1.5" fill="#bae6fd" fillOpacity="0.22" stroke="#7dd3fc" strokeWidth="1.8" />
      <path d="M26,20 L38,20 L50,48 C51,51 49,54 46,54 L18,54 C15,54 13,51 14,48 Z" fill="#0ea5e9" fillOpacity="0.22" stroke="#7dd3fc" strokeWidth="2" />
      <path d="M18,40 L46,40 L49,48 C50,51 48,53 45,53 L19,53 C16,53 14,51 15,48 Z" fill="#38bdf8" fillOpacity="0.48" />
    </svg>
  );
};
