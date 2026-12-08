import NotFoundView from "@/components/common/NotFoundView";

export default function LeagueNotFound() {
  return <NotFoundView icon="🏆" ko="리그를 찾을 수 없습니다" en="League not found" state="league-not-found"
    links={[{ ko: { href: "/ko/leagues", label: "전체 리그" }, en: { href: "/en/leagues", label: "All leagues" } }]} />;
}
