/**
 * Provider round labels ("Regular Season - 9", "Round of 16", …) for display. Known shapes are localised;
 * anything else is returned unchanged (never guessed).
 */
const KO_STAGES: Record<string, string> = {
  "round of 64": "64강", "round of 32": "32강", "round of 16": "16강",
  "quarter-finals": "8강", "quarter finals": "8강", "quarterfinals": "8강",
  "semi-finals": "4강", "semi finals": "4강", "semifinals": "4강",
  "final": "결승", "3rd place final": "3·4위전",
  "knockout round play-offs": "녹아웃 플레이오프", "play-offs": "플레이오프",
};

export function localizeRound(round: string | null | undefined, locale: "ko" | "en"): string | null {
  if (!round) return null;
  const r = round.trim();
  const regular = r.match(/^Regular Season\s*-\s*(\d+)$/i);
  if (regular) return locale === "ko" ? `${regular[1]}라운드` : `Matchday ${regular[1]}`;
  if (locale === "en") return r;
  const group = r.match(/^Group Stage\s*-\s*(\d+)$/i);
  if (group) return `조별리그 ${group[1]}차전`;
  const league = r.match(/^League Stage\s*-\s*(\d+)$/i);
  if (league) return `리그 페이즈 ${league[1]}차전`;
  return KO_STAGES[r.toLowerCase()] ?? r;
}
