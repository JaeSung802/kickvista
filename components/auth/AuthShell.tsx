"use client";

/** Shared frame and fields for sign-in, sign-up and the two password pages, so they look and behave the same. */
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { PitchLines } from "@/components/ui/PitchLines";
import { CoinIcon, CommentIcon, TrophyIcon } from "@/components/ui/icons";
import { btnPrimary, focusRing, inputCls } from "@/components/ui/kv";

type Locale = "ko" | "en";

export const authLink = `tap rounded font-semibold text-emerald-700 hover:text-emerald-800 ${focusRing}`;
export const authSubmit = `${btnPrimary} h-12 w-full rounded-xl text-[15px]`;

export function AuthShell({ locale, title, subtitle, children, footer }: { locale: Locale; title: string; subtitle?: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  const isKo = locale === "ko";
  return (
    <main className="min-h-[80vh] bg-gray-50 px-4 py-6 sm:px-6 sm:py-10 lg:py-16">
      <div className="card mx-auto grid max-w-md overflow-hidden rounded-3xl lg:max-w-5xl lg:grid-cols-2">
        <div className="scoreboard flex flex-col justify-between gap-12 px-6 py-5 sm:px-10 lg:min-h-[36rem] lg:py-12">
          <PitchLines className="text-white/[0.08]" />
          <p className="relative text-lg font-extrabold leading-snug tracking-tight lg:text-4xl lg:leading-tight">
            {isKo ? <>경기는 끝나도 <br className="hidden lg:block" />이야기는 계속됩니다</> : <>The match ends. <br className="hidden lg:block" />The talk goes on.</>}
          </p>
          <ul className="relative hidden flex-col gap-4 text-sm text-white/85 lg:flex">
            <li className="flex items-center gap-3"><CommentIcon className="h-5 w-5 text-emerald-300" />{isKo ? "커뮤니티에 글과 댓글 남기기" : "Post and comment in the community"}</li>
            <li className="flex items-center gap-3"><CoinIcon className="h-5 w-5" />{isKo ? "매일 출석하고 포인트 모으기" : "Check in daily and earn points"}</li>
            <li className="flex items-center gap-3"><TrophyIcon className="h-5 w-5 text-emerald-300" />{isKo ? "브론즈부터 레전드까지 등급 올리기" : "Climb from Bronze to Legend"}</li>
          </ul>
        </div>
        <div className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-12">
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 sm:text-[28px]">{title}</h1>
          {subtitle && <div className="mt-2 text-sm leading-relaxed text-gray-600">{subtitle}</div>}
          {children && <div className="mt-7 flex flex-col gap-5">{children}</div>}
          {footer && <div className="mt-7 flex flex-col gap-4 text-center text-sm text-gray-600">{footer}</div>}
        </div>
      </div>
    </main>
  );
}

export function AuthAlert({ kind = "error", children }: { kind?: "error" | "notice"; children: ReactNode }) {
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${kind === "error" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
      {children}
    </p>
  );
}

/** Labelled input; password fields get a show / hide button. `invalid` colours the field red. */
export function AuthField({ locale, label, action, hint, invalid, type, ...input }: { locale: Locale; label: string; action?: ReactNode; hint?: ReactNode; invalid?: boolean } & ComponentProps<"input">) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const isKo = locale === "ko";
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-gray-900">{label}</label>
        {action}
      </div>
      <div className="relative">
        {/* 16px text: iOS zooms the page into smaller inputs */}
        <input {...input} id={id} type={isPassword && shown ? "text" : type} aria-invalid={invalid || undefined} aria-describedby={hint ? `${id}-hint` : undefined}
          className={`${inputCls} h-12 rounded-xl text-base ${isPassword ? "pr-16" : ""} ${invalid ? "border-red-400 focus:border-red-400 focus:ring-red-100" : ""}`} />
        {isPassword && (
          <button type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown} aria-label={isKo ? "비밀번호 표시" : "Show password"}
            className={`absolute inset-y-1 right-1 rounded-lg px-3 text-xs font-semibold text-gray-500 hover:text-gray-900 ${focusRing}`}>
            {shown ? (isKo ? "숨기기" : "Hide") : (isKo ? "보기" : "Show")}
          </button>
        )}
      </div>
      {hint && <div id={`${id}-hint`} aria-live="polite" className="mt-1.5 text-xs leading-relaxed text-gray-500">{hint}</div>}
    </div>
  );
}

function strengthOf(pw: string): 0 | 1 | 2 | 3 {
  if (pw.length === 0) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score <= 1 ? 1 : score === 2 ? 2 : 3;
}

const STRENGTH = {
  1: { bars: 1, bar: "bg-red-400",     text: "text-red-600",     ko: "약함", en: "Weak" },
  2: { bars: 2, bar: "bg-amber-400",   text: "text-amber-700",   ko: "보통", en: "Fair" },
  3: { bars: 4, bar: "bg-emerald-500", text: "text-emerald-700", ko: "강함", en: "Strong" },
};

export function PasswordStrength({ password, locale }: { password: string; locale: Locale }) {
  const level = strengthOf(password);
  if (level === 0) return null;
  const s = STRENGTH[level];
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden="true" className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((b) => <span key={b} className={`h-1 flex-1 rounded-full ${b <= s.bars ? s.bar : "bg-gray-200"}`} />)}
      </span>
      <span className={`font-semibold ${s.text}`}><span className="sr-only">{locale === "ko" ? "비밀번호 강도 " : "Password strength: "}</span>{s[locale]}</span>
    </span>
  );
}
