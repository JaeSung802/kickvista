/**
 * Shared pieces for the moderation lists (admin posts / comments), on the KickVista standard (components/ui/kv.tsx).
 * Server-safe. Tables become stacked cards below md so nothing is clipped on phones.
 */
import type { ReactNode } from "react";
import { StateBox, focusRing, inputCls } from "@/components/ui/kv";

export function AdminListHeader({ title, count, children }: { title: string; count: number | null; children?: ReactNode }) {
  return (
    <div data-admin-header="" className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <h1 className="mb-4 text-2xl font-extrabold tracking-tight text-gray-900">
        {title}
        {/* No count when the list could not be read: a failure is not "0". */}
        {count !== null && <span className="ml-2 text-base font-semibold tabular-nums text-gray-500" data-admin-count="">{count.toLocaleString()}</span>}
      </h1>
      {children}
    </div>
  );
}

/** Filter chips (each one is a URL, same look as the community categories). */
export function AdminChips({ label, items }: { label: string; items: { href: string; label: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }}>
      {items.map((i) => (
        <a key={i.href} href={i.href} aria-current={i.active ? "page" : undefined}
          className={`tap shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${focusRing} ${
            i.active ? "bg-brand-navy text-white" : "bg-white text-gray-600 ring-1 ring-inset ring-gray-200 hover:text-gray-900 hover:ring-gray-300"}`}>{i.label}</a>
      ))}
    </nav>
  );
}

/** List row: one wrapped line of details under the title on phones, a grid from md up. Title and actions take `w-full`. */
export const adminRow = "flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 sm:px-5";
export const adminHead = "hidden border-b border-gray-100 px-4 py-3 text-xs font-semibold text-gray-500 sm:px-5";
export const adminBadge = "inline-flex whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] font-bold leading-none";
export const adminBtn = `inline-flex h-[38px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold transition-colors hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

export const adminInput = `${inputCls} sm:w-60`;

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
    deleted: { cls: "bg-red-50 text-red-700", ko: "삭제됨", en: "Deleted" },
    hidden: { cls: "bg-amber-50 text-amber-800", ko: "숨김", en: "Hidden" },
    visible: { cls: "bg-emerald-50 text-emerald-700", ko: "공개", en: "Visible" },
  }[kind];
  return <span className={`${adminBadge} ${m.cls}`}>{isKo ? m.ko : m.en}</span>;
}

type FormAction = (formData: FormData) => void | Promise<void>;
const TONE = { ok: "text-emerald-700", warn: "text-amber-800", danger: "text-red-600" };

/**
 * One moderation form: one button per action, and one optional reason shared by them. Enter in the reason field uses
 * the first button, so the mildest action goes first. `back` = the current list URL (validated again on the server).
 */
export function ModForm({ actions, back, reason, isKo }: {
  actions: { action: FormAction; label: string; tone: keyof typeof TONE }[]; back: string; reason?: boolean; isKo: boolean;
}) {
  return (
    <form className={`flex gap-1.5 ${reason ? "w-full" : ""}`}>
      <input type="hidden" name="back" value={back} />
      {reason && (
        <input name="reason" maxLength={200} aria-label={isKo ? "처리 사유(선택)" : "Reason (optional)"} placeholder={isKo ? "사유 (선택)" : "Reason (opt.)"}
          className="w-0 min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-2.5 h-[38px] text-xs text-gray-900 placeholder:text-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200" />
      )}
      {actions.map((a) => <button key={a.label} type="submit" formAction={a.action} className={`${adminBtn} ${TONE[a.tone]}`}>{a.label}</button>)}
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
