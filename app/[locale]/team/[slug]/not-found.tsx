import NotFoundView from "@/components/common/NotFoundView";

export default function TeamNotFound() {
  return <NotFoundView icon="🛡️" ko="팀을 찾을 수 없습니다" en="Team not found" state="team-not-found"
    links={[{ ko: { href: "/ko/search", label: "팀 검색" }, en: { href: "/en/search", label: "Search teams" } }]} />;
}
