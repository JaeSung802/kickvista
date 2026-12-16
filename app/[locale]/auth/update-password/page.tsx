"use client";

import { use, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AuthShell, AuthField, AuthAlert, PasswordStrength, authSubmit } from "@/components/auth/AuthShell";

const labels = {
  ko: {
    title: "새 비밀번호 설정",
    subtitle: "사용할 새 비밀번호를 입력해주세요.",
    passwordLabel: "새 비밀번호",
    passwordPlaceholder: "8자 이상 입력하세요",
    confirmLabel: "비밀번호 확인",
    confirmPlaceholder: "비밀번호를 다시 입력하세요",
    submit: "비밀번호 변경",
    working: "변경하는 중…",
    errorShort: "비밀번호는 8자 이상이어야 합니다.",
    errorMatch: "비밀번호가 일치하지 않습니다.",
    errorSession: "세션이 만료되었습니다. 비밀번호 재설정을 다시 요청해주세요.",
    errorGeneric: "비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    errorSamePassword: "이전과 다른 비밀번호를 입력해 주세요.",
    noSessionTitle: "재설정 링크가 필요합니다",
    noSessionBody: "이메일로 받은 재설정 링크로 들어오거나, 링크가 만료됐다면 다시 요청해 주세요.",
    requestAgain: "재설정 메일 다시 받기",
    successTitle: "비밀번호를 변경했습니다",
    successNote: "새 비밀번호로 로그인해주세요.",
    toLogin: "로그인하기",
    backToReset: "비밀번호 재설정 페이지로",
  },
  en: {
    title: "Set new password",
    subtitle: "Enter the new password you'd like to use.",
    passwordLabel: "New password",
    passwordPlaceholder: "At least 8 characters",
    confirmLabel: "Confirm password",
    confirmPlaceholder: "Re-enter your new password",
    submit: "Update password",
    working: "Updating…",
    errorShort: "Password must be at least 8 characters.",
    errorMatch: "Passwords do not match.",
    errorSession: "Session expired. Please request a new password reset link.",
    errorGeneric: "Could not update the password. Please try again in a moment.",
    errorSamePassword: "Please choose a password different from the old one.",
    noSessionTitle: "A reset link is needed",
    noSessionBody: "Open the reset link from your email, or request a new one if it has expired.",
    requestAgain: "Send a new reset link",
    successTitle: "Password updated",
    successNote: "You can now sign in with your new password.",
    toLogin: "Sign in",
    backToReset: "Request new reset link",
  },
};

export default function UpdatePasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = use(params);
  const locale = (rawLocale === "en" ? "en" : "ko") as "ko" | "en";
  const t = labels[locale];

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const supabase = createClient();

  // Only a recovery session (set by /api/auth/callback from the email link) can change the password.
  // Without one, say so up front instead of showing a form that can only fail.
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    createClient().auth.getSession().then(
      ({ data }) => { if (alive) setHasSession(Boolean(data.session)); },
      () => { if (alive) setHasSession(false); },
    );
    return () => { alive = false; };
  }, []);

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError(t.errorShort);
      return;
    }
    if (password !== confirm) {
      setError(t.errorMatch);
      return;
    }

    setLoading(true);

    const { error: updateError } = await supabase.auth.updateUser({ password });

    if (updateError) {
      // Session expired or invalid recovery link
      const isSessionError =
        updateError.message.toLowerCase().includes("session") ||
        updateError.message.toLowerCase().includes("expired") ||
        updateError.status === 403;
      const same = (updateError as { code?: string }).code === "same_password";
      setError(isSessionError ? t.errorSession : same ? t.errorSamePassword : t.errorGeneric);
      setLoading(false);
    } else {
      setSuccess(true);
    }
  }

  // No recovery session → explain and link to a new reset email (no form that can only fail).
  if (!success && hasSession === false) {
    return (
      <div role="status" data-state="no-session">
        <AuthShell locale={locale} title={t.noSessionTitle} subtitle={t.noSessionBody}>
          <a href={`/${locale}/auth/forgot-password`} className={authSubmit}>{t.requestAgain}</a>
        </AuthShell>
      </div>
    );
  }

  if (success) {
    return (
      <AuthShell locale={locale} title={t.successTitle} subtitle={t.successNote}>
        <a href={`/${locale}/auth/login`} className={authSubmit}>{t.toLogin}</a>
      </AuthShell>
    );
  }

  return (
    <AuthShell locale={locale} title={t.title} subtitle={t.subtitle}>
      {error && (
        <AuthAlert>
          {error}
          {error === t.errorSession && <> <a href={`/${locale}/auth/forgot-password`} className="font-semibold underline">{t.backToReset}</a></>}
        </AuthAlert>
      )}
      <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
        <AuthField locale={locale} label={t.passwordLabel} type="password" name="password" autoComplete="new-password" required
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.passwordPlaceholder}
          hint={password && <PasswordStrength password={password} locale={locale} />} />
        <AuthField locale={locale} label={t.confirmLabel} type="password" name="confirm" autoComplete="new-password" required
          value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t.confirmPlaceholder} />
        <button type="submit" disabled={loading || hasSession !== true} aria-busy={loading} className={authSubmit}>{loading ? t.working : t.submit}</button>
      </form>
    </AuthShell>
  );
}
