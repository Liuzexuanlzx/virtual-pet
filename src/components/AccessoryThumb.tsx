import { ACCESSORY_DEFAULT_COLOR, type Accessory } from '../types/pet'

/** Clean soft-clay SVG preview thumbnails for every wearable accessory (zero external asset bloat). */
export default function AccessoryThumb({ type }: { type: Exclude<Accessory, 'None'> }) {
  const c = ACCESSORY_DEFAULT_COLOR[type]
  switch (type) {
    case 'Knit hat':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <circle cx="40" cy="14" r="7" fill="#fff7ec" />
          <path d="M18 46 A22 24 0 0 1 62 46 Z" fill={c} />
          <rect x="14" y="42" width="52" height="14" rx="7" fill="#414148" />
          <line x1="28" y1="26" x2="28" y2="42" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="40" y1="22" x2="40" y2="42" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="52" y1="26" x2="52" y2="42" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )
    case 'Beret':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <path d="M40 16 Q42 10 46 11" stroke="#8f4a36" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <ellipse cx="41" cy="36" rx="28" ry="15" transform="rotate(-7 41 36)" fill={c} />
          <ellipse cx="40" cy="48" rx="21" ry="6" fill="#9e523c" />
        </svg>
      )
    case 'Straw hat':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <ellipse cx="40" cy="48" rx="33" ry="10" fill={c} />
          <path d="M22 46 L26 24 Q40 16 54 24 L58 46 Z" fill="#efd49a" />
          <path d="M23 42 Q40 47 57 42" stroke="#e07a68" strokeWidth="5.5" strokeLinecap="round" fill="none" />
          <circle cx="56" cy="42" r="4.5" fill="#e07a68" />
        </svg>
      )
    case 'Crown':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <path d="M16 52 L14 26 L28 38 L40 20 L52 38 L66 26 L64 52 Z" fill={c} />
          <rect x="16" y="47" width="48" height="8" rx="4" fill="#d49e2a" />
          <circle cx="14" cy="24" r="3.8" fill="#fff7e6" />
          <circle cx="40" cy="18" r="4.2" fill="#fff7e6" />
          <circle cx="66" cy="24" r="3.8" fill="#fff7e6" />
          <circle cx="40" cy="42" r="4" fill="#ff8da1" />
        </svg>
      )
    case 'Sprout':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <path d="M40 58 Q40 40 40 28" stroke="#5c9444" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <ellipse cx="26" cy="28" rx="14" ry="8" transform="rotate(-24 26 28)" fill={c} />
          <ellipse cx="54" cy="28" rx="14" ry="8" transform="rotate(24 54 28)" fill="#85c468" />
        </svg>
      )
    case 'Flower crown':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <ellipse cx="40" cy="40" rx="26" ry="12" fill="none" stroke="#6b9c54" strokeWidth="5" />
          {[
            { x: 18, y: 38, col: '#f3a4b8' },
            { x: 32, y: 29, col: '#fff5e0' },
            { x: 48, y: 29, col: '#ffd29d' },
            { x: 62, y: 38, col: '#b8d9f0' },
            { x: 40, y: 50, col: '#f7b7c6' },
          ].map((f, i) => (
            <g key={i}>
              <circle cx={f.x} cy={f.y} r="7.5" fill={f.col} />
              <circle cx={f.x} cy={f.y} r="2.8" fill="#ffd966" />
            </g>
          ))}
        </svg>
      )
    case 'Round glasses':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <circle cx="24" cy="38" r="13" fill="#dcefff" fillOpacity="0.6" stroke={c} strokeWidth="3.5" />
          <circle cx="56" cy="38" r="13" fill="#dcefff" fillOpacity="0.6" stroke={c} strokeWidth="3.5" />
          <path d="M37 38 Q40 34 43 38" stroke={c} strokeWidth="3.2" fill="none" />
        </svg>
      )
    case 'Square glasses':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <rect x="10" y="27" width="25" height="20" rx="5" fill="#e4f3ff" fillOpacity="0.65" stroke={c} strokeWidth="4" />
          <rect x="45" y="27" width="25" height="20" rx="5" fill="#e4f3ff" fillOpacity="0.65" stroke={c} strokeWidth="4" />
          <line x1="35" y1="35" x2="45" y2="35" stroke={c} strokeWidth="4" />
        </svg>
      )
    case 'Heart glasses':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <path d="M24 50 C14 42 10 34 15 28 C19 24 23 26 24 30 C25 26 29 24 33 28 C38 34 34 42 24 50 Z" fill="#ffb8cb" fillOpacity="0.7" stroke={c} strokeWidth="3.5" />
          <path d="M56 50 C46 42 42 34 47 28 C51 24 55 26 56 30 C57 26 61 24 65 28 C70 34 66 42 56 50 Z" fill="#ffb8cb" fillOpacity="0.7" stroke={c} strokeWidth="3.5" />
          <path d="M35 34 Q40 30 45 34" stroke={c} strokeWidth="3" fill="none" />
        </svg>
      )
    case 'Star shades':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <polygon points="24,22 28,32 38,32 30,39 33,49 24,43 15,49 18,39 10,32 20,32" fill="#463f57" stroke={c} strokeWidth="2.8" strokeLinejoin="round" />
          <polygon points="56,22 60,32 70,32 62,39 65,49 56,43 47,49 50,39 42,32 52,32" fill="#463f57" stroke={c} strokeWidth="2.8" strokeLinejoin="round" />
          <line x1="36" y1="35" x2="44" y2="35" stroke={c} strokeWidth="3.2" />
        </svg>
      )
    case 'Cat-eye glasses':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <path d="M9 28 Q24 26 35 35 Q33 48 21 47 Q11 45 9 28 Z" fill="#e6d6ff" fillOpacity="0.65" stroke={c} strokeWidth="3.6" />
          <path d="M71 28 Q56 26 45 35 Q47 48 59 47 Q69 45 71 28 Z" fill="#e6d6ff" fillOpacity="0.65" stroke={c} strokeWidth="3.6" />
          <path d="M35 36 Q40 33 45 36" stroke={c} strokeWidth="3" fill="none" />
        </svg>
      )
    case 'Bow':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <ellipse cx="24" cy="34" rx="14" ry="10" transform="rotate(-14 24 34)" fill={c} />
          <ellipse cx="56" cy="34" rx="14" ry="10" transform="rotate(14 56 34)" fill={c} />
          <path d="M35 40 L27 56 L36 53 Z" fill="#b35a38" />
          <path d="M45 40 L53 56 L44 53 Z" fill="#b35a38" />
          <circle cx="40" cy="36" r="6.5" fill="#e68a65" />
          <circle cx="40" cy="36" r="2.8" fill="#f7dc8e" />
        </svg>
      )
    case 'Star clip':
      return (
        <svg viewBox="0 0 80 72" className="h-full w-full p-1.5">
          <polygon points="40,14 47,29 63,31 51,42 54,58 40,50 26,58 29,42 17,31 33,29" fill={c} stroke="#f5cf6e" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="40" cy="37" r="4.5" fill="#fff6d8" />
        </svg>
      )
  }
}
