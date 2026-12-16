"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { AuthShell, AuthField, AuthAlert, PasswordStrength, authLink, authSubmit } from "@/components/auth/AuthShell";

const labels = {
  en: {
    title: "Create your account",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    passwordLabel: "Password",
    passwordPlaceholder: "At least 8 characters",
    nicknameLabel: "Nickname",
    nicknamePlaceholder: "e.g. footballfan_2026",
    nicknameHint: "This is how others will see you. 3–20 characters.",
    createAccount: "Create account",
    working: "Creating account…",
    alreadyAccount: "Already have an account?",
    signInLink: "Sign in",
    errorNickname: "Nickname must be 3–20 characters.",
    errorPasswordShort: "Password must be at least 8 characters.",
    errorNicknameTaken: "This nickname is already taken.",
    errorRegistered: "This email is already registered. Sign in or reset your password.",
    errorWeakPassword: "Choose a stronger password (at least 8 characters, mixing letters and numbers).",
    errorRateLimited: "Too many attempts. Please wait a moment and try again.",
    errorGeneric: "Could not create the account. Please try again in a moment.",
    nicknameChecking: "Checking…",
    nicknameAvailable: "This nickname is available.",
    nicknameTaken: "This nickname is already taken.",
    successTitle: "Check your inbox",
    successBody: "We sent a confirmation link to",
    successNote: "Click the link in the email to complete your registration.",
    backToLogin: "Back to login",
  },
  ko: {
    title: "회원가입",
    emailLabel: "이메일 주소",
    emailPlaceholder: "example@email.com",
    passwordLabel: "비밀번호",
    passwordPlaceholder: "8자 이상 입력하세요",
    nicknameLabel: "닉네임",
    nicknamePlaceholder: "예: 축구왕_2026",
    nicknameHint: "커뮤니티에 표시되는 이름입니다. 3~20자.",
    createAccount: "가입하기",
    working: "가입하는 중…",
    alreadyAccount: "이미 회원이신가요?",
    signInLink: "로그인하기",
    errorNickname: "닉네임은 3~20자여야 합니다.",
    errorPasswordShort: "비밀번호는 8자 이상이어야 합니다.",
    errorNicknameTaken: "이미 사용 중인 닉네임입니다.",
    errorRegistered: "이미 가입된 이메일입니다. 로그인하거나 비밀번호를 재설정해 주세요.",
    errorWeakPassword: "더 안전한 비밀번호를 사용해 주세요(8자 이상, 영문·숫자 조합).",
    errorRateLimited: "요청이 많습니다. 잠시 후 다시 시도해 주세요.",
    errorGeneric: "가입하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    nicknameChecking: "확인 중…",
    nicknameAvailable: "사용 가능한 닉네임입니다.",
    nicknameTaken: "이미 사용 중입니다.",
    successTitle: "인증 메일을 보냈습니다",
    successBody: "인증 링크를 보낸 주소:",
    successNote: "메일함의 링크를 누르면 가입이 완료됩니다.",
    backToLogin: "로그인 화면으로",
  },
};

export default function SignupForm({ locale }: { locale: "ko" | "en" }) {
  const t = labels[locale];

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successEmail, setSuccessEmail] = useState<string | null>(null);

  // "idle" | "checking" | "available" | "taken"
  const [nicknameStatus, setNicknameStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const supabase = createClient();
  const baseUrl = typeof window !== "undefined" ? window.location.origin : "";

  // Debounced nickname duplicate check
  useEffect(() => {
    const trimmed = nickname.trim();
    if (trimmed.length < 3 || trimmed.length > 20) {
      setNicknameStatus("idle");
      return;
    }

    setNicknameStatus("checking");
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id")
        .eq("nickname", trimmed)
        .maybeSingle();
      setNicknameStatus(data ? "taken" : "available");
    }, 500);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [nickname]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleEmailSignUp(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (nickname.trim().length < 3 || nickname.trim().length > 20) {
      setError(t.errorNickname);
      return;
    }
    if (nicknameStatus === "taken") {
      setError(t.errorNicknameTaken);
      return;
    }
    if (password.length < 8) {
      setError(t.errorPasswordShort);
      return;
    }

    setLoading(true);

    // Final duplicate guard (in case debounce hasn't resolved yet)
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("nickname", nickname.trim())
      .maybeSingle();
    if (existing) {
      setError(t.errorNicknameTaken);
      setLoading(false);
      setNicknameStatus("taken");
      return;
    }

    const { error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${baseUrl}/api/auth/callback?next=/${locale}`,
        data: {
          nickname: nickname.trim(),
        },
      },
    });

    if (signUpError) {
      // Never show the auth server's own message (English, internal wording): map to what the user can do.
      const code = (signUpError as { code?: string }).code ?? "";
      const msg = signUpError.message.toLowerCase();
      setError(
        code === "user_already_exists" || code === "email_exists" || msg.includes("already registered") ? t.errorRegistered
        : code === "weak_password" || msg.includes("password should") ? t.errorWeakPassword
        : code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || signUpError.status === 429 ? t.errorRateLimited
        : t.errorGeneric,
      );
      setLoading(false);
    } else {
      setSuccessEmail(email);
    }
  }

  if (successEmail) {
    return (
      <AuthShell locale={locale} title={t.successTitle}
        subtitle={<><p>{t.successBody} <strong className="break-all font-semibold text-gray-900">{successEmail}</strong></p><p className="mt-1">{t.successNote}</p></>}
        footer={<a href={`/${locale}/auth/login`} className={authLink}>{t.backToLogin}</a>} />
    );
  }

  return (
    <AuthShell locale={locale} title={t.title} footer={<p>{t.alreadyAccount} <a href={`/${locale}/auth/login`} className={authLink}>{t.signInLink}</a></p>}>
      {error && <AuthAlert>{error}</AuthAlert>}
      <form className="flex flex-col gap-5" onSubmit={handleEmailSignUp}>
        <AuthField locale={locale} label={t.emailLabel} type="email" name="email" autoComplete="email" required
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} />
        <AuthField locale={locale} label={t.passwordLabel} type="password" name="password" autoComplete="new-password" required
          value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.passwordPlaceholder}
          hint={password && <PasswordStrength password={password} locale={locale} />} />
        <AuthField locale={locale} label={t.nicknameLabel} type="text" name="nickname" autoComplete="nickname" required minLength={3} maxLength={20}
          value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder={t.nicknamePlaceholder}
          invalid={nicknameStatus === "taken"}
          hint={
            nicknameStatus === "checking" ? t.nicknameChecking
            : nicknameStatus === "available" ? <span className="font-semibold text-emerald-700">{t.nicknameAvailable}</span>
            : nicknameStatus === "taken" ? <span className="font-semibold text-red-600">{t.nicknameTaken}</span>
            : t.nicknameHint
          } />
        <button type="submit" disabled={loading || nicknameStatus === "taken" || nicknameStatus === "checking"} aria-busy={loading} className={authSubmit}>
          {loading ? t.working : t.createAccount}
        </button>
      </form>
    </AuthShell>
  );
}
