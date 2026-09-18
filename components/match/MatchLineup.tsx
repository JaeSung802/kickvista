import type { Locale } from "@/lib/i18n";
import type { LineupTeamSide } from "@/lib/football/match-detail";
import type { FixturePlayerStats } from "@/lib/football/types";
import { canRenderPitch } from "@/lib/football/match-detail";
import LineupPitch from "./LineupPitch";
import LineupListFallback from "./LineupListFallback";

interface MatchLineupProps {
  homeSide: LineupTeamSide | null;
  awaySide: LineupTeamSide | null;
  homeTeamName: string;
  awayTeamName: string;
  homeTeamFlag: string;
  awayTeamFlag: string;
  fixturePlayers: FixturePlayerStats[];
  locale: Locale;
  lineupTitle: string;
}

const LABELS = {
  ko: {
    noLineupTitle: "라인업 정보 없음",
    noLineupBody: "이 경기의 선발 라인업이 아직 공개되지 않았습니다.",
    fallbackNotice: "포메이션 위치 정보가 없어 명단으로 표시합니다.",
    substitutes: "교체 명단",
    coach: "감독",
    noSubstitutes: "교체 명단 정보가 없습니다.",
  },
  en: {
    noLineupTitle: "Lineup Unavailable",
    noLineupBody: "The starting lineup for this match has not been announced yet.",
    fallbackNotice: "Formation positions are unavailable, so the lineup is shown as a list.",
    substitutes: "Substitutes",
    coach: "Coach",
    noSubstitutes: "No substitutes listed.",
  },
};

/**
 * Phase 4-D2: decides between the pitch formation UI, the pre-existing name
 * list, or the empty state — based ONLY on real canonical lineup data
 * (`homeSide`/`awaySide`, from `MatchLineups.home`/`.away`). Never estimates
 * a formation, never reconstructs positions from events, never fills a
 * missing side with mock data. See `canRenderPitch`'s own doc comment for
 * the exact validation this gates on.
 */
export default function MatchLineup({
  homeSide, awaySide, homeTeamName, awayTeamName, homeTeamFlag, awayTeamFlag,
  fixturePlayers, locale, lineupTitle,
}: MatchLineupProps) {
  const isKo = locale === "ko";
  const t = isKo ? LABELS.ko : LABELS.en;

  const hasBothStartXI = Boolean(homeSide?.startXI.length && awaySide?.startXI.length);

  return (
    <section>
      <h3 style={{ color: "#111827", fontSize: 16, fontWeight: 700, margin: "0 0 16px" }}>
        {lineupTitle}
      </h3>
      {!hasBothStartXI || !homeSide || !awaySide ? (
        <div style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, padding: "40px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
          <span style={{ fontSize: 36 }}>📋</span>
          <p style={{ color: "#374151", fontSize: 14, fontWeight: 700, margin: 0 }}>{t.noLineupTitle}</p>
          <p style={{ color: "#9ca3af", fontSize: 13, margin: 0, maxWidth: 260, lineHeight: 1.6 }}>{t.noLineupBody}</p>
        </div>
      ) : canRenderPitch({ status: "available", home: homeSide, away: awaySide }) ? (
        <LineupPitch
          homeSide={homeSide}
          awaySide={awaySide}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          fixturePlayers={fixturePlayers}
          locale={locale}
          t={{ substitutes: t.substitutes, coach: t.coach, noSubstitutes: t.noSubstitutes }}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", backgroundColor: "#f9fafb", border: "1px solid #f3f4f6", borderRadius: 10 }}>
            <span aria-hidden style={{ fontSize: 14 }}>ℹ️</span>
            <span style={{ fontSize: 12, color: "#6b7280" }}>{t.fallbackNotice}</span>
          </div>
          <LineupListFallback
            homeSide={homeSide}
            awaySide={awaySide}
            homeTeamName={homeTeamName}
            awayTeamName={awayTeamName}
            homeTeamFlag={homeTeamFlag}
            awayTeamFlag={awayTeamFlag}
          />
        </div>
      )}
    </section>
  );
}
