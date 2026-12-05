import type { DecorType } from '../types/pet'

export function decorDimensionsFor(type: DecorType): { label: string; width: number; height: number; wall?: boolean } {
  switch (type) {
    case 'window': return { label: 'Arched window', width: 176, height: 186, wall: true }
    case 'shelf': return { label: 'Bookshelf', width: 124, height: 152, wall: true }
    case 'poster': return { label: 'Botanical print', width: 80, height: 96, wall: true }
    case 'clock': return { label: 'Wall clock', width: 78, height: 102, wall: true }
    case 'mirror': return { label: 'Arched mirror', width: 92, height: 126, wall: true }
    case 'garland': return { label: 'Fairy lights', width: 210, height: 68, wall: true }
    case 'hangingPlant': return { label: 'Hanging ivy', width: 90, height: 128, wall: true }
    case 'rug': return { label: 'Braided rug', width: 228, height: 96 }
    case 'plant': return { label: 'Potted plant', width: 92, height: 124 }
    case 'lamp': return { label: 'Sideboard lamp', width: 132, height: 132 }
    case 'bed': return { label: 'Pet nest', width: 122, height: 78 }
    case 'cushion': return { label: 'Cozy armchair', width: 132, height: 132 }
    case 'sofa': return { label: 'Plush loveseat', width: 184, height: 126 }
    case 'table': return { label: 'Tea table', width: 122, height: 92 }
    case 'desk': return { label: 'Writing desk', width: 152, height: 128 }
    case 'fireplace': return { label: 'Stone hearth', width: 156, height: 162 }
    case 'vase': return { label: 'Flower stand', width: 88, height: 128 }
    case 'catTree': return { label: 'Cat tree', width: 126, height: 176 }
    case 'recordPlayer': return { label: 'Vinyl player', width: 112, height: 112 }
    case 'aquarium': return { label: 'Fishbowl', width: 92, height: 116 }
    case 'plushie': return { label: 'Bear plushie', width: 74, height: 84 }
    case 'ball': return { label: 'Yarn ball', width: 54, height: 50 }
    case 'bowl': return { label: 'Ceramic bowl', width: 64, height: 48 }
  }
}

/** Lineless soft-clay 2.5D illustrated furniture designed to blend seamlessly into the clay-painted cottage shell. */
export default function DecorArt25D({
  type,
  lampOn = true,
  sleeping = false,
}: {
  type: DecorType
  lampOn?: boolean
  sleeping?: boolean
}) {
  switch (type) {
    case 'window':
      return (
        <svg viewBox="0 0 180 190" className="h-full w-full drop-shadow-[0_8px_14px_rgba(88,60,34,0.22)]">
          <defs>
            <linearGradient id="win-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={sleeping ? '#394869' : '#c6eaf2'} />
              <stop offset="100%" stopColor={sleeping ? '#28344d' : '#fff2c8'} />
            </linearGradient>
            <linearGradient id="win-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#dfac74" />
              <stop offset="100%" stopColor="#ad7844" />
            </linearGradient>
            <linearGradient id="win-curt" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f5cbb8" />
              <stop offset="55%" stopColor="#e8ae96" />
              <stop offset="100%" stopColor="#d4937a" />
            </linearGradient>
          </defs>
          <rect x="14" y="14" width="152" height="6" rx="3" fill="url(#win-wood)" />
          <circle cx="14" cy="17" r="6" fill="#e2b17a" />
          <circle cx="166" cy="17" r="6" fill="#c28c56" />
          <path d="M36 146 L36 74 A54 54 0 0 1 144 74 L144 146 Z" fill="url(#win-wood)" />
          <path d="M44 142 L44 76 A46 46 0 0 1 136 76 L136 142 Z" fill="url(#win-sky)" />
          <path d="M44 116 Q72 96 100 112 Q122 100 136 114 L136 142 L44 142 Z" fill={sleeping ? '#334d42' : '#96c47e'} />
          <circle cx="104" cy="68" r="14" fill={sleeping ? '#f5e7b2' : '#fff8d4'} opacity="0.92" />
          <line x1="90" y1="30" x2="90" y2="142" stroke="#d4a06a" strokeWidth="4" />
          <line x1="44" y1="88" x2="136" y2="88" stroke="#d4a06a" strokeWidth="4" />
          <line x1="44" y1="116" x2="136" y2="116" stroke="#d4a06a" strokeWidth="3.5" />
          <path d="M22 20 L52 20 Q46 82 36 112 Q46 138 44 166 L20 166 Q24 98 22 20 Z" fill="url(#win-curt)" />
          <path d="M128 20 L158 20 Q156 98 160 166 L136 166 Q134 138 144 112 Q134 82 128 20 Z" fill="url(#win-curt)" />
          <rect x="24" y="106" width="22" height="7" rx="3.5" fill="#e5b86e" />
          <rect x="134" y="106" width="22" height="7" rx="3.5" fill="#e5b86e" />
          <rect x="30" y="142" width="120" height="10" rx="4" fill="url(#win-wood)" />
          <path d="M56 142 L60 124 L74 124 L78 142 Z" fill="#d98765" />
          <circle cx="67" cy="118" r="9" fill="#7aa663" />
          <circle cx="63" cy="113" r="4" fill="#f7a8b8" />
          <circle cx="71" cy="114" r="3.5" fill="#fde3a7" />
          <path d="M108 142 L111 128 L123 128 L126 142 Z" fill="#e0a67c" />
          <circle cx="117" cy="123" r="8" fill="#89b56f" />
        </svg>
      )
    case 'rug':
      return (
        <svg viewBox="0 0 220 96" className="h-full w-full">
          <ellipse cx="110" cy="52" rx="102" ry="38" fill="#5e4124" opacity="0.18" />
          <ellipse cx="110" cy="48" rx="98" ry="36" fill="#f5ebd8" />
          <ellipse cx="110" cy="48" rx="84" ry="30" fill="none" stroke="#e4d2b4" strokeWidth="6" />
          <ellipse cx="110" cy="48" rx="64" ry="22" fill="none" stroke="#d8c19e" strokeWidth="4" strokeDasharray="8 5" />
          <ellipse cx="110" cy="48" rx="44" ry="15" fill="none" stroke="#e0ad99" strokeWidth="3.5" />
          <ellipse cx="110" cy="48" rx="22" ry="8" fill="#efe2ca" />
        </svg>
      )
    case 'plant':
      return (
        <svg viewBox="0 0 100 130" className="h-full w-full drop-shadow-[0_8px_10px_rgba(74,52,32,0.24)]">
          <defs>
            <linearGradient id="pl-pot" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e59570" />
              <stop offset="100%" stopColor="#b56342" />
            </linearGradient>
          </defs>
          <ellipse cx="50" cy="118" rx="26" ry="8" fill="#5a3d24" opacity="0.24" />
          <path d="M30 82 L70 82 L63 116 L37 116 Z" fill="url(#pl-pot)" />
          <rect x="26" y="75" width="48" height="10" rx="5" fill="#ea9b76" />
          <ellipse cx="50" cy="79" rx="19" ry="4" fill="#6b4b35" />
          <path d="M50 78 Q46 52 50 24" stroke="#5b7d48" strokeWidth="3.5" fill="none" />
          <ellipse cx="30" cy="56" rx="17" ry="10" transform="rotate(-28 30 56)" fill="#6f9959" />
          <ellipse cx="70" cy="54" rx="17" ry="10" transform="rotate(26 70 54)" fill="#7da865" />
          <ellipse cx="36" cy="36" rx="15" ry="9" transform="rotate(-42 36 36)" fill="#89b56f" />
          <ellipse cx="64" cy="34" rx="15" ry="9" transform="rotate(40 64 34)" fill="#6f9959" />
          <ellipse cx="50" cy="22" rx="12" ry="16" fill="#82ad68" />
        </svg>
      )
    case 'lamp':
      return (
        <svg viewBox="0 0 132 132" className="h-full w-full drop-shadow-[0_8px_12px_rgba(74,52,32,0.24)]">
          <defs>
            <linearGradient id="lm-cab" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff8ec" />
              <stop offset="100%" stopColor="#e8dac2" />
            </linearGradient>
            <linearGradient id="lm-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#dfa971" />
              <stop offset="100%" stopColor="#b07c4a" />
            </linearGradient>
          </defs>
          <ellipse cx="66" cy="120" rx="48" ry="10" fill="#5a3d24" opacity="0.22" />
          {(lampOn || sleeping) && (
            <circle cx="46" cy="38" r="36" fill="#ffd98a" opacity={sleeping ? 0.5 : 0.3} />
          )}
          <rect x="18" y="68" width="96" height="44" rx="7" fill="url(#lm-cab)" />
          <rect x="14" y="61" width="104" height="11" rx="5" fill="url(#lm-top)" />
          <rect x="26" y="76" width="36" height="28" rx="4" fill="#f1e4cd" />
          <rect x="70" y="76" width="36" height="28" rx="4" fill="#f1e4cd" />
          <circle cx="56" cy="90" r="3" fill="#d9ae62" />
          <circle cx="76" cy="90" r="3" fill="#d9ae62" />
          <rect x="24" y="112" width="8" height="9" rx="3" fill="#a67545" />
          <rect x="100" y="112" width="8" height="9" rx="3" fill="#a67545" />
          <ellipse cx="46" cy="54" rx="12" ry="9" fill="#efb89b" />
          <path d="M28 45 L35 20 L57 20 L64 45 Z" fill={lampOn || sleeping ? '#fff4d2' : '#f2e8d8'} />
          <ellipse cx="88" cy="59" rx="11" ry="3.5" fill="#fffaf0" />
          <path d="M81 51 L95 51 L93 59 L83 59 Z" fill="#fffaf0" />
        </svg>
      )
    case 'bed':
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full drop-shadow-[0_7px_10px_rgba(74,52,32,0.22)]">
          <defs>
            <radialGradient id="bd-out" cx="38%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#eda182" />
              <stop offset="100%" stopColor="#c47152" />
            </radialGradient>
          </defs>
          <ellipse cx="65" cy="68" rx="54" ry="13" fill="#5a3d24" opacity="0.22" />
          <ellipse cx="65" cy="48" rx="54" ry="26" fill="url(#bd-out)" />
          <ellipse cx="65" cy="43" rx="42" ry="18" fill="#f7e2d4" />
          <ellipse cx="46" cy="36" rx="16" ry="9" fill="#f3c1a2" />
          <circle cx="46" cy="36" r="2.5" fill="#dfba72" />
        </svg>
      )
    case 'shelf':
      return (
        <svg viewBox="0 0 130 154" className="h-full w-full drop-shadow-[0_8px_12px_rgba(74,52,32,0.22)]">
          <defs>
            <linearGradient id="sh-w" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d9a56e" />
              <stop offset="100%" stopColor="#a3703f" />
            </linearGradient>
          </defs>
          <rect x="18" y="16" width="94" height="128" rx="8" fill="url(#sh-w)" />
          <rect x="26" y="26" width="78" height="32" rx="3" fill="#9c6b3d" />
          <rect x="26" y="66" width="78" height="32" rx="3" fill="#9c6b3d" />
          <rect x="26" y="106" width="78" height="30" rx="3" fill="#9c6b3d" />
          <rect x="30" y="32" width="11" height="26" rx="2" fill="#e59e8d" />
          <rect x="43" y="36" width="10" height="22" rx="2" fill="#95b584" />
          <rect x="55" y="30" width="12" height="28" rx="2" fill="#e6c37a" />
          <rect x="70" y="35" width="10" height="23" rx="2" fill="#89adc0" />
          <rect x="34" y="72" width="12" height="26" rx="2" fill="#f2d6a7" />
          <rect x="48" y="76" width="11" height="22" rx="2" fill="#df9b9b" />
          <rect x="64" y="74" width="10" height="24" rx="2" fill="#86a874" />
          <rect x="78" y="70" width="13" height="28" rx="2" fill="#c99573" />
          <circle cx="28" cy="14" r="11" fill="#7aa663" />
          <circle cx="38" cy="12" r="9" fill="#8db874" />
          <circle cx="22" cy="28" r="6" fill="#7aa663" />
          <circle cx="19" cy="40" r="5.5" fill="#8db874" />
          <circle cx="23" cy="52" r="5" fill="#6f9959" />
        </svg>
      )
    case 'poster':
      return (
        <svg viewBox="0 0 86 100" className="h-full w-full drop-shadow-[0_6px_10px_rgba(74,52,32,0.22)]">
          <rect x="8" y="8" width="70" height="84" rx="6" fill="#c8925d" />
          <rect x="15" y="15" width="56" height="70" rx="3" fill="#fbf6eb" />
          <path d="M43 72 Q40 48 44 28" stroke="#6f935a" strokeWidth="2.5" fill="none" />
          <ellipse cx="34" cy="44" rx="9" ry="5" transform="rotate(-30 34 44)" fill="#89b072" />
          <ellipse cx="52" cy="50" rx="9" ry="5" transform="rotate(28 52 50)" fill="#779e61" />
          <circle cx="44" cy="27" r="5" fill="#e8a496" />
        </svg>
      )
    case 'cushion':
      return (
        <svg viewBox="0 0 136 136" className="h-full w-full drop-shadow-[0_8px_12px_rgba(74,52,32,0.24)]">
          <defs>
            <linearGradient id="ch-sage" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a8c295" />
              <stop offset="100%" stopColor="#779166" />
            </linearGradient>
          </defs>
          <ellipse cx="68" cy="122" rx="46" ry="11" fill="#5a3d24" opacity="0.24" />
          <rect x="30" y="24" width="76" height="58" rx="22" fill="url(#ch-sage)" />
          <circle cx="52" cy="46" r="3" fill="#688258" />
          <circle cx="84" cy="46" r="3" fill="#688258" />
          <circle cx="68" cy="58" r="3" fill="#688258" />
          <rect x="24" y="68" width="88" height="36" rx="14" fill="#a8c295" />
          <rect x="18" y="58" width="22" height="44" rx="10" fill="#89a378" />
          <rect x="96" y="58" width="22" height="44" rx="10" fill="#89a378" />
          <path d="M22 64 Q36 58 46 72 L42 106 Q30 110 22 104 Z" fill="#f0b696" />
          <rect x="32" y="104" width="8" height="16" rx="3" fill="#9c6c41" />
          <rect x="96" y="104" width="8" height="16" rx="3" fill="#9c6c41" />
        </svg>
      )
    case 'ball':
      return (
        <svg viewBox="0 0 56 52" className="h-full w-full drop-shadow-[0_5px_7px_rgba(74,52,32,0.22)]">
          <ellipse cx="28" cy="45" rx="18" ry="5" fill="#5a3d24" opacity="0.2" />
          <circle cx="28" cy="25" r="19" fill="#e58c73" />
          <path d="M12 18 Q28 24 44 16" stroke="#f8e8ce" strokeWidth="2.5" fill="none" />
          <path d="M11 28 Q28 36 45 26" stroke="#f8e8ce" strokeWidth="2.5" fill="none" />
          <path d="M22 8 Q28 25 20 42" stroke="#f8e8ce" strokeWidth="2.2" fill="none" />
        </svg>
      )
    case 'bowl':
      return (
        <svg viewBox="0 0 68 50" className="h-full w-full drop-shadow-[0_5px_7px_rgba(74,52,32,0.22)]">
          <ellipse cx="34" cy="42" rx="24" ry="6" fill="#5a3d24" opacity="0.2" />
          <path d="M12 22 L56 22 L50 40 L18 40 Z" fill="#9ab3c2" />
          <ellipse cx="34" cy="22" rx="22" ry="7" fill="#c7dbe6" />
          <ellipse cx="34" cy="23" rx="16" ry="4.5" fill="#d99b66" />
        </svg>
      )
    case 'sofa':
      return (
        <svg viewBox="0 0 190 130" className="h-full w-full drop-shadow-[0_8px_12px_rgba(74,52,32,0.24)]">
          <defs>
            <linearGradient id="sf-body" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8decb" />
              <stop offset="100%" stopColor="#e2b498" />
            </linearGradient>
            <linearGradient id="sf-seat" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fdeae0" />
              <stop offset="100%" stopColor="#ecc3ab" />
            </linearGradient>
          </defs>
          <ellipse cx="95" cy="118" rx="76" ry="11" fill="#5a3d24" opacity="0.24" />
          <rect x="28" y="102" width="10" height="16" rx="4" fill="#9c6c41" />
          <rect x="152" y="102" width="10" height="16" rx="4" fill="#9c6c41" />
          <rect x="24" y="24" width="142" height="58" rx="24" fill="url(#sf-body)" />
          <rect x="34" y="54" width="58" height="34" rx="14" fill="url(#sf-seat)" />
          <rect x="98" y="54" width="58" height="34" rx="14" fill="url(#sf-seat)" />
          <rect x="14" y="52" width="24" height="50" rx="12" fill="#e6ba9e" />
          <rect x="152" y="52" width="24" height="50" rx="12" fill="#e6ba9e" />
          <rect x="22" y="84" width="146" height="22" rx="10" fill="#d9a689" />
          <rect x="40" y="38" width="28" height="24" rx="9" transform="rotate(-10 54 50)" fill="#9cb88d" />
          <rect x="122" y="38" width="28" height="24" rx="9" transform="rotate(10 136 50)" fill="#e8c37c" />
        </svg>
      )
    case 'table':
      return (
        <svg viewBox="0 0 130 96" className="h-full w-full drop-shadow-[0_8px_10px_rgba(74,52,32,0.22)]">
          <defs>
            <linearGradient id="tb-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e5b67e" />
              <stop offset="100%" stopColor="#b8814a" />
            </linearGradient>
          </defs>
          <ellipse cx="65" cy="86" rx="46" ry="9" fill="#5a3d24" opacity="0.22" />
          <rect x="32" y="54" width="8" height="30" rx="3.5" fill="#9f6c3e" />
          <rect x="90" y="54" width="8" height="30" rx="3.5" fill="#9f6c3e" />
          <rect x="61" y="58" width="8" height="28" rx="3.5" fill="#8e5e33" />
          <ellipse cx="65" cy="52" rx="52" ry="18" fill="#b47e48" />
          <ellipse cx="65" cy="48" rx="52" ry="17" fill="url(#tb-top)" />
          <ellipse cx="65" cy="48" rx="34" ry="10" fill="#f6ecda" opacity="0.7" />
          {/* Ceramic teapot */}
          <ellipse cx="52" cy="42" rx="12" ry="10" fill="#f4b39a" />
          <ellipse cx="52" cy="32" rx="7" ry="3.5" fill="#e89a7e" />
          <circle cx="52" cy="29" r="3" fill="#fff3e0" />
          <path d="M63 40 Q70 36 69 44 Q67 47 62 46" stroke="#f4b39a" strokeWidth="3.5" fill="none" />
          <path d="M40 42 Q35 37 36 33" stroke="#e89a7e" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          {/* Teacup + saucer */}
          <ellipse cx="83" cy="49" rx="11" ry="4" fill="#fffaf0" />
          <path d="M76 41 L90 41 L88 49 L78 49 Z" fill="#fff7ea" />
          <ellipse cx="83" cy="41" rx="7" ry="2.2" fill="#d9a56e" />
        </svg>
      )
    case 'desk':
      return (
        <svg viewBox="0 0 156 132" className="h-full w-full drop-shadow-[0_8px_12px_rgba(74,52,32,0.24)]">
          <defs>
            <linearGradient id="dk-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#dfac74" />
              <stop offset="100%" stopColor="#aa7542" />
            </linearGradient>
          </defs>
          <ellipse cx="78" cy="122" rx="64" ry="9" fill="#5a3d24" opacity="0.22" />
          <rect x="20" y="64" width="9" height="56" rx="4" fill="#9c6a3b" />
          <rect x="127" y="64" width="9" height="56" rx="4" fill="#9c6a3b" />
          <rect x="22" y="64" width="112" height="22" rx="5" fill="#c9935c" />
          <rect x="30" y="69" width="42" height="12" rx="3" fill="#f3e5cc" />
          <rect x="84" y="69" width="42" height="12" rx="3" fill="#f3e5cc" />
          <circle cx="51" cy="75" r="2.5" fill="#d4a353" />
          <circle cx="105" cy="75" r="2.5" fill="#d4a353" />
          <rect x="14" y="54" width="128" height="12" rx="5" fill="url(#dk-wood)" />
          {/* Open diary */}
          <path d="M46 54 Q60 48 74 54 L72 42 Q60 38 48 42 Z" fill="#fff9ee" />
          <path d="M74 54 Q88 48 102 54 L100 42 Q88 38 76 42 Z" fill="#f6ecd9" />
          <line x1="74" y1="42" x2="74" y2="54" stroke="#d5c2a3" strokeWidth="1.5" />
          {/* Ink pot & feather */}
          <rect x="28" y="43" width="11" height="11" rx="3" fill="#6b8096" />
          <path d="M35 43 Q41 28 49 22 Q45 33 37 43 Z" fill="#f4b5a0" />
          {/* Mini flower bud vase */}
          <ellipse cx="118" cy="48" rx="8" ry="7" fill="#a8c39a" />
          <rect x="115" y="38" width="6" height="6" rx="2" fill="#95b387" />
          <circle cx="116" cy="33" r="4.5" fill="#f7b7c2" />
          <circle cx="122" cy="35" r="4" fill="#fde29e" />
        </svg>
      )
    case 'fireplace':
      return (
        <svg viewBox="0 0 160 166" className="h-full w-full drop-shadow-[0_9px_14px_rgba(74,52,32,0.24)]">
          <defs>
            <linearGradient id="fp-stone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f5ece0" />
              <stop offset="100%" stopColor="#dfcfbc" />
            </linearGradient>
            <linearGradient id="fp-mantel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d8a36c" />
              <stop offset="100%" stopColor="#a3703f" />
            </linearGradient>
          </defs>
          <ellipse cx="80" cy="154" rx="64" ry="10" fill="#5a3d24" opacity="0.22" />
          {(lampOn || sleeping) && (
            <circle cx="80" cy="116" r="46" fill="#ffb866" opacity={sleeping ? 0.55 : 0.32} />
          )}
          <rect x="22" y="48" width="116" height="102" rx="10" fill="url(#fp-stone)" />
          <rect x="14" y="38" width="132" height="14" rx="6" fill="url(#fp-mantel)" />
          <rect x="18" y="144" width="124" height="10" rx="5" fill="#c9b49c" />
          {/* Arch firebox */}
          <path d="M46 144 L46 98 A34 34 0 0 1 114 98 L114 144 Z" fill="#4f3b31" />
          {/* Logs */}
          <rect x="54" y="130" width="52" height="10" rx="5" fill="#8b5a36" />
          <rect x="60" y="124" width="40" height="9" rx="4.5" fill="#a16c42" />
          {/* Warm flame */}
          {(lampOn || sleeping) && (
            <>
              <path d="M80 86 Q96 106 90 128 Q80 134 70 128 Q64 106 80 86 Z" fill="#ff9452" />
              <path d="M80 99 Q89 112 85 126 Q80 130 75 126 Q71 112 80 99 Z" fill="#ffe184" />
            </>
          )}
          {/* Mantel decor: candle + tiny plant */}
          <rect x="34" y="20" width="10" height="18" rx="3" fill="#fff6e2" />
          {(lampOn || sleeping) && <ellipse cx="39" cy="15" rx="3.5" ry="5" fill="#ffd166" />}
          <path d="M114 38 L117 24 L129 24 L132 38 Z" fill="#d98765" />
          <circle cx="123" cy="20" r="8" fill="#82ad68" />
        </svg>
      )
    case 'clock':
      return (
        <svg viewBox="0 0 84 108" className="h-full w-full drop-shadow-[0_6px_10px_rgba(74,52,32,0.22)]">
          <line x1="42" y1="68" x2="42" y2="92" stroke="#c8925d" strokeWidth="3.5" />
          <circle cx="42" cy="95" r="8" fill="#e5b869" />
          <circle cx="42" cy="42" r="34" fill="#c9915b" />
          <circle cx="42" cy="42" r="27" fill="#fff8ea" />
          <circle cx="42" cy="21" r="2.2" fill="#9c6c41" />
          <circle cx="63" cy="42" r="2.2" fill="#9c6c41" />
          <circle cx="42" cy="63" r="2.2" fill="#9c6c41" />
          <circle cx="21" cy="42" r="2.2" fill="#9c6c41" />
          <line x1="42" y1="42" x2="42" y2="27" stroke="#7c5636" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="42" y1="42" x2="54" y2="47" stroke="#c96f55" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="42" cy="42" r="3.5" fill="#d9a353" />
        </svg>
      )
    case 'mirror':
      return (
        <svg viewBox="0 0 96 132" className="h-full w-full drop-shadow-[0_8px_12px_rgba(74,52,32,0.22)]">
          <defs>
            <linearGradient id="mr-glass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={sleeping ? '#4b5a78' : '#e6f4f7'} />
              <stop offset="100%" stopColor={sleeping ? '#333e57' : '#c6dfea'} />
            </linearGradient>
            <linearGradient id="mr-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ecd08c" />
              <stop offset="100%" stopColor="#be944b" />
            </linearGradient>
          </defs>
          <path d="M16 122 L16 52 A32 32 0 0 1 80 52 L80 122 Z" fill="url(#mr-gold)" />
          <path d="M23 115 L23 53 A25 25 0 0 1 73 53 L73 115 Z" fill="url(#mr-glass)" />
          <path d="M30 56 L58 32 L64 38 L36 62 Z" fill="#ffffff" opacity="0.45" />
          <path d="M30 82 L64 54 L67 58 L33 86 Z" fill="#ffffff" opacity="0.3" />
          {/* Cute tiny floral crest */}
          <circle cx="48" cy="18" r="5" fill="#f5a8b8" />
          <circle cx="39" cy="21" r="4" fill="#8bb474" />
          <circle cx="57" cy="21" r="4" fill="#8bb474" />
        </svg>
      )
    case 'garland':
      return (
        <svg viewBox="0 0 220 72" className="h-full w-full drop-shadow-[0_4px_8px_rgba(74,52,32,0.18)]">
          <path d="M10 14 Q60 44 110 24 Q160 44 210 14" stroke="#8e6b47" strokeWidth="2.6" fill="none" />
          {[
            { x: 30, y: 26, c: '#ffe399' },
            { x: 56, y: 34, c: '#ffd0b3' },
            { x: 84, y: 31, c: '#ffe8a8' },
            { x: 110, y: 25, c: '#f9c5d1' },
            { x: 136, y: 31, c: '#ffe8a8' },
            { x: 164, y: 34, c: '#ffd0b3' },
            { x: 190, y: 26, c: '#ffe399' },
          ].map((b, idx) => (
            <g key={idx}>
              {(lampOn || sleeping) && (
                <circle cx={b.x} cy={b.y + 6} r="13" fill="#ffd97d" opacity={sleeping ? 0.55 : 0.34} />
              )}
              <circle cx={b.x} cy={b.y + 5} r="5.5" fill={lampOn || sleeping ? b.c : '#e8decb'} />
            </g>
          ))}
        </svg>
      )
    case 'hangingPlant':
      return (
        <svg viewBox="0 0 96 134" className="h-full w-full drop-shadow-[0_8px_10px_rgba(74,52,32,0.2)]">
          <circle cx="48" cy="10" r="4.5" fill="#b47e48" />
          <line x1="48" y1="12" x2="28" y2="54" stroke="#d8c3a5" strokeWidth="2.4" />
          <line x1="48" y1="12" x2="68" y2="54" stroke="#d8c3a5" strokeWidth="2.4" />
          <line x1="48" y1="12" x2="48" y2="54" stroke="#d8c3a5" strokeWidth="2" />
          <path d="M26 52 L70 52 L62 78 L34 78 Z" fill="#d98966" />
          <rect x="22" y="48" width="52" height="8" rx="4" fill="#ea9b76" />
          {/* Cascading sage vines */}
          <circle cx="38" cy="45" r="11" fill="#7aa663" />
          <circle cx="56" cy="44" r="12" fill="#89b56f" />
          <circle cx="48" cy="40" r="10" fill="#6f9959" />
          <ellipse cx="26" cy="68" rx="8" ry="5" transform="rotate(-35 26 68)" fill="#7da865" />
          <ellipse cx="22" cy="84" rx="7.5" ry="4.5" transform="rotate(-25 22 84)" fill="#89b56f" />
          <ellipse cx="26" cy="99" rx="6.5" ry="4" transform="rotate(-15 26 99)" fill="#6f9959" />
          <ellipse cx="70" cy="68" rx="8" ry="5" transform="rotate(35 70 68)" fill="#89b56f" />
          <ellipse cx="74" cy="86" rx="7" ry="4.5" transform="rotate(20 74 86)" fill="#7aa663" />
          <ellipse cx="50" cy="88" rx="7.5" ry="5" fill="#7da865" />
          <ellipse cx="47" cy="106" rx="6.5" ry="4.5" fill="#89b56f" />
          <ellipse cx="52" cy="120" rx="5.5" ry="3.8" fill="#6f9959" />
        </svg>
      )
    case 'vase':
      return (
        <svg viewBox="0 0 94 134" className="h-full w-full drop-shadow-[0_8px_10px_rgba(74,52,32,0.22)]">
          <ellipse cx="47" cy="124" rx="28" ry="7" fill="#5a3d24" opacity="0.22" />
          {/* Wooden pedestal stand */}
          <rect x="28" y="76" width="7" height="44" rx="3" fill="#a67342" />
          <rect x="59" y="76" width="7" height="44" rx="3" fill="#a67342" />
          <rect x="20" y="70" width="54" height="10" rx="4.5" fill="#d9a46c" />
          <rect x="26" y="102" width="42" height="6" rx="3" fill="#c08a54" />
          {/* Cream ceramic pitcher */}
          <ellipse cx="47" cy="57" rx="15" ry="14" fill="#fff5e6" />
          <rect x="39" y="38" width="16" height="12" rx="4" fill="#f7e8d2" />
          <path d="M60 48 Q69 48 68 58 Q66 64 59 63" stroke="#f2dec2" strokeWidth="3.5" fill="none" />
          {/* Pastel peonies & foliage */}
          <ellipse cx="32" cy="34" rx="10" ry="6" transform="rotate(-30 32 34)" fill="#7ea867" />
          <ellipse cx="62" cy="34" rx="10" ry="6" transform="rotate(30 62 34)" fill="#8bb672" />
          <circle cx="38" cy="26" r="9.5" fill="#f6a8b8" />
          <circle cx="55" cy="25" r="9" fill="#fde09e" />
          <circle cx="47" cy="19" r="8.5" fill="#f7c2b0" />
          <circle cx="47" cy="31" r="6.5" fill="#fff7ea" />
        </svg>
      )
    case 'catTree':
      return (
        <svg viewBox="0 0 132 182" className="h-full w-full drop-shadow-[0_9px_12px_rgba(74,52,32,0.24)]">
          <ellipse cx="66" cy="170" rx="50" ry="10" fill="#5a3d24" opacity="0.22" />
          {/* Base plate */}
          <rect x="18" y="154" width="96" height="14" rx="7" fill="#e5c8a2" />
          {/* Sisal scratching posts */}
          <rect x="34" y="96" width="16" height="60" rx="6" fill="#d9b27c" />
          <rect x="80" y="54" width="16" height="102" rx="6" fill="#d9b27c" />
          {/* Cozy cube house */}
          <rect x="20" y="114" width="46" height="40" rx="9" fill="#f3dfc4" />
          <circle cx="43" cy="136" r="12" fill="#8b6647" />
          {/* Middle perch */}
          <rect x="16" y="88" width="56" height="12" rx="6" fill="#f5e7d2" />
          {/* Top perch + soft cushion */}
          <rect x="54" y="42" width="66" height="14" rx="7" fill="#f5e7d2" />
          <ellipse cx="87" cy="40" rx="28" ry="10" fill="#f0b696" />
          {/* Dangling pom-pom toy */}
          <line x1="62" y1="56" x2="62" y2="78" stroke="#c89e6d" strokeWidth="2.2" />
          <circle cx="62" cy="82" r="7" fill="#f6a8b8" />
        </svg>
      )
    case 'recordPlayer':
      return (
        <svg viewBox="0 0 118 118" className="h-full w-full drop-shadow-[0_8px_12px_rgba(74,52,32,0.24)]">
          <ellipse cx="59" cy="108" rx="44" ry="8" fill="#5a3d24" opacity="0.22" />
          {/* Legs */}
          <rect x="24" y="88" width="8" height="18" rx="3" fill="#9c6c41" />
          <rect x="86" y="88" width="8" height="18" rx="3" fill="#9c6c41" />
          {/* Cabinet */}
          <rect x="16" y="46" width="86" height="46" rx="9" fill="#9db68c" />
          <rect x="22" y="54" width="74" height="30" rx="5" fill="#88a278" />
          {/* Vinyl slots */}
          <rect x="28" y="59" width="6" height="20" rx="2" fill="#f2c4a2" />
          <rect x="37" y="59" width="6" height="20" rx="2" fill="#f7e2a8" />
          <rect x="46" y="59" width="6" height="20" rx="2" fill="#a8c9d9" />
          {/* Turntable top */}
          <rect x="14" y="34" width="90" height="14" rx="5" fill="#d9a46c" />
          {/* Vinyl record */}
          <ellipse cx="54" cy="34" rx="26" ry="8" fill="#46424a" />
          <ellipse cx="54" cy="34" rx="9" ry="3" fill="#f29d85" />
          {/* Brass tonearm */}
          <circle cx="88" cy="32" r="4" fill="#dfba72" />
          <line x1="88" y1="32" x2="72" y2="35" stroke="#dfba72" strokeWidth="2.8" strokeLinecap="round" />
          {/* Floating music note */}
          <circle cx="38" cy="16" r="3.5" fill="#e58c73" />
          <path d="M41.5 16 L41.5 7 L51 5 L51 14" stroke="#e58c73" strokeWidth="2.4" fill="none" />
          <circle cx="47.5" cy="14" r="3.5" fill="#e58c73" />
        </svg>
      )
    case 'aquarium':
      return (
        <svg viewBox="0 0 96 122" className="h-full w-full drop-shadow-[0_8px_10px_rgba(74,52,32,0.22)]">
          <ellipse cx="48" cy="112" rx="30" ry="7" fill="#5a3d24" opacity="0.22" />
          {/* Wooden table stand */}
          <rect x="26" y="76" width="7" height="34" rx="3" fill="#a67342" />
          <rect x="63" y="76" width="7" height="34" rx="3" fill="#a67342" />
          <rect x="20" y="68" width="56" height="10" rx="4.5" fill="#d9a46c" />
          {/* Round glass bowl */}
          <circle cx="48" cy="44" r="26" fill="#d8f0f5" />
          <path d="M24 44 A24 24 0 0 0 72 44 Z" fill="#9fd6e3" />
          {/* Pebbles & water plant */}
          <ellipse cx="48" cy="63" rx="14" ry="4.5" fill="#dfc49e" />
          <path d="M36 62 Q32 50 37 40" stroke="#6aa36a" strokeWidth="3" fill="none" strokeLinecap="round" />
          {/* Tiny orange goldfish */}
          <ellipse cx="52" cy="48" rx="7.5" ry="4.5" fill="#ff9654" />
          <polygon points="44,48 39,44 39,52" fill="#ff9654" />
          <circle cx="56" cy="47" r="1.2" fill="#3a2c24" />
          {/* Glass rim & shine */}
          <ellipse cx="48" cy="21" rx="16" ry="4" fill="#edf9fc" />
          <path d="M31 32 Q34 26 40 25" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.75" />
        </svg>
      )
    case 'plushie':
      return (
        <svg viewBox="0 0 78 88" className="h-full w-full drop-shadow-[0_6px_9px_rgba(74,52,32,0.22)]">
          <ellipse cx="39" cy="79" rx="24" ry="7" fill="#5a3d24" opacity="0.22" />
          {/* Ears */}
          <circle cx="22" cy="20" r="10" fill="#c98e5c" />
          <circle cx="22" cy="20" r="5.5" fill="#f7e2b2" />
          <circle cx="56" cy="20" r="10" fill="#c98e5c" />
          <circle cx="56" cy="20" r="5.5" fill="#f7e2b2" />
          {/* Body */}
          <ellipse cx="39" cy="60" rx="19" ry="18" fill="#c98e5c" />
          <ellipse cx="39" cy="61" rx="11" ry="11" fill="#fff6e6" />
          {/* Paws */}
          <ellipse cx="22" cy="56" rx="6" ry="5" fill="#c98e5c" />
          <ellipse cx="56" cy="56" rx="6" ry="5" fill="#c98e5c" />
          <ellipse cx="28" cy="74" rx="7.5" ry="5" fill="#b87c4b" />
          <ellipse cx="50" cy="74" rx="7.5" ry="5" fill="#b87c4b" />
          {/* Head */}
          <ellipse cx="39" cy="34" rx="22" ry="18" fill="#d49967" />
          <ellipse cx="39" cy="39" rx="8.5" ry="6.5" fill="#fff6e6" />
          <circle cx="30" cy="34" r="2.8" fill="#4f3328" />
          <circle cx="48" cy="34" r="2.8" fill="#4f3328" />
          <ellipse cx="39" cy="37" rx="3" ry="2.2" fill="#5d3b2c" />
          {/* Cute coral bow */}
          <ellipse cx="34" cy="48" rx="5" ry="3.2" fill="#f07e74" />
          <ellipse cx="44" cy="48" rx="5" ry="3.2" fill="#f07e74" />
          <circle cx="39" cy="48" r="2.5" fill="#ffd29d" />
        </svg>
      )
  }
}
