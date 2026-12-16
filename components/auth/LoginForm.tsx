"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ensureMyProfile } from "@/lib/auth-actions";
import { AuthShell, AuthField, AuthAlert, authLink, authSubmit } from "@/components/auth/AuthShell";

export type LoginNotice = "link_invalid" | "server_error";

const labels = {
  en: {
    title: "Sign in",
    subtitle: "Sign in to your KickVista account",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter your password",
    forgotPassword: "Forgot password?",
    signIn: "Sign in",
    working: "Signing in…",
    noAccount: "Don't have an account?",
    signUpLink: "Create account",
    terms: "By signing in, you agree to our",
    termsLink: "Terms of Service",
    and: "and",
    privacyLink: "Privacy Policy",
    errors: {
      invalid_credentials: "Invalid email or password.",
      email_not_confirmed: "Your email isn't confirmed yet. Open the confirmation link we sent you, then sign in.",
      user_banned: "This account can't sign in right now.",
      rate_limited: "Too many attempts. Please wait a moment and try again.",
      session_not_saved: "You were signed in, but this browser didn't keep the session. Allow cookies for this site and try again.",
      failed: "Sign-in failed. Please try again in a moment.",
    },
    notices: {
      link_invalid: "The confirmation link couldn't be completed in this browser. Your email may already be confirmed — try signing in with your email and password.",
      server_error: "Something went wrong while confirming. Try signing in with your email and password.",
    } satisfies Record<LoginNotice, string>,
  },
  ko: {
    title: "로그인",
    subtitle: "KickVista 계정으로 로그인하세요",
    emailLabel: "이메일 주소",
    emailPlaceholder: "example@email.com",
    passwordLabel: "비밀번호",
    passwordPlaceholder: "비밀번호를 입력하세요",
    forgotPassword: "비밀번호를 잊으셨나요?",
    signIn: "로그인",
    working: "로그인하는 중…",
    noAccount: "계정이 없으신가요?",
    signUpLink: "회원가입",
    terms: "로그인 시",
    termsLink: "이용약관",
    and: "및",
    privacyLink: "개인정보처리방침",
    errors: {
      invalid_credentials: "이메일 또는 비밀번호가 올바르지 않습니다.",
      email_not_confirmed: "이메일 인증이 아직 완료되지 않았습니다. 받은 메일의 인증 링크를 연 뒤 로그인해 주세요.",
      user_banned: "이 계정은 현재 로그인할 수 없습니다.",
      rate_limited: "요청이 많습니다. 잠시 후 다시 시도해 주세요.",
      session_not_saved: "로그인은 되었지만 이 브라우저에 로그인 상태가 저장되지 않았습니다. 이 사이트의 쿠키를 허용한 뒤 다시 시도해 주세요.",
      failed: "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
    },
    notices: {
      link_invalid: "이 브라우저에서 인증 링크를 처리하지 못했습니다. 이메일 인증은 이미 완료되었을 수 있으니 이메일과 비밀번호로 로그인해 보세요.",
      server_error: "인증 처리 중 문제가 발생했습니다. 이메일과 비밀번호로 로그인해 보세요.",
    } satisfies Record<LoginNotice, string>,
  },
};

type LoginError = keyof (typeof labels)["ko"]["errors"];

/** Supabase Auth error → message key (the raw message is never shown). */
function loginErrorKey(err: { code?: string; status?: number }): LoginError {
  if (err.code === "invalid_credentials") return "invalid_credentials";
  if (err.code === "email_not_confirmed") return "email_not_confirmed";
  if (err.code === "user_banned") return "user_banned";
  if (err.code === "over_request_rate_limit" || err.status === 429) return "rate_limited";
  return "failed";
}

export default function LoginForm({ locale, notice }: { locale: "ko" | "en"; notice?: LoginNotice | null }) {
  const t = labels[locale];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const supabase = createClient();

  async function handleEmailSignIn(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setLoading(true);
    setError(null);

    const fail = (key: LoginError) => {
      setError(t.errors[key]);
      setLoading(false);
      busyRef.current = false;
    };

    let signInError: { code?: string; status?: number } | null = null;
    try {
      ({ error: signInError } = await supabase.auth.signInWithPassword({ email, password }));
    } catch {
      return fail("failed");
    }
    if (signInError) return fail(loginErrorKey(signInError));

    // The server must see the new session (cookies) before we leave this page;
    // this also creates a missing profile row.
    let profile: Awaited<ReturnType<typeof ensureMyProfile>> | "unreachable";
    try {
      profile = await ensureMyProfile();
    } catch {
      profile = "unreachable";
    }
    if (profile === "unauthenticated") {
      await supabase.auth.signOut().catch(() => {});
      return fail("session_not_saved");
    }
    window.location.href = `/${locale}`;
  }

  return (
    <AuthShell locale={locale} title={t.title} subtitle={t.subtitle} footer={<>
      <p>{t.noAccount} <a href={`/${locale}/auth/signup`} className={authLink}>{t.signUpLink}</a></p>
      <p className="text-xs leading-relaxed text-gray-500">
        {t.terms}{" "}
        <a href={`/${locale}/terms`} className="underline hover:text-gray-800">{t.termsLink}</a>{" "}
        {t.and}{" "}
        <a href={`/${locale}/privacy`} className="underline hover:text-gray-800">{t.privacyLink}</a>
        {locale === "ko" ? "에 동의하게 됩니다." : "."}
      </p>
    </>}>
      {/* Notice from the confirmation-link callback */}
      {notice && !error && <AuthAlert kind="notice">{t.notices[notice]}</AuthAlert>}
      {error && <AuthAlert>{error}</AuthAlert>}

      <form className="flex flex-col gap-5" onSubmit={handleEmailSignIn}>
        <AuthField locale={locale} label={t.emailLabel} type="email" name="email" autoComplete="email" required
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} />
        <AuthField locale={locale} label={t.passwordLabel} type="password" name="password" autoComplete="current-password" required
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.passwordPlaceholder}
          action={<a href={`/${locale}/auth/forgot-password`} className={`text-xs ${authLink}`}>{t.forgotPassword}</a>} />
        <button type="submit" disabled={loading} aria-busy={loading} className={authSubmit}>{loading ? t.working : t.signIn}</button>
      </form>
    </AuthShell>
  );
}
