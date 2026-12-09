/**
 * 404 for /[locale]/match/[id] — the id is not a fixture id, or the API has no such fixture.
 * not-found.tsx gets no route params, so both languages are shown (NotFoundView).
 */
import NotFoundView from "@/components/common/NotFoundView";

export default function MatchNotFound() {
  return <NotFoundView ko="경기를 찾을 수 없습니다" en="Match not found" state="not-found"
    links={[{ ko: { href: "/ko/leagues", label: "리그별 경기" }, en: { href: "/en/leagues", label: "Matches by league" } }]} />;
}
