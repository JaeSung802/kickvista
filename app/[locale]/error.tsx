"use client";

/**
 * Error boundary for /ko and /en pages without a closer one (community has its own). Shown when a page cannot be
 * rendered — e.g. a read failed for a reason other than "not found". No error text or stack; the digest is an opaque id
 * for the server log. "Try again" only runs when the user presses it.
 */
import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { StateBox, btnPrimary, btnSecondary } from "@/components/ui/kv";

export default function LocaleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const pathname = usePathname() ?? "";
  const isKo = !pathname.startsWith("/en");
  // p7: reset() alone only re-renders the client part, so a server-side failure stayed on screen after the data was
  // fixed. Ask the server again (refresh) and re-render the segment in one transition — still only on the user's click.
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const retry = () => startTransition(() => { router.refresh(); reset(); });
  return (
    <main className="min-h-[60vh] bg-gray-50" data-page-error="">
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="sr-only">{isKo ? "페이지 오류" : "Page error"}</h1>
        <StateBox kind="error" title={isKo ? "이 화면을 잠시 불러올 수 없습니다" : "This page is temporarily unavailable"}
          action={<>
            <button type="button" onClick={retry} disabled={pending} className={btnPrimary}>{pending ? (isKo ? "다시 불러오는 중…" : "Retrying…") : (isKo ? "다시 시도" : "Try again")}</button>
            <a href={`/${isKo ? "ko" : "en"}`} className={btnSecondary}>{isKo ? "홈으로" : "Home"}</a>
          </>}>
          {isKo ? "잠시 후 다시 시도해 주세요." : "Please try again in a moment."}
          {error.digest && <span className="mt-2 block font-mono text-[10px] opacity-60">ref {error.digest}</span>}
        </StateBox>
      </div>
    </main>
  );
}
