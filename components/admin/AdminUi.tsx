/**
 * Shared pieces for the moderation lists (admin posts / comments), on the KickVista standard (components/ui/kv.tsx).
 * Server-safe. Tables become stacked cards below md so nothing is clipped on phones.
 */
import type { ReactNode } from "react";
import { StateBox, focusRing, inputCls } from "@/components/ui/kv";

export function AdminListHeader({ title, count, children }: { title: string; count: number | null; children?: ReactNode }) {
  return (
    <div data-admin-header="" className="border-b border-gray-200 bg-white py-6">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center gap-2.5">
          <span aria-hidden="true" className="h-6 w-1 shrink-0 rounded-full bg-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">{title}</h1>
          {/* No count when the list could not be read: a failure is not "0". */}
          {count !== null && <span className="text-sm text-gray-500" data-admin-count="">({count.toLocaleString()})</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

export const adminInput = `${inputCls} sm:w-60`;
export const adminSelect = "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200";

const RESULT_TEXT: Record<string, { ko: string; en: string }> = {
  "delete-ok": { ko: "삭제했습니다.", en: "Deleted." },
  "hide-ok": { ko: "숨겼습니다.", en: "Hidden." },
  "restore-ok": { ko: "복원했습니다.", en: "Restored." },
  "delete-fail": { ko: "삭제하지 못했습니다. 권한이나 대상 상태를 확인한 뒤 다시 시도해 주세요.", en: "Could not delete. Check the permission or the item's state and try again." },
  "hide-fail": { ko: "숨기지 못했습니다. 다시 시도해 주세요.", en: "Could not hide. Please try again." },
  "restore-fail": { ko: "복원하지 못했습니다. 다시 시도해 주세요.", en: "Could not restore. Please try again." },
  "role-ok": { ko: "역할을 변경했습니다.", en: "Role updated." },
  "role-fail": { ko: "역할을 변경하지 못했습니다. 다시 시도해 주세요.", en: "Could not change the role. Please try again." },
  "ban-ok": { ko: "차단했습니다.", en: "User banned." },
  "ban-fail": { ko: "차단하지 못했습니다. 다시 시도해 주세요.", en: "Could not ban the user. Please try again." },
  "unban-ok": { ko: "차단을 해제했습니다.", en: "Ban lifted." },
  "unban-fail": { ko: "차단을 해제하지 못했습니다. 다시 시도해 주세요.", en: "Could not lift the ban. Please try again." },
  "resend-ok": { ko: "인증 메일 재발송을 요청했습니다.", en: "Verification email requested." },
  "resend-already": { ko: "이미 인증된 계정이라 보내지 않았습니다.", en: "Already verified — nothing was sent." },
  "resend-fail": { ko: "인증 메일을 보내지 못했습니다. 다시 시도해 주세요.", en: "Could not send the verification email. Please try again." },
};

/** Result of the last moderation action (from ?result=…, set by lib/admin/actions.ts). Unknown values show nothing. */
export function ResultBanner({ result, isKo }: { result: string | undefined; isKo: boolean }) {
  const r = result ? RESULT_TEXT[result] : undefined;
  if (!r) return null;
  const ok = result!.endsWith("-ok") || result === "resend-already";
  return (
    <div role={ok ? "status" : "alert"} data-admin-result={result}
      className={`mb-4 rounded-lg border px-4 py-2.5 text-sm ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>
      {isKo ? r.ko : r.en}
    </div>
  );
}

export function StatusBadge({ kind, isKo }: { kind: "deleted" | "hidden" | "visible"; isKo: boolean }) {
  const m = {
    deleted: { cls: "border-red-200 bg-red-50 text-red-600", ko: "삭제됨", en: "Deleted" },
    hidden: { cls: "border-amber-200 bg-amber-50 text-amber-700", ko: "숨김", en: "Hidden" },
    visible: { cls: "border-emerald-200 bg-emerald-50 text-emerald-700", ko: "공개", en: "Visible" },
  }[kind];
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${m.cls}`}>{isKo ? m.ko : m.en}</span>;
}

/** One moderation form. `back` = the current list URL (validated again on the server). */
export function ModForm({ action, back, label, tone, reason, isKo }: {
  action: (formData: FormData) => void | Promise<void>; back: string; label: string; tone: "ok" | "warn" | "danger"; reason?: boolean; isKo: boolean;
}) {
  const btn = { ok: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100", warn: "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100", danger: "border-red-200 bg-red-50 text-red-600 hover:bg-red-100" }[tone];
  return (
    <form action={action} className="flex gap-1.5">
      <input type="hidden" name="back" value={back} />
      {reason && (
        <input name="reason" maxLength={200} aria-label={isKo ? `${label} 사유(선택)` : `${label} reason (optional)`} placeholder={isKo ? "사유 (선택)" : "Reason (opt.)"}
          className="min-w-0 flex-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200" />
      )}
      <button type="submit" className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold ${btn} ${focusRing}`}>{label}</button>
    </form>
  );
}

/** Numbered pager with properly encoded links (search text with spaces or "&" keeps working). */
export function AdminPager({ page, totalPages, hrefFor, isKo }: { page: number; totalPages: number; hrefFor: (p: number) => string; isKo: boolean }) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2);
  return (
    <nav aria-label={isKo ? "페이지 이동" : "Pagination"} className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
      {pages.map((p, i) => (
        <span key={p} className="contents">
          {i > 0 && p - pages[i - 1] > 1 && <span aria-hidden="true" className="px-1 text-gray-400">…</span>}
          <a href={hrefFor(p)} aria-current={p === page ? "page" : undefined}
            className={`inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-sm ${focusRing} ${p === page ? "border-emerald-600 bg-emerald-600 font-bold text-white" : "border-gray-200 bg-white text-gray-600 hover:border-emerald-300"}`}>{p}</a>
        </span>
      ))}
    </nav>
  );
}

export function AdminLoadError({ isKo, retryHref }: { isKo: boolean; retryHref: string }) {
  return (
    <StateBox kind="error" title={isKo ? "목록을 불러오지 못했습니다" : "Could not load the list"}
      action={<a href={retryHref} className={`rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 ${focusRing}`}>{isKo ? "다시 시도" : "Try again"}</a>}>
      {isKo ? "잠시 후 다시 시도해 주세요. 처리 건수는 조회에 성공했을 때만 표시됩니다." : "Please try again in a moment. Counts are shown only after a successful load."}
    </StateBox>
  );
}
