"use client";

import { use, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AuthShell, AuthField, AuthAlert, authLink, authSubmit } from "@/components/auth/AuthShell";

const labels = {
  ko: {
    title: "비밀번호를 잊으셨나요?",
    subtitle: "가입하신 이메일을 입력하시면 재설정 링크를 보내드립니다.",
    emailLabel: "이메일 주소",
    emailPlaceholder: "example@email.com",
    submit: "재설정 메일 보내기",
    working: "보내는 중…",
    errorRateLimited: "요청이 많습니다. 잠시 후 다시 시도해 주세요.",
    errorGeneric: "메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.",
    backToLogin: "로그인으로 돌아가기",
    successTitle: "메일을 확인해 주세요",
    successBody: "재설정 링크를 보낸 주소:",
    successNote: "메일함의 링크를 누르면 새 비밀번호를 설정할 수 있습니다.",
  },
  en: {
    title: "Forgot your password?",
    subtitle: "Enter your email and we'll send you a reset link.",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    submit: "Send reset link",
    working: "Sending…",
    errorRateLimited: "Too many attempts. Please wait a moment and try again.",
    errorGeneric: "Could not send the email. Please try again in a moment.",
    backToLogin: "Back to login",
    successTitle: "Check your inbox",
    successBody: "We sent a password reset link to:",
    successNote: "Click the link in the email to set a new password.",
  },
};

export default function ForgotPasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = use(params);
  const locale = (rawLocale === "en" ? "en" : "ko") as "ko" | "en";
  const t = labels[locale];

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successEmail, setSuccessEmail] = useState<string | null>(null);

  const supabase = createClient();
  const baseUrl = typeof window !== "undefined" ? window.location.origin : "";

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${baseUrl}/api/auth/callback?next=/${locale}/auth/update-password`,
    });

    if (resetError) {
      // No raw auth-server message (and nothing that says whether the address has an account).
      const code = (resetError as { code?: string }).code ?? "";
      setError(code.startsWith("over_") || resetError.status === 429 ? t.errorRateLimited : t.errorGeneric);
      setLoading(false);
    } else {
      setSuccessEmail(email);
    }
  }

  const back = <a href={`/${locale}/auth/login`} className={authLink}>{t.backToLogin}</a>;

  if (successEmail) {
    return (
      <AuthShell locale={locale} title={t.successTitle} footer={back}
        subtitle={<><p>{t.successBody} <strong className="break-all font-semibold text-gray-900">{successEmail}</strong></p><p className="mt-1">{t.successNote}</p></>} />
    );
  }

  return (
    <AuthShell locale={locale} title={t.title} subtitle={t.subtitle} footer={back}>
      {error && <AuthAlert>{error}</AuthAlert>}
      <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
        <AuthField locale={locale} label={t.emailLabel} type="email" name="email" autoComplete="email" required
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} />
        <button type="submit" disabled={loading} aria-busy={loading} className={authSubmit}>{loading ? t.working : t.submit}</button>
      </form>
    </AuthShell>
  );
}
