/**
 * How the point shop's items look. Prices, sales and ownership live in the database (supabase/shop-rpc.sql,
 * shop-cosmetics.sql): an id here without a row there is simply not offered. Everything is drawn with CSS, with
 * colour names instead of club names or crests.
 */
import type { CSSProperties } from "react";

/** Parts of the character. All but `prop` always have a value (a free default), so only `prop` can be taken off. */
export const AVATAR_KINDS = ["kit", "hair", "haircolor", "face", "skin", "boots", "prop"] as const;
export type AvatarKind = (typeof AVATAR_KINDS)[number];
export type AvatarLook = Partial<Record<AvatarKind, string | null>>;
export type CosmeticKind = AvatarKind | "border" | "card" | "name" | "badge";
export const REMOVE_IDS: Partial<Record<CosmeticKind, string>> = { prop: "remove_prop", border: "remove_border", card: "remove_card", name: "remove_name", badge: "remove_badge" };

interface Cosmetic { id: string; kind: CosmeticKind; ko: string; en: string; /** shown in the shop's first view */ pick?: true }

export const COSMETICS: Cosmetic[] = [
  { id: "kit_green",           kind: "kit",    ko: "기본 그린",       en: "Plain green" },
  { id: "kit_navy",            kind: "kit",    ko: "기본 네이비",     en: "Plain navy" },
  { id: "kit_orange",          kind: "kit",    ko: "기본 오렌지",     en: "Plain orange" },
  { id: "kit_sky",             kind: "kit",    ko: "기본 스카이",     en: "Plain sky" },
  { id: "kit_red_white",       kind: "kit",    ko: "레드 화이트 소매", en: "Red, white sleeves", pick: true },
  { id: "kit_white",           kind: "kit",    ko: "올 화이트",       en: "All white" },
  { id: "kit_blue_red",        kind: "kit",    ko: "블루 레드 스트라이프", en: "Blue & red stripes", pick: true },
  { id: "kit_black_white",     kind: "kit",    ko: "블랙 화이트 스트라이프", en: "Black & white stripes" },
  { id: "kit_green_white",     kind: "kit",    ko: "그린 화이트 후프", en: "Green & white hoops" },
  { id: "kit_yellow_black",    kind: "kit",    ko: "옐로 블랙",       en: "Yellow & black" },
  { id: "kit_red",                   kind: "kit",    ko: "올 레드", en: "All red" },
  { id: "kit_royal",                 kind: "kit",    ko: "로열 블루", en: "Royal blue" },
  { id: "kit_purple",                kind: "kit",    ko: "퍼플", en: "Purple" },
  { id: "kit_white_navy",            kind: "kit",    ko: "화이트 네이비", en: "White & navy" },
  { id: "kit_yellow_blue",           kind: "kit",    ko: "옐로 블루", en: "Yellow & blue" },
  { id: "kit_claret_sky",            kind: "kit",    ko: "와인 스카이 소매", en: "Claret, sky sleeves" },
  { id: "kit_red_black",             kind: "kit",    ko: "레드 블랙 스트라이프", en: "Red & black stripes" },
  { id: "kit_blue_black",            kind: "kit",    ko: "블루 블랙 스트라이프", en: "Blue & black stripes" },
  { id: "kit_red_white_stripes",     kind: "kit",    ko: "레드 화이트 스트라이프", en: "Red & white stripes" },
  { id: "kit_blue_white",            kind: "kit",    ko: "블루 화이트 스트라이프", en: "Blue & white stripes" },
  { id: "kit_green_white_stripes",   kind: "kit",    ko: "그린 화이트 스트라이프", en: "Green & white stripes" },
  { id: "kit_orange_black",          kind: "kit",    ko: "오렌지 블랙 스트라이프", en: "Orange & black stripes" },
  { id: "kit_pink_black",            kind: "kit",    ko: "핑크 블랙", en: "Pink & black" },
  { id: "kit_sash",            kind: "kit",    ko: "레드 사선",       en: "Red sash" },
  { id: "kit_half",            kind: "kit",    ko: "하프 앤 하프",    en: "Half and half" },
  { id: "kit_keeper",          kind: "kit",    ko: "네온 골키퍼",     en: "Neon keeper" },
  { id: "kit_retro",           kind: "kit",    ko: "레트로 핀스트라이프", en: "Retro pinstripe", pick: true },
  { id: "kit_gold",            kind: "kit",    ko: "블랙 골드",       en: "Black & gold", pick: true },

  { id: "hair_short",          kind: "hair",   ko: "짧은 머리",       en: "Short" },
  { id: "hair_side",           kind: "hair",   ko: "가르마",          en: "Side part" },
  { id: "hair_bob",            kind: "hair",   ko: "단발",            en: "Bob" },
  { id: "hair_buzz",           kind: "hair",   ko: "버즈컷",          en: "Buzz cut" },
  { id: "hair_long",           kind: "hair",   ko: "긴 머리",         en: "Long", pick: true },
  { id: "hair_ponytail",       kind: "hair",   ko: "포니테일",        en: "Ponytail" },
  { id: "hair_bun",            kind: "hair",   ko: "번 헤어",         en: "Bun" },
  { id: "hair_curly",          kind: "hair",   ko: "곱슬",            en: "Curly", pick: true },
  { id: "hair_spiky",          kind: "hair",   ko: "스파이크",        en: "Spiky", pick: true },
  { id: "hair_afro",           kind: "hair",   ko: "아프로",          en: "Afro" },
  { id: "hair_mohawk",         kind: "hair",   ko: "모히칸",          en: "Mohawk", pick: true },

  { id: "haircolor_black",     kind: "haircolor", ko: "블랙",         en: "Black" },
  { id: "haircolor_brown",     kind: "haircolor", ko: "브라운",       en: "Brown" },
  { id: "haircolor_ginger",    kind: "haircolor", ko: "진저",         en: "Ginger" },
  { id: "haircolor_blonde",    kind: "haircolor", ko: "블론드",       en: "Blonde" },
  { id: "haircolor_platinum",  kind: "haircolor", ko: "플래티넘",     en: "Platinum" },
  { id: "haircolor_blue",      kind: "haircolor", ko: "블루",         en: "Blue" },
  { id: "haircolor_pink",      kind: "haircolor", ko: "핑크",         en: "Pink" },

  { id: "boots_black",         kind: "boots",  ko: "클래식 블랙",     en: "Classic black" },
  { id: "boots_white",         kind: "boots",  ko: "화이트",          en: "White", pick: true },
  { id: "boots_red",           kind: "boots",  ko: "레드",            en: "Red" },
  { id: "boots_neon",          kind: "boots",  ko: "네온",            en: "Neon", pick: true },
  { id: "boots_pink",          kind: "boots",  ko: "핑크",            en: "Pink", pick: true },
  { id: "boots_gold",          kind: "boots",  ko: "골드",            en: "Gold", pick: true },

  { id: "prop_headband",       kind: "prop",   ko: "헤어밴드",        en: "Headband" },
  { id: "prop_scarf",          kind: "prop",   ko: "응원 머플러",     en: "Scarf", pick: true },
  { id: "prop_glasses",        kind: "prop",   ko: "안경",            en: "Glasses" },
  { id: "prop_beanie",         kind: "prop",   ko: "비니",            en: "Beanie" },
  { id: "prop_ball",           kind: "prop",   ko: "축구공",          en: "Ball" },
  { id: "prop_headphones",     kind: "prop",   ko: "헤드폰",          en: "Headphones", pick: true },
  { id: "prop_armband",        kind: "prop",   ko: "주장 완장",       en: "Captain's armband", pick: true },
  { id: "prop_crown",          kind: "prop",   ko: "왕관",            en: "Crown", pick: true },
  { id: "prop_trophy",         kind: "prop",   ko: "우승컵",          en: "Trophy" },

  { id: "face_smile",          kind: "face",   ko: "미소",            en: "Smile" },
  { id: "face_calm",           kind: "face",   ko: "차분함",          en: "Calm" },
  { id: "face_grin",           kind: "face",   ko: "활짝 웃음",       en: "Big grin" },
  { id: "face_freckles",       kind: "face",   ko: "주근깨",          en: "Freckles" },
  { id: "face_wink",           kind: "face",   ko: "윙크",            en: "Wink", pick: true },
  { id: "face_focused",        kind: "face",   ko: "승부욕",          en: "Focused", pick: true },
  { id: "face_beard",          kind: "face",   ko: "수염",            en: "Beard", pick: true },
  { id: "face_paint",          kind: "face",   ko: "응원 페인팅",     en: "Face paint", pick: true },

  { id: "skin_1",              kind: "skin",   ko: "피부색 1",        en: "Skin tone 1" },
  { id: "skin_2",              kind: "skin",   ko: "피부색 2",        en: "Skin tone 2" },
  { id: "skin_3",              kind: "skin",   ko: "피부색 3",        en: "Skin tone 3" },
  { id: "skin_4",              kind: "skin",   ko: "피부색 4",        en: "Skin tone 4" },
  { id: "skin_5",              kind: "skin",   ko: "피부색 5",        en: "Skin tone 5" },

  { id: "pitch_frame",         kind: "border", ko: "잔디",            en: "Pitch" },
  { id: "red_white_frame",     kind: "border", ko: "레드 앤 화이트",  en: "Red & White", pick: true },
  { id: "blue_white_frame",    kind: "border", ko: "블루 앤 화이트",  en: "Blue & White" },
  { id: "red_blue_frame",      kind: "border", ko: "레드 앤 블루",    en: "Red & Blue" },
  { id: "black_white_frame",   kind: "border", ko: "블랙 앤 화이트",  en: "Black & White" },
  { id: "yellow_black_frame",  kind: "border", ko: "옐로 앤 블랙",    en: "Yellow & Black" },
  { id: "silver_border",       kind: "border", ko: "실버",            en: "Silver" },
  { id: "neon_frame",          kind: "border", ko: "네온",            en: "Neon" },
  { id: "gold_border",         kind: "border", ko: "골드",            en: "Gold" },
  { id: "flame_frame",         kind: "border", ko: "불꽃",            en: "Flame", pick: true },
  { id: "aurora_frame",        kind: "border", ko: "오로라",          en: "Aurora", pick: true },
  { id: "diamond_border",      kind: "border", ko: "다이아몬드",      en: "Diamond" },
  { id: "hologram_frame",      kind: "border", ko: "홀로그램",        en: "Hologram", pick: true },
  { id: "trophy_frame",        kind: "border", ko: "트로피",          en: "Trophy" },

  { id: "pitch_card",          kind: "card",   ko: "잔디",            en: "Pitch", pick: true },
  { id: "night_card",          kind: "card",   ko: "야간 경기",       en: "Night match", pick: true },
  { id: "tactics_card",        kind: "card",   ko: "전술판",          en: "Tactics board" },
  { id: "stripes_card",        kind: "card",   ko: "스트라이프",      en: "Stripes" },
  { id: "sunset_card",         kind: "card",   ko: "노을 경기장",     en: "Sunset ground", pick: true },
  { id: "galaxy_card",         kind: "card",   ko: "갤럭시",          en: "Galaxy", pick: true },
  { id: "final_card",          kind: "card",   ko: "결승전",          en: "The final" },

  { id: "emerald_name",        kind: "name",   ko: "에메랄드",        en: "Emerald" },
  { id: "sunset_name",         kind: "name",   ko: "선셋",            en: "Sunset", pick: true },
  { id: "ocean_name",          kind: "name",   ko: "오션",            en: "Ocean", pick: true },
  { id: "grape_name",          kind: "name",   ko: "그레이프",        en: "Grape" },
  { id: "gold_name",           kind: "name",   ko: "골드",            en: "Gold", pick: true },
  { id: "hologram_name",       kind: "name",   ko: "홀로그램",        en: "Hologram", pick: true },

  { id: "ultras_badge",        kind: "badge",  ko: "서포터",          en: "Ultra", pick: true },
  { id: "twelfth_man_badge",   kind: "badge",  ko: "12번째 선수",     en: "12th man", pick: true },
  { id: "super_sub_badge",     kind: "badge",  ko: "슈퍼서브",        en: "Super sub" },
  { id: "playmaker_badge",     kind: "badge",  ko: "플레이메이커",    en: "Playmaker", pick: true },
  { id: "poacher_badge",       kind: "badge",  ko: "골잡이",          en: "Poacher" },
  { id: "wall_badge",          kind: "badge",  ko: "철벽",            en: "Brick wall" },
  { id: "keeper_badge",        kind: "badge",  ko: "수문장",          en: "Keeper" },
  { id: "tactician_badge",     kind: "badge",  ko: "전술가",          en: "Tactician" },
  { id: "captain_badge",       kind: "badge",  ko: "캡틴",            en: "Captain" },
  { id: "expert_badge",        kind: "badge",  ko: "전문가",          en: "Expert" },
  { id: "champion_badge",      kind: "badge",  ko: "챔피언",          en: "Champion" },
  { id: "goat_badge",          kind: "badge",  ko: "GOAT",            en: "GOAT", pick: true },
];

// ─── Looks, by the value stored on the profile. An unknown value draws nothing. ───────────────────

/** Avatar frames (older ones are a plain hex colour and need no entry). `spin` = turns slowly. */
export const FRAMES: Record<string, { bg: string; spin?: true }> = {
  "frame:pitch":        { bg: "repeating-conic-gradient(#15803d 0 30deg, #4ade80 30deg 60deg)" },
  "frame:red-white":    { bg: "repeating-conic-gradient(#dc2626 0 45deg, #fecaca 45deg 60deg)" },
  "frame:blue-white":   { bg: "repeating-conic-gradient(#2563eb 0 45deg, #bfdbfe 45deg 60deg)" },
  "frame:red-blue":     { bg: "repeating-conic-gradient(#b91c1c 0 45deg, #1d4ed8 45deg 90deg)" },
  "frame:black-white":  { bg: "repeating-conic-gradient(#111827 0 30deg, #d1d5db 30deg 60deg)" },
  "frame:yellow-black": { bg: "repeating-conic-gradient(#facc15 0 45deg, #111827 45deg 60deg)" },
  "frame:neon":         { bg: "linear-gradient(135deg, #f0abfc, #d946ef 35%, #22d3ee)" },
  "frame:flame":        { bg: "conic-gradient(#fde047, #f97316, #dc2626, #7f1d1d, #dc2626, #f97316, #fde047)", spin: true },
  "frame:aurora":       { bg: "conic-gradient(#34d399, #22d3ee, #818cf8, #c084fc, #22d3ee, #34d399)", spin: true },
  "frame:hologram":     { bg: "conic-gradient(#f9a8d4, #fde68a, #86efac, #7dd3fc, #c4b5fd, #f9a8d4)", spin: true },
  "frame:trophy":       { bg: "conic-gradient(#78350f, #fbbf24, #fffbeb, #fbbf24, #78350f, #fbbf24, #fffbeb, #fbbf24, #78350f)", spin: true },
};

/** Nickname colours: `light` on white pages, `dark` on the profile cards. `move` = the colours drift. */
export const NAMES: Record<string, { light: string; dark: string; move?: true }> = {
  "name:emerald":  { light: "#047857, #0f766e", dark: "#6ee7b7, #5eead4" },
  "name:sunset":   { light: "#c2410c, #be185d", dark: "#fdba74, #f9a8d4" },
  "name:ocean":    { light: "#0369a1, #4338ca", dark: "#7dd3fc, #a5b4fc" },
  "name:grape":    { light: "#7e22ce, #be185d", dark: "#d8b4fe, #f9a8d4" },
  "name:gold":     { light: "#92400e, #b45309, #78350f, #92400e", dark: "#fcd34d, #fffbeb, #fbbf24, #fcd34d", move: true },
  "name:hologram": { light: "#be185d, #7e22ce, #1d4ed8, #0f766e, #be185d", dark: "#f9a8d4, #d8b4fe, #93c5fd, #86efac, #f9a8d4", move: true },
};

/** Profile cards: always dark, because white text sits on them. */
const CARDS: Record<string, string> = {
  "card:pitch":   "repeating-linear-gradient(90deg, #14532d 0 36px, #166534 36px 72px)",
  "card:night":   "radial-gradient(ellipse 45% 90% at 8% 0%, rgba(191,219,254,.38), transparent 70%), radial-gradient(ellipse 45% 90% at 92% 0%, rgba(191,219,254,.38), transparent 70%), linear-gradient(#0b1b3a, #0a0f1f)",
  "card:tactics": "radial-gradient(circle at 78% 35%, transparent 0 15px, rgba(255,255,255,.3) 15px 17px, transparent 17px), radial-gradient(circle at 92% 75%, rgba(250,204,21,.55) 0 7px, transparent 8px), linear-gradient(rgba(255,255,255,.07) 1px, transparent 1px) 0 0 / 22px 22px, linear-gradient(90deg, rgba(255,255,255,.07) 1px, transparent 1px) 0 0 / 22px 22px, #1e3a34",
  "card:stripes": "repeating-linear-gradient(115deg, #7f1d1d 0 26px, #991b1b 26px 52px)",
  "card:sunset":  "radial-gradient(ellipse 60% 80% at 75% 115%, rgba(251,146,60,.6), transparent 70%), linear-gradient(120deg, #3b0764, #9d174d 70%, #9a3412)",
  "card:galaxy":  "radial-gradient(circle at 18% 28%, #fff 0 1px, transparent 2px), radial-gradient(circle at 64% 18%, #fff 0 1px, transparent 2px), radial-gradient(circle at 84% 62%, #fff 0 1.5px, transparent 2.5px), radial-gradient(circle at 42% 78%, #fff 0 1px, transparent 2px), radial-gradient(ellipse 60% 90% at 80% 20%, rgba(168,85,247,.5), transparent 70%), radial-gradient(ellipse 50% 90% at 20% 90%, rgba(14,165,233,.38), transparent 70%), #0b0a1f",
  "card:final":   "radial-gradient(ellipse 70% 70% at 50% -10%, rgba(251,191,36,.42), transparent 70%), repeating-linear-gradient(60deg, rgba(251,191,36,.07) 0 2px, transparent 2px 18px), linear-gradient(#1c1508, #0c0a06)",
};
export const cardStyle = (value?: string | null): CSSProperties | undefined => (value && CARDS[value] ? { background: CARDS[value] } : undefined);

export const TITLES: Record<string, { ko: string; en: string; cls: string }> = {
  Ultras:     { ko: "서포터",       en: "Ultra",      cls: "bg-red-50 text-red-700" },
  TwelfthMan: { ko: "12번째 선수",  en: "12th man",   cls: "bg-emerald-50 text-emerald-700" },
  SuperSub:   { ko: "슈퍼서브",     en: "Super sub",  cls: "bg-lime-100 text-lime-800" },
  Playmaker:  { ko: "플레이메이커", en: "Playmaker",  cls: "bg-sky-50 text-sky-700" },
  Poacher:    { ko: "골잡이",       en: "Poacher",    cls: "bg-orange-50 text-orange-700" },
  Wall:       { ko: "철벽",         en: "Brick wall", cls: "bg-slate-200 text-slate-700" },
  Keeper:     { ko: "수문장",       en: "Keeper",     cls: "bg-yellow-100 text-yellow-800" },
  Tactician:  { ko: "전술가",       en: "Tactician",  cls: "bg-teal-50 text-teal-700" },
  Captain:    { ko: "캡틴",         en: "Captain",    cls: "bg-fuchsia-50 text-fuchsia-700" },
  Expert:     { ko: "전문가",       en: "Expert",     cls: "bg-indigo-50 text-indigo-700" },
  Champion:   { ko: "챔피언",       en: "Champion",   cls: "bg-amber-100 text-amber-800" },
  GOAT:       { ko: "GOAT",         en: "GOAT",       cls: "bg-gray-900 text-amber-300" },
};

// ─── Character parts ─────────────────────────────────────────────────────────────────────────────

export const SKINS: Record<string, string> = { "1": "#fde3cf", "2": "#f3c9a5", "3": "#d9a06f", "4": "#a86f44", "5": "#7c4f30" };
export const FACES = ["smile", "calm", "grin", "freckles", "wink", "focused", "beard", "paint"];
export const HAIRS = ["short", "side", "bob", "buzz", "long", "ponytail", "bun", "curly", "spiky", "afro", "mohawk"];
export const HAIR_COLORS: Record<string, string> = { black: "#262626", brown: "#6b4226", ginger: "#c2571a", blonde: "#e5b94e", platinum: "#e7e2d3", blue: "#2563eb", pink: "#ec4899" };
export const BOOTS: Record<string, string> = { black: "#1f2937", white: "#f8fafc", red: "#dc2626", neon: "#a3e635", pink: "#f472b6", gold: "#fbbf24" };
export const PROPS = ["headband", "scarf", "glasses", "beanie", "ball", "headphones", "armband", "crown", "trophy"];

interface Kit { base: string; second: string; sleeve: string; shorts: string; socks: string; pattern?: "stripes" | "hoops" | "sash" | "half" | "pin" }
export const KITS: Record<string, Kit> = {
  green:          { base: "#059669", second: "#d1fae5", sleeve: "#059669", shorts: "#f8fafc", socks: "#059669" },
  navy:           { base: "#1e3a8a", second: "#bfdbfe", sleeve: "#1e3a8a", shorts: "#1e3a8a", socks: "#f8fafc" },
  orange:         { base: "#ea580c", second: "#ffedd5", sleeve: "#ea580c", shorts: "#1f2937", socks: "#ea580c" },
  sky:            { base: "#38bdf8", second: "#f8fafc", sleeve: "#38bdf8", shorts: "#f8fafc", socks: "#38bdf8" },
  "red-white":    { base: "#dc2626", second: "#f8fafc", sleeve: "#f8fafc", shorts: "#f8fafc", socks: "#dc2626" },
  white:          { base: "#f8fafc", second: "#94a3b8", sleeve: "#f8fafc", shorts: "#f8fafc", socks: "#f8fafc" },
  "blue-red":     { base: "#1d4ed8", second: "#b91c1c", sleeve: "#1d4ed8", shorts: "#1e3a8a", socks: "#1d4ed8", pattern: "stripes" },
  "black-white":  { base: "#111827", second: "#f8fafc", sleeve: "#111827", shorts: "#111827", socks: "#f8fafc", pattern: "stripes" },
  "green-white":  { base: "#15803d", second: "#f8fafc", sleeve: "#15803d", shorts: "#f8fafc", socks: "#15803d", pattern: "hoops" },
  "yellow-black": { base: "#facc15", second: "#111827", sleeve: "#facc15", shorts: "#111827", socks: "#facc15" },
  red: { base: "#dc2626", second: "#fecaca", sleeve: "#dc2626", shorts: "#dc2626", socks: "#dc2626" },
  royal: { base: "#1d4ed8", second: "#dbeafe", sleeve: "#1d4ed8", shorts: "#1d4ed8", socks: "#f8fafc" },
  purple: { base: "#6d28d9", second: "#ede9fe", sleeve: "#6d28d9", shorts: "#f8fafc", socks: "#6d28d9" },
  "white-navy": { base: "#f8fafc", second: "#1e3a8a", sleeve: "#f8fafc", shorts: "#1e3a8a", socks: "#f8fafc" },
  "yellow-blue": { base: "#facc15", second: "#1d4ed8", sleeve: "#facc15", shorts: "#1d4ed8", socks: "#facc15" },
  "claret-sky": { base: "#7f1d3f", second: "#7dd3fc", sleeve: "#7dd3fc", shorts: "#f8fafc", socks: "#7dd3fc" },
  "red-black": { base: "#dc2626", second: "#111827", sleeve: "#dc2626", shorts: "#f8fafc", socks: "#111827", pattern: "stripes" },
  "blue-black": { base: "#1d4ed8", second: "#0f172a", sleeve: "#1d4ed8", shorts: "#0f172a", socks: "#0f172a", pattern: "stripes" },
  "red-white-stripes": { base: "#dc2626", second: "#f8fafc", sleeve: "#dc2626", shorts: "#1e3a8a", socks: "#dc2626", pattern: "stripes" },
  "blue-white": { base: "#2563eb", second: "#f8fafc", sleeve: "#2563eb", shorts: "#2563eb", socks: "#f8fafc", pattern: "stripes" },
  "green-white-stripes": { base: "#15803d", second: "#f8fafc", sleeve: "#15803d", shorts: "#f8fafc", socks: "#f8fafc", pattern: "stripes" },
  "orange-black": { base: "#f97316", second: "#111827", sleeve: "#f97316", shorts: "#111827", socks: "#f97316", pattern: "stripes" },
  "pink-black": { base: "#f9a8d4", second: "#111827", sleeve: "#f9a8d4", shorts: "#111827", socks: "#f9a8d4" },
  sash:           { base: "#f8fafc", second: "#dc2626", sleeve: "#f8fafc", shorts: "#111827", socks: "#f8fafc", pattern: "sash" },
  half:           { base: "#0f766e", second: "#a21caf", sleeve: "#0f766e", shorts: "#f8fafc", socks: "#a21caf", pattern: "half" },
  keeper:         { base: "#bef264", second: "#166534", sleeve: "#bef264", shorts: "#166534", socks: "#bef264" },
  retro:          { base: "#7f1d1d", second: "#fcd34d", sleeve: "#7f1d1d", shorts: "#fef3c7", socks: "#7f1d1d", pattern: "pin" },
  gold:           { base: "#0c0a09", second: "#fbbf24", sleeve: "#fbbf24", shorts: "#0c0a09", socks: "#fbbf24", pattern: "pin" },
};

/** Stable number from the nickname, so members who never changed anything still look different. */
export const nameHash = (name: string) => [...name].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 9973, 7);

/** The complete character: free defaults, then what the member picked. A value this app cannot draw falls back to the default. */
export function characterOf(name: string, look?: AvatarLook | null): Record<Exclude<AvatarKind, "prop">, string> & { prop?: string } {
  const h = nameHash(name), pick = (list: string[], n: number) => list[n % list.length], known = (v: string | null | undefined, all: string[], other: string) => (v && all.includes(v) ? v : other);
  return {
    skin: known(look?.skin, Object.keys(SKINS), "2"),
    face: known(look?.face, FACES, "smile"),
    hair: known(look?.hair, HAIRS, pick(["short", "side", "bob", "buzz"], h)),
    haircolor: known(look?.haircolor, Object.keys(HAIR_COLORS), pick(["black", "brown"], h >> 2)),
    kit: known(look?.kit, Object.keys(KITS), pick(["green", "navy", "orange", "sky"], h >> 3)),
    boots: known(look?.boots, Object.keys(BOOTS), "black"),
    prop: look?.prop && PROPS.includes(look.prop) ? look.prop : undefined,
  };
}
