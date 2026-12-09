/**
 * Short label for how a match ended, from the provider status only.
 * Not finished → "" (a list never calls a match "finished" that is not); AET / PEN are named; any other finish → FT.
 */
export function finishLabel(m: { status: string; finishKind?: "FT" | "AET" | "PEN" }, locale: "ko" | "en"): string {
  if (m.status !== "finished") return "";
  const ko = locale === "ko";
  if (m.finishKind === "AET") return ko ? "연장 종료" : "AET";
  if (m.finishKind === "PEN") return ko ? "승부차기" : "Pens";
  return ko ? "종료" : "FT";
}
