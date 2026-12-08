/**
 * "Could not load posts" — for a community block whose read failed (ListPostsResult.failed), shown in place of
 * that block only (the rest of the page keeps working). Never shown as "0 posts".
 * Retry is a plain link to the same page: it only runs when the user clicks it (no automatic or repeated requests).
 * No host, error text or code is shown here; the server log has a bounded line (lib/supabase/errors.ts).
 */
import { StateBox, btnSecondary } from "@/components/ui/kv";

export default function PostsLoadError({ isKo, retryHref, compact = true }: { isKo: boolean; retryHref: string; compact?: boolean }) {
  return (
    <div data-posts-state="error">
      <StateBox kind="error" compact={compact} title={isKo ? "게시글을 불러오지 못했습니다" : "Could not load posts"}
        action={<a href={retryHref} className={btnSecondary}>{isKo ? "다시 시도" : "Try again"}</a>}>
        {isKo ? "커뮤니티 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." : "The community service could not be reached. Please try again in a moment."}
      </StateBox>
    </div>
  );
}
