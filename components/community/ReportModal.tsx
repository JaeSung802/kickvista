"use client";

/**
 * Report a post or comment. p7: rebuilt in the light kv style (was the old dark theme, 467 lines of inline styles)
 * with dialog semantics — role="dialog", Escape / backdrop closes (not while submitting), focus moves into the dialog
 * and back to the trigger. States and wording unchanged: not signed in → login, success, already reported,
 * own content, failure (retry).
 */
import { useEffect, useId, useRef, useState } from "react";
import {
  createPostReport,
  createCommentReport,
  type CreateReportResult,
  type ReportReason,
} from "@/lib/community/reportActions";
import { btnPrimary, btnSecondary, focusRing, inputCls } from "@/components/ui/kv";

interface ReportModalProps {
  type: "post" | "comment";
  targetId: string;
  locale: "ko" | "en";
  isLoggedIn: boolean;
  loginHref: string;
  /** "button" = bordered button (post actions row), "text" = small text link (comments) */
  trigger?: "button" | "text";
}

type ModalState = "idle" | "open" | "submitting" | "success" | "already" | "own" | "error";

const REASONS: { value: ReportReason; en: string; ko: string }[] = [
  { value: "spam",           en: "Spam",                  ko: "스팸" },
  { value: "harassment",     en: "Harassment / Bullying",  ko: "괴롭힘 / 따돌림" },
  { value: "misinformation", en: "Misinformation",         ko: "허위 정보" },
  { value: "hate_speech",    en: "Hate Speech",            ko: "혐오 발언" },
  { value: "illegal",        en: "Illegal Content",        ko: "불법 콘텐츠" },
  { value: "other",          en: "Other",                  ko: "기타" },
];

const btnReport = `inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

export default function ReportModal({ type, targetId, locale, isLoggedIn, loginHref, trigger = "text" }: ReportModalProps) {
  const isKo = locale === "ko";
  const [modalState, setModalState] = useState<ModalState>("idle");
  const [reason, setReason] = useState<ReportReason>("spam");
  const [details, setDetails] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const open = modalState !== "idle";
  const submitting = modalState === "submitting";

  function openModal() {
    if (!isLoggedIn) {
      window.location.href = loginHref;
      return;
    }
    setModalState("open");
  }

  function closeModal() {
    if (submitting) return;
    setModalState("idle");
    setReason("spam");
    setDetails("");
    triggerRef.current?.focus();
  }

  // Focus into the dialog when it opens / its content changes; Escape closes.
  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { closeModal(); return; }
      if (e.key !== "Tab" || !dialogRef.current) return;
      // keep Tab / Shift+Tab inside the dialog (aria-modal)
      const f = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href]')]
        .filter((el) => !(el instanceof HTMLInputElement && el.type === "radio" && !el.checked));
      if (f.length === 0) return;
      const first = f[0], last = f[f.length - 1], active = document.activeElement;
      if (!dialogRef.current.contains(active)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, modalState === "success" || modalState === "already" || modalState === "own" || modalState === "error", submitting]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setModalState("submitting");

    let result: CreateReportResult;
    try {
      result =
        type === "post"
          ? await createPostReport(targetId, reason, details.trim() || null)
          : await createCommentReport(targetId, reason, details.trim() || null);
    } catch {
      setModalState("error");
      return;
    }

    if (result.error === "unauthenticated") { window.location.href = loginHref; return; }
    if (result.error === "already_reported") { setModalState("already"); return; }
    if (result.error === "own_content") { setModalState("own"); return; }
    if (result.error) { setModalState("error"); return; }
    setModalState("success");
  }

  const title = isKo ? (type === "post" ? "게시글 신고" : "댓글 신고") : (type === "post" ? "Report Post" : "Report Comment");
  const message = (icon: string, head: string, body: string, actions: React.ReactNode) => (
    <div className="py-4 text-center">
      <div className="mb-3 text-3xl" aria-hidden="true">{icon}</div>
      <p className="mb-1 text-[15px] font-bold text-gray-900">{head}</p>
      <p className="mb-5 text-sm text-gray-500">{body}</p>
      <div className="flex justify-center gap-2">{actions}</div>
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openModal}
        title={isKo ? "신고" : "Report"}
        data-report-button={type}
        className={trigger === "button"
          ? `inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-[13px] font-semibold text-gray-600 transition-colors hover:border-red-200 hover:text-red-600 ${focusRing}`
          : `inline-flex items-center gap-1 rounded text-xs text-gray-400 transition-colors hover:text-red-600 ${focusRing}`}
      >
        <span aria-hidden="true">⚑</span>{isKo ? "신고" : "Report"}
      </button>

      {open && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-report-dialog={modalState}
            className="w-full max-w-[440px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h3 id={titleId} className="flex items-center gap-2 text-[15px] font-bold text-gray-900">
                <span className="text-red-600" aria-hidden="true">⚑</span>{title}
              </h3>
              <button type="button" onClick={closeModal} disabled={submitting} aria-label={isKo ? "닫기" : "Close"}
                className={`rounded p-1 text-lg leading-none text-gray-400 hover:text-gray-700 disabled:opacity-50 ${focusRing}`}>×</button>
            </div>

            <div className="p-5">
              {modalState === "success" && message("✅",
                isKo ? "신고가 접수되었습니다" : "Report submitted",
                isKo ? "검토 후 적절한 조치가 이루어집니다." : "Our moderation team will review this report.",
                <button type="button" data-autofocus onClick={closeModal} className={btnPrimary}>{isKo ? "확인" : "Done"}</button>)}

              {(modalState === "already" || modalState === "own") && message("ℹ️",
                modalState === "own" ? (isKo ? "본인 콘텐츠는 신고할 수 없습니다" : "You can't report your own content") : (isKo ? "이미 신고한 콘텐츠입니다" : "Already reported"),
                modalState === "own" ? (isKo ? "직접 작성한 게시글과 댓글은 신고 대상이 아닙니다." : "You can't report posts or comments you wrote.") : (isKo ? "이 콘텐츠는 이미 신고하셨습니다." : "You have already reported this content."),
                <button type="button" data-autofocus onClick={closeModal} className={btnSecondary}>{isKo ? "닫기" : "Close"}</button>)}

              {modalState === "error" && (
                <div role="alert">
                  {message("⚠️", isKo ? "신고에 실패했습니다" : "Report failed", isKo ? "잠시 후 다시 시도해 주세요." : "Please try again in a moment.",
                    <>
                      <button type="button" data-autofocus onClick={() => setModalState("open")} className={btnPrimary}>{isKo ? "다시 시도" : "Try Again"}</button>
                      <button type="button" onClick={closeModal} className={btnSecondary}>{isKo ? "취소" : "Cancel"}</button>
                    </>)}
                </div>
              )}

              {(modalState === "open" || submitting) && (
                <form onSubmit={handleSubmit}>
                  <fieldset className="mb-4" disabled={submitting}>
                    <legend className="mb-2 text-xs font-bold text-gray-500">{isKo ? "신고 사유" : "Reason"}</legend>
                    <div className="flex flex-col gap-1.5">
                      {REASONS.map((r, i) => (
                        <label key={r.value} className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                          reason === r.value ? "border-red-200 bg-red-50 text-gray-900" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}>
                          <input type="radio" name="report-reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)}
                            {...(i === 0 ? { "data-autofocus": true } : {})} className="accent-red-600" />
                          {isKo ? r.ko : r.en}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mb-4">
                    <label htmlFor={`${titleId}-details`} className="mb-2 block text-xs font-bold text-gray-500">{isKo ? "추가 설명 (선택)" : "Additional Details (optional)"}</label>
                    <textarea id={`${titleId}-details`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={3} disabled={submitting}
                      className={`${inputCls} resize-y`} />
                    <div className="mt-1 text-right text-[11px] text-gray-400">{details.length}/500</div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={closeModal} disabled={submitting} className={btnSecondary}>{isKo ? "취소" : "Cancel"}</button>
                    <button type="submit" disabled={submitting} className={btnReport} data-report-submit="">
                      {submitting ? (isKo ? "제출 중..." : "Submitting...") : (isKo ? "신고 제출" : "Submit Report")}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
