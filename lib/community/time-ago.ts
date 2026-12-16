/** "3분 전" / "3m ago" … relative to now; older than a week shows the KST date. */
export function timeAgo(iso: string, isKo: boolean): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60)     return isKo ? "방금 전" : "just now";
  if (diff < 3600)   return isKo ? `${Math.floor(diff / 60)}분 전` : `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400)  return isKo ? `${Math.floor(diff / 3600)}시간 전` : `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return isKo ? `${Math.floor(diff / 86400)}일 전` : `${Math.floor(diff / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(isKo ? "ko-KR" : "en-GB", { timeZone: "Asia/Seoul", month: "short", day: "numeric" });
}
