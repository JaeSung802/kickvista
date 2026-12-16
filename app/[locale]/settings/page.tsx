"use client";

import { useState, useEffect, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { NAV_USER_REFRESH_EVENT } from "@/components/layout/Navbar";
import { ChevronRightIcon } from "@/components/ui/icons";
import { PageContainer, PageHeader, StateBox, btnDanger, btnPrimary, btnSecondary, focusRing, inputCls, selectCls } from "@/components/ui/kv";
import { UserAvatar } from "@/components/ui/UserAvatar";
import type { AvatarLook } from "@/lib/cosmetics";
import { readFavorites } from "@/lib/favorites";
import DeleteAccount from "@/components/settings/DeleteAccount";

// ─── Labels ───────────────────────────────────────────────────────────────────

const labels = {
  ko: {
    pageTitle:           "설정",
    account:             "프로필",
    nickname:            "닉네임",
    email:               "이메일",
    nicknameHint:        "3~20자. 커뮤니티에 표시됩니다.",
    dressUp:             "캐릭터 꾸미기",
    team:                "응원 팀",
    teamHint:            "글과 댓글의 닉네임 옆에 표시됩니다.",
    teamNone:            "표시 안 함",
    teamFavorites:       "내 즐겨찾기",
    teamOther:           "하부 리그",
    shop:                "포인트 상점",
    shopDesc:            "캐릭터, 프레임, 카드, 닉네임 색, 칭호",
    saveAccount:         "저장",
    saving:              "저장 중...",
    saved:               "저장했습니다",
    errNickname:         "닉네임은 3~20자로 입력해 주세요.",
    errTaken:            "이미 사용 중인 닉네임입니다.",
    errSession:          "로그인이 만료됐습니다. 다시 로그인해 주세요.",
    errSave:             "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    language:            "언어",
    langKo:              "한국어",
    langEn:              "English",
    signOut:             "로그아웃",
    loginRequired:       "로그인이 필요합니다",
    loginBtn:            "로그인",
  },
  en: {
    pageTitle:           "Settings",
    account:             "Profile",
    nickname:            "Nickname",
    email:               "Email",
    nicknameHint:        "3–20 characters. Shown in the community.",
    dressUp:             "Dress up",
    team:                "Your team",
    teamHint:            "Shown next to your nickname on posts and comments.",
    teamNone:            "Do not show",
    teamFavorites:       "My favourites",
    teamOther:           "Lower divisions",
    shop:                "Point Shop",
    shopDesc:            "Character, frames, cards, nickname colours and titles",
    saveAccount:         "Save",
    saving:              "Saving...",
    saved:               "Saved",
    errNickname:         "Use 3–20 characters for the nickname.",
    errTaken:            "This nickname is already taken.",
    errSession:          "Your session has expired. Please sign in again.",
    errSave:             "Could not save. Please try again in a moment.",
    language:            "Language",
    langKo:              "한국어",
    langEn:              "English",
    signOut:             "Sign Out",
    loginRequired:       "Please sign in to access settings",
    loginBtn:            "Sign In",
  },
} as const;

// ─── Profile type ─────────────────────────────────────────────────────────────

interface UserData {
  nickname:  string;
  email:     string;
  avatarBorderColor: string | null;
  avatar: AvatarLook | null;
  team: string;
}

interface TeamGroup { label: string; teams: { slug: string; name: string }[] }

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const pathname = usePathname();
  const router   = useRouter();
  const [, startTransition] = useTransition();

  const locale = (pathname.startsWith("/en") ? "en" : "ko") as "ko" | "en";
  const t = labels[locale];

  // ── Auth / profile state ─────────────────────────────────────────────────
  const [loaded,   setLoaded]   = useState(false);
  const [userData, setUserData] = useState<UserData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) { setLoaded(true); return; }

        const { data: profile } = await supabase
          .from("profiles")
          .select("*") // own row; naming a column the database does not have yet would empty the whole form
          .eq("id", user.id)
          .single();

        if (!cancelled) {
          const p = profile as {
            nickname?: string;
            avatar_border_color?: string | null;
            avatar?: AvatarLook | null;
            favorite_team?: string | null;
          } | null;
          setUserData({
            nickname:          p?.nickname           ?? "",
            email:             user.email            ?? "",
            avatarBorderColor: p?.avatar_border_color ?? null,
            avatar:            p?.avatar              ?? null,
            team:              p?.favorite_team       ?? "",
          });
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // The shop used to be a section of this page; its old links (/settings#point-shop) go to its own page now.
  useEffect(() => {
    if (window.location.hash === "#point-shop") router.replace(`/${locale}/shop`);
  }, [router, locale]);

  // ── Account form state ───────────────────────────────────────────────────
  const [nickname,   setNickname]   = useState("");
  const [team,       setTeam]       = useState("");
  const [teamGroups, setTeamGroups] = useState<TeamGroup[]>([]);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError,  setSaveError]  = useState<string | null>(null);

  // Sync local form state when userData loads
  useEffect(() => {
    if (userData) {
      setNickname(userData.nickname);
      setTeam(userData.team);
    }
  }, [userData]);

  // The team list is large, so it is loaded for this form only.
  useEffect(() => {
    let cancelled = false;
    void Promise.all([import("@/lib/football/teamRegistry"), import("@/lib/football/constants")]).then(([{ TEAM_REGISTRY, TEAMS_BY_LEAGUE }, { SUPPORTED_LEAGUES }]) => {
      if (cancelled) return;
      const ko = locale === "ko";
      const option = (e: { slug: string; nameKo: string; nameEn: string }) => ({ slug: e.slug, name: ko ? e.nameKo : e.nameEn });
      const saved = readFavorites().teams.flatMap((s) => (Object.hasOwn(TEAM_REGISTRY, s) ? [option(TEAM_REGISTRY[s])] : []));
      setTeamGroups([
        { label: labels[locale].teamFavorites, teams: saved },
        ...SUPPORTED_LEAGUES.map((l) => ({ label: ko ? l.nameKo : l.name, teams: (TEAMS_BY_LEAGUE[l.slug] ?? []).map(option).sort((a, b) => a.name.localeCompare(b.name, locale)) })),
        { label: labels[locale].teamOther, teams: Object.values(TEAM_REGISTRY).filter((e) => e.activeInLeague === false).map(option) },
      ].filter((g) => g.teams.length > 0));
    });
    return () => { cancelled = true; };
  }, [locale]);

  // ── Handlers ─────────────────────────────────────────────────────────────

  async function handleSaveAccount(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    // Validate first; then check the database result instead of assuming it worked.
    const nick = nickname.trim();
    const fail = (msg: string) => { setSaveError(msg); setSaveStatus("error"); };
    if ([...nick].length < 3 || [...nick].length > 20) return fail(t.errNickname);
    setSaveError(null);
    setSaveStatus("saving");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return fail(t.errSession);
      // Success only when exactly the user's own row came back updated. No error but 0 rows (RLS / a missing profile)
      // is NOT a save; neither is more than one row.
      const { data: rows, error } = await supabase
        .from("profiles")
        .update({ nickname: nick, favorite_team: team || null })
        .eq("id", user.id)
        .select("id");
      if (error) return fail(error.code === "23505" ? t.errTaken : t.errSave);
      if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.id !== user.id) return fail(t.errSave);
      setSaveStatus("saved");
      setUserData((u) => u && { ...u, nickname: nick, team });
      window.dispatchEvent(new Event(NAV_USER_REFRESH_EVENT)); // header name
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch {
      fail(t.errSave);
    }
  }

  function handleLanguageSwitch(lang: "ko" | "en") {
    if (lang === locale) return;
    startTransition(() => {
      const newPath = pathname.replace(/^\/(ko|en)/, `/${lang}`);
      router.push(newPath);
    });
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = `/${locale}`;
  }

  // ── Loading / not signed in ──────────────────────────────────────────────

  if (!userData) {
    return (
      <main className="min-h-[70vh] bg-gray-50 pb-16">
        <PageContainer width={loaded ? "auth" : "text"}>
          <PageHeader title={t.pageTitle} />
          {loaded ? (
            <StateBox kind="login" title={t.loginRequired} action={<a href={`/${locale}/auth/login`} className={btnPrimary}>{t.loginBtn}</a>} />
          ) : (
            <div role="status" aria-label={locale === "ko" ? "불러오는 중" : "Loading"} className="card h-80 animate-pulse motion-reduce:animate-none" />
          )}
        </PageContainer>
      </main>
    );
  }

  // ── Main settings UI ─────────────────────────────────────────────────────

  const labelCls = "mb-1.5 block text-sm font-semibold text-gray-900";
  const hintCls = "mt-1.5 break-keep text-xs leading-relaxed text-gray-500";
  const sectionTitle = "text-[17px] font-bold tracking-tight text-gray-900";

  return (
    <main className="min-h-screen bg-gray-50 pb-16">
      <PageContainer width="text">
        <PageHeader title={t.pageTitle} />

        <div className="flex flex-col gap-6">
          <section className="card p-5 sm:p-7" aria-labelledby="settings-profile">
            <div className="mb-6 flex items-center gap-4">
              {/* the frame is drawn outside the picture: keep it in line with the fields below */}
              <span className={`flex shrink-0 ${userData.avatarBorderColor ? "m-[5px]" : ""}`}>
                <UserAvatar name={userData.nickname} avatar={userData.avatar} border={userData.avatarBorderColor} size={56} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="settings-profile" className={sectionTitle}>{t.account}</h2>
                <p className="truncate text-sm text-gray-500">{userData.email}</p>
              </div>
              <a href={`/${locale}/shop`} className={`${btnSecondary} shrink-0`}>{t.dressUp}</a>
            </div>

            <form onSubmit={handleSaveAccount} className="flex flex-col gap-5">
              <div>
                <label htmlFor="settings-nickname" className={labelCls}>{t.nickname}</label>
                <input
                  id="settings-nickname"
                  type="text"
                  aria-invalid={saveStatus === "error" && saveError === t.errNickname}
                  aria-describedby="settings-nickname-hint"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={20}
                  className={`${inputCls} h-11`}
                />
                <p id="settings-nickname-hint" className={hintCls}>{t.nicknameHint}</p>
              </div>

              <div>
                <label htmlFor="settings-team" className={labelCls}>{t.team}</label>
                <select
                  id="settings-team"
                  aria-describedby="settings-team-hint"
                  value={team}
                  disabled={teamGroups.length === 0}
                  onChange={(e) => setTeam(e.target.value)}
                  className={`${selectCls} h-11 w-full`}
                >
                  <option value="">{t.teamNone}</option>
                  {team && teamGroups.length === 0 && <option value={team}>…</option>}
                  {teamGroups.map((g) => (
                    <optgroup key={g.label} label={g.label}>
                      {g.teams.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
                    </optgroup>
                  ))}
                </select>
                <p id="settings-team-hint" className={hintCls}>{t.teamHint}</p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <span role="status" aria-live="polite" className={`text-sm ${saveStatus === "error" ? "text-red-600" : "text-emerald-700"}`}>
                  {saveStatus === "error" ? saveError : saveStatus === "saved" ? t.saved : ""}
                </span>
                <button type="submit" disabled={saveStatus === "saving"} className={`${btnPrimary} h-11 px-6`}>
                  {saveStatus === "saving" ? t.saving : t.saveAccount}
                </button>
              </div>
            </form>
          </section>

          <div className="card divide-y divide-gray-100 overflow-hidden">
            <a href={`/${locale}/shop`} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 sm:px-7">
              <span>
                <span className="block text-sm font-semibold text-gray-900">{t.shop}</span>
                <span className="mt-0.5 block text-xs text-gray-500">{t.shopDesc}</span>
              </span>
              <ChevronRightIcon className="h-4 w-4 text-gray-400" />
            </a>
            <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-7">
              <span id="settings-language" className="text-sm font-semibold text-gray-900">{t.language}</span>
              <div role="group" aria-labelledby="settings-language" className="flex rounded-xl bg-gray-200/70 p-0.5">
                {(["ko", "en"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    lang={lang}
                    aria-pressed={locale === lang}
                    onClick={() => handleLanguageSwitch(lang)}
                    className={`rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${focusRing} ${locale === lang ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-900"}`}
                  >
                    {lang === "ko" ? t.langKo : t.langEn}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button type="button" onClick={handleSignOut} className={`${btnDanger} self-start`}>{t.signOut}</button>

          <DeleteAccount locale={locale} />
        </div>
      </PageContainer>
    </main>
  );
}
