import { characterOf, HAIR_COLORS, KITS, SKINS, BOOTS, type AvatarLook } from "@/lib/cosmetics";

/**
 * The member's character: drawn here as plain SVG shapes (no image files, no clip ids, so any number of them can be on a
 * page and it works in server and client components). Face = the round picture; whole body = my page and the shop.
 * Right-hand parts are the left-hand ones mirrored around x = 60.
 */
const MIRROR = "matrix(-1 0 0 1 120 0)";
const INK = "#1f2937";
const CAP = "M32 46 Q29 15 60 15 Q91 15 88 46 Q84 33 60 31 Q36 33 32 46Z";

function HairBack({ hair, c }: { hair: string; c: string }) {
  if (hair === "bob") return <path d="M29 44 Q28 13 60 13 Q92 13 91 44 V66 Q91 74 83 74 H37 Q29 74 29 66Z" fill={c} />;
  if (hair === "long") return <path d="M29 44 Q28 13 60 13 Q92 13 91 44 L95 98 Q78 106 60 102 Q42 106 25 98Z" fill={c} />;
  if (hair === "ponytail") return <path d="M80 20 Q108 18 106 48 Q105 72 94 82 Q98 58 90 42Z" fill={c} />;
  if (hair === "afro") return <circle cx="60" cy="36" r="36" fill={c} />;
  if (hair === "bun") return <circle cx="60" cy="11" r="11" fill={c} />;
  return null;
}

function HairFront({ hair, c }: { hair: string; c: string }) {
  switch (hair) {
    case "buzz": return <path d={CAP} fill={c} opacity=".78" />;
    case "bob":
    case "long": return <path d="M32 52 Q31 16 60 16 Q89 16 88 52 Q84 36 61 27 Q36 36 32 52Z" fill={c} />;
    case "curly": return <g fill={c}>{[[34, 38, 9], [38, 26, 10], [49, 18, 10], [61, 15, 10], [73, 18, 10], [82, 27, 10], [86, 38, 9], [50, 28, 9], [62, 26, 9], [74, 29, 8]].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}</g>;
    case "spiky": return <path d="M31 47 L25 27 L38 28 L40 12 L52 20 L61 5 L69 19 L82 11 L83 27 L95 26 L89 47 Q84 34 60 32 Q36 34 31 47Z" fill={c} />;
    case "mohawk": return <g fill={c}><path d={CAP} opacity=".35" /><path d="M50 32 L47 12 L54 16 L57 2 L63 12 L70 5 L69 18 L74 18 L70 32Z" /></g>;
    case "side": return <path d="M31 48 Q27 13 62 13 Q93 14 89 48 Q87 36 80 31 Q56 36 44 24 Q42 38 31 48Z" fill={c} />;
    default: return <path d={CAP} fill={c} />; // short, ponytail, bun, afro
  }
}

function Shirt({ kit }: { kit: (typeof KITS)[string] }) {
  const { base, second, pattern } = kit;
  return (
    <>
      <path d="M42 80 Q60 92 78 80 L90 88 L85 135 H35 L30 88Z" fill={base} stroke={base} strokeWidth="3" strokeLinejoin="round" />
      {pattern === "stripes" && [39, 50, 64, 75].map((x) => <rect key={x} x={x} y="87" width="6" height="49" fill={second} />)}
      {pattern === "pin" && [38, 45, 52, 59, 66, 73, 80].map((x) => <rect key={x} x={x} y="88" width="1.5" height="48" fill={second} />)}
      {pattern === "hoops" && [95, 109, 123].map((y) => <rect key={y} x="33" y={y} width="54" height="7" fill={second} />)}
      {pattern === "half" && <path d="M60 86 Q70 86 78 80 L90 88 L85 135 H60Z" fill={second} stroke={second} strokeWidth="1" />}
      {pattern === "sash" && <path d="M31 92 L42 82 L86 124 L85 136 H78Z" fill={second} />}
      <path d="M50 82 Q60 94 70 82" fill="none" stroke={second} strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

function Arm({ kit, skin, band }: { kit: (typeof KITS)[string]; skin: string; band?: boolean }) {
  return (
    <>
      <path d="M25 108 L22 127" stroke={skin} strokeWidth="9" strokeLinecap="round" />
      <path d="M34 91 L25 109" stroke={kit.sleeve} strokeWidth="13" strokeLinecap="round" />
      {band && <path d="M20.5 102.5 L33 109" stroke="#facc15" strokeWidth="6" />}
    </>
  );
}

function Leg({ kit, skin, boots }: { kit: (typeof KITS)[string]; skin: string; boots: string }) {
  return (
    <>
      <rect x="41" y="150" width="12" height="16" fill={skin} />
      <rect x="40.5" y="162" width="13" height="20" rx="2" fill={kit.socks} />
      <path d="M40 179 H54 V188 Q54 191 51 191 H33 Q30 191 31 188 Q33 183 40 182Z" fill={boots} stroke={INK} strokeOpacity=".18" />
      <path d="M36 184 L41 187 M40 182 L45 185" stroke="#fff" strokeOpacity=".75" strokeWidth="1.5" strokeLinecap="round" />
    </>
  );
}

function Face({ face, hair }: { face: string; hair: string }) {
  const line = { fill: "none", stroke: INK, strokeWidth: 2.2, strokeLinecap: "round" as const };
  return (
    <>
      <g fill="#f43f5e" opacity=".22"><ellipse cx="41" cy="59" rx="4.5" ry="3" /><ellipse cx="79" cy="59" rx="4.5" ry="3" /></g>
      {face === "freckles" && <g opacity=".3">{[[38, 57], [42, 60], [45, 57], [75, 57], [78, 60], [82, 57]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.1" />)}</g>}
      {face === "beard" && <path d="M33 54 Q34 77 60 77 Q86 77 87 54 Q82 61 74 57 Q60 53 46 57 Q38 61 33 54Z" fill={hair} />}
      {face === "paint" && <g strokeWidth="3" strokeLinecap="round"><path d="M37 57 L46 55 M74 55 L83 57" stroke="#dc2626" /><path d="M37 62 L46 60 M74 60 L83 62" stroke="#f8fafc" /></g>}
      {/* eyes */}
      <g fill={INK}><ellipse cx="49" cy="50" rx="3" ry="4" />{face !== "wink" && <ellipse cx="71" cy="50" rx="3" ry="4" />}</g>
      <g fill="#fff"><circle cx="50" cy="48.5" r="1.2" />{face !== "wink" && <circle cx="72" cy="48.5" r="1.2" />}</g>
      {face === "wink" && <path d="M66 51 Q71 46 76 51" {...line} />}
      {/* brows, then mouth */}
      <path d={face === "focused" ? "M43 41 L54 45 M66 45 L77 41" : "M44 42 Q49 39 54 42 M66 42 Q71 39 76 42"} {...line} strokeOpacity=".65" />
      {face === "grin" || face === "paint" || face === "beard" ? <path d="M51 60 H69 Q68 70 60 70 Q52 70 51 60Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        : face === "calm" || face === "focused" ? <path d="M54 63 H66" {...line} />
        : <path d="M53 61 Q60 67 67 61" {...line} />}
    </>
  );
}

function Prop({ prop }: { prop?: string }) {
  switch (prop) {
    case "headband": return <path d="M32.5 37 Q60 27 87.5 37" fill="none" stroke="#f8fafc" strokeWidth="6" />;
    case "glasses": return <g fill="rgb(255 255 255 / .35)" stroke={INK} strokeWidth="2.2"><circle cx="49" cy="50" r="8" /><circle cx="71" cy="50" r="8" /><path d="M57 49 Q60 47 63 49" fill="none" /></g>;
    case "headphones": return <g><path d="M31 46 Q28 8 60 8 Q92 8 89 46" fill="none" stroke={INK} strokeWidth="5" /><rect x="25" y="41" width="10" height="18" rx="5" fill="#10b981" /><rect x="85" y="41" width="10" height="18" rx="5" fill="#10b981" /></g>;
    case "beanie": return <g><circle cx="60" cy="7" r="6" fill="#fde68a" /><path d="M31 36 Q31 10 60 10 Q89 10 89 36Z" fill="#b91c1c" /><rect x="29" y="30" width="62" height="10" rx="5" fill="#fde68a" /></g>;
    case "scarf": return <g><path d="M72 80 L80 108 L69 111 L63 84Z" fill="#dc2626" /><path d="M78 101 L69 103.5" stroke="#fff" strokeWidth="3" /><rect x="40" y="73" width="40" height="12" rx="6" fill="#dc2626" /><path d="M50 73 V85 M60 73 V85 M70 73 V85" stroke="#fff" strokeWidth="4" /></g>;
    case "crown": return <g><path d="M38 24 L35 4 L48 13 L60 0 L72 13 L85 4 L82 24Z" fill="#fbbf24" stroke="#b45309" strokeWidth="1.5" strokeLinejoin="round" /><circle cx="60" cy="16" r="3" fill="#dc2626" /></g>;
    case "ball": return <g><circle cx="103" cy="180" r="11" fill="#fff" stroke={INK} strokeWidth="1.5" /><path d="M103 174 L108.5 178 L106.5 184.5 H99.5 L97.5 178Z" fill={INK} /><path d="M103 174 V169 M108.5 178 L113 176 M106.5 184.5 L109.5 189 M99.5 184.5 L96.5 189 M97.5 178 L93 176" stroke={INK} strokeWidth="1.5" /></g>;
    case "trophy": return <g fill="#fbbf24" stroke="#b45309" strokeWidth="1.2" strokeLinejoin="round"><path d="M91 112 Q84 112 87 119 M107 112 Q114 112 111 119" fill="none" strokeWidth="2.5" /><path d="M89 106 H109 Q109 124 99 127 Q89 124 89 106Z" /><path d="M97 127 H101 V133 H106 V137 H92 V133 H97Z" /></g>;
    default: return null;
  }
}

/** Light floor behind a whole-body character, so dark hair and kits stand out on the dark name cards. */
export const bodyPanel = "shrink-0 rounded-2xl bg-linear-to-b from-sky-100 to-emerald-200 p-2";

/** What part is shown: the round picture, the whole body, or a close-up for a shop tile. */
const VIEWS = { face: "14 0 92 92", body: "4 -4 112 198", kit: "10 74 100 86", boots: "22 144 76 50" };

export function Character({ name, look, view = "face", className }: { name: string; look?: AvatarLook | null; view?: keyof typeof VIEWS; className?: string }) {
  const c = characterOf(name, look);
  const skin = SKINS[c.skin], hair = HAIR_COLORS[c.haircolor], kit = KITS[c.kit], boots = BOOTS[c.boots];
  return (
    <svg viewBox={VIEWS[view]} className={className} aria-hidden="true" focusable="false" data-character={Object.values(c).join(" ")}>
      <HairBack hair={c.hair} c={hair} />
      {view !== "face" && (
        <>
          <Leg kit={kit} skin={skin} boots={boots} />
          <g transform={MIRROR}><Leg kit={kit} skin={skin} boots={boots} /></g>
          <path d="M35 132 H85 L88 156 H63 L60 146 L57 156 H32Z" fill={kit.shorts} stroke={INK} strokeOpacity=".12" strokeLinejoin="round" />
        </>
      )}
      <Arm kit={kit} skin={skin} band={c.prop === "armband"} />
      <g transform={MIRROR}><Arm kit={kit} skin={skin} /></g>
      <rect x="52" y="66" width="16" height="20" rx="7" fill={skin} />
      <Shirt kit={kit} />
      <path d="M53 80 Q60 88 67 80 V72 H53Z" fill={skin} />
      <path d="M53 76 Q60 81 67 76 V72 H53Z" fill="#000" opacity=".1" />
      <circle cx="32" cy="50" r="5" fill={skin} /><circle cx="88" cy="50" r="5" fill={skin} />
      <rect x="32" y="18" width="56" height="58" rx="27" fill={skin} />
      <HairFront hair={c.hair} c={hair} />
      <Face face={c.face} hair={hair} />
      <Prop prop={c.prop} />
    </svg>
  );
}
