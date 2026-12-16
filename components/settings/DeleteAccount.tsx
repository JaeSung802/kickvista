"use client";

import { useState, useTransition } from "react";
import { deleteMyAccount, type DeleteAccountError } from "@/lib/account-actions";
import { createClient } from "@/lib/supabase/client";
import { NAV_USER_REFRESH_EVENT } from "@/components/layout/Navbar";
import { btnDanger, btnSecondary, inputCls } from "@/components/ui/kv";

const T = {
  ko: {
    title: "회원 탈퇴",
    open: "탈퇴 진행하기",
    cancel: "취소",
    intro: "탈퇴하면 계정을 되살릴 수 없습니다.",
    gone: "삭제되는 것: 계정과 프로필, 포인트·등급·출석 기록, 상점 아이템, 응원 투표와 좋아요",
    kept: "남는 것: 작성한 글과 댓글은 삭제되지 않고 작성자가 \"탈퇴한 회원\"으로 표시됩니다. 지우고 싶은 글이 있다면 탈퇴 전에 직접 삭제해 주세요.",
    word: "탈퇴",
    prompt: (w: string) => `확인을 위해 "${w}"를 입력해 주세요.`,
    submit: "탈퇴하기",
    deleting: "처리 중...",
    done: "탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.",
    home: "홈으로",
    err: {
      confirm: "확인 문구가 일치하지 않습니다.",
      unauthenticated: "로그인이 만료됐습니다. 다시 로그인한 뒤 시도해 주세요.",
      admin: "관리자 계정은 이 화면에서 탈퇴할 수 없습니다.",
      unavailable: "지금은 탈퇴를 처리할 수 없습니다. 잠시 후 다시 시도하거나 문의해 주세요.",
      failed: "탈퇴하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    } satisfies Record<DeleteAccountError, string>,
  },
  en: {
    title: "Delete account",
    open: "Delete my account",
    cancel: "Cancel",
    intro: "A deleted account cannot be restored.",
    gone: "Deleted: your account and profile, points, rank and check-in history, shop items, fan votes and likes",
    kept: "Kept: your posts and comments stay, shown as by \"Deleted user\". If you want any of them gone, delete them before you leave.",
    word: "DELETE",
    prompt: (w: string) => `Type "${w}" to confirm.`,
    submit: "Delete account",
    deleting: "Deleting...",
    done: "Your account has been deleted. Thanks for being part of KickVista.",
    home: "Go to home",
    err: {
      confirm: "The confirmation text does not match.",
      unauthenticated: "Your session has expired. Please sign in again and retry.",
      admin: "Admin accounts cannot be deleted here.",
      unavailable: "Account deletion is not available right now. Please try again later or contact us.",
      failed: "Could not delete your account. Please try again in a moment.",
    } satisfies Record<DeleteAccountError, string>,
  },
} as const;

export default function DeleteAccount({ locale }: { locale: "ko" | "en" }) {
  const t = T[locale];
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<DeleteAccountError | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const r = await deleteMyAccount(text);
      if (r.error) { setError(r.error); return; }
      await createClient().auth.signOut({ scope: "local" }).catch(() => {});
      window.dispatchEvent(new Event(NAV_USER_REFRESH_EVENT));
      setDone(true);
    });
  }

  return (
    <section className="card p-5 sm:p-7" aria-labelledby="settings-delete">
      <h2 id="settings-delete" className="text-[17px] font-bold tracking-tight text-gray-900">{t.title}</h2>

      {done ? (
        <div role="status" className="mt-3">
          <p className="text-sm text-gray-700">{t.done}</p>
          <a href={`/${locale}`} className={`${btnSecondary} mt-4`}>{t.home}</a>
        </div>
      ) : !open ? (
        <button type="button" onClick={() => setOpen(true)} className={`${btnDanger} mt-3`}>{t.open}</button>
      ) : (
        <div className="mt-3 space-y-3 text-sm leading-relaxed text-gray-700">
          <p className="font-semibold text-red-600">{t.intro}</p>
          <ul className="list-disc space-y-1 pl-5 break-keep">
            <li>{t.gone}</li>
            <li>{t.kept}</li>
          </ul>
          <label htmlFor="delete-confirm" className="block pt-1 font-semibold text-gray-900">{t.prompt(t.word)}</label>
          <input
            id="delete-confirm"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            disabled={pending}
            className={`${inputCls} max-w-xs`}
          />
          {error && <p role="alert" className="text-sm text-red-600">{t.err[error]}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={submit} disabled={pending || text.trim() !== t.word} className={btnDanger}>
              {pending ? t.deleting : t.submit}
            </button>
            <button type="button" onClick={() => { setOpen(false); setText(""); setError(null); }} disabled={pending} className={btnSecondary}>
              {t.cancel}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
