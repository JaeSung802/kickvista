import NotFoundView from "@/components/common/NotFoundView";

export default function PostNotFound() {
  return <NotFoundView icon="💬" ko="게시글을 찾을 수 없습니다" en="Post not found" state="post-not-found"
    links={[{ ko: { href: "/ko/community", label: "커뮤니티" }, en: { href: "/en/community", label: "Community" } }]} />;
}
