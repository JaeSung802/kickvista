"use client";

import { useState, useEffect, useRef } from "react";
import { hasAuthCookie } from "@/lib/auth-cookie";
import { usePathname } from "next/navigation";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher";
import UserMenu from "@/components/auth/UserMenu";
import { CoinIcon } from "@/components/ui/icons";
import SettlementModal from "@/components/notifications/SettlementModal";

export type NavUser = {
  nickname: string;
  points: number | null;
  rankBadge: string;
  avatarUrl?: string;
  avatarBorderColor?: string;
  titleBadge?: string;
};

/** Fired after something changes the signed-in user's points (e.g. check-in) so the nav reloads them. */
export const NAV_USER_REFRESH_EVENT = "kv:nav-user-refresh";

/**
 * The nav user is loaded in the browser so the shared layout stays cookie-free and public pages can be cached.
 * undefined = not known yet (placeholder), null = signed out.
 */
function useNavUser(): NavUser | null | undefined {
  const [user, setUser] = useState<NavUser | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (!hasAuthCookie()) { setUser(null); return; }
      fetch("/api/me", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { user?: NavUser | null } | null) => { if (alive) setUser(d?.user ?? null); })
        .catch(() => { if (alive) setUser(null); });
    };
    load();
    window.addEventListener(NAV_USER_REFRESH_EVENT, load);
    return () => { alive = false; window.removeEventListener(NAV_USER_REFRESH_EVENT, load); };
  }, []);
  return user;
}

interface NavbarProps {
  locale: "ko" | "en";
  dict?: {
    home?: string;
    leagues?: string;
    matches?: string;
    standings?: string;
    aiPicks?: string;
    teams?: string;
    community?: string;
    notice?: string;
    attendance?: string;
    transfers?: string;
  };
}

const defaultLabels = {
  en: {
    home:       "Home",
    leagues:    "Leagues",
    matches:    "Matches",
    standings:  "Standings",
    aiPicks:    "AI Picks",
    teams:      "Team Boards", // /team is the per-club community board list, not club info
    community:  "Community",
    notice:     "Notices",
    attendance: "Attendance",
    transfers:  "Transfers",
    search:     "Search",
    favorites:  "Favourites",
  },
  ko: {
    home:       "홈",
    leagues:    "리그",
    matches:    "경기",
    standings:  "순위",
    aiPicks:    "AI 분석",
    teams:      "팀 게시판",
    community:  "커뮤니티",
    notice:     "공지사항",
    attendance: "출석",
    transfers:  "이적 센터",
    search:     "검색",
    favorites:  "즐겨찾기",
  },
};

export default function Navbar({ locale, dict }: NavbarProps) {
  const user = useNavUser();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen,   setMoreOpen]   = useState(false);
  const pathname = usePathname();
  const labels   = { ...defaultLabels[locale], ...dict };
  const moreRef  = useRef<HTMLDivElement>(null);

  const current = (pathname ?? "").replace(/\/$/, "") || `/${locale}`;
  const under   = (prefix: string) => current === prefix || current.startsWith(`${prefix}/`);
  const isStandingsPage = /^\/[a-z]{2}\/league\/[^/]+\/standings$/.test(current);

  // ── 6 primary links shown directly in the desktop nav ──────────────────────
  // The home page IS the date-based match list (as on FotMob), so there is no separate "Matches" link
  // (it used to open the Premier League page). Each link says when it is the current section, so only
  // one item is highlighted (League pages → Leagues, a standings page → Standings).
  type NavLink = { label: string; href: string; active: boolean };
  const primaryLinks: NavLink[] = [
    { label: labels.home,      href: `/${locale}`,                       active: current === `/${locale}` },
    { label: labels.leagues,   href: `/${locale}/leagues`,               active: under(`/${locale}/leagues`) || (under(`/${locale}/league`) && !isStandingsPage) },
    { label: labels.standings, href: `/${locale}/league/epl/standings`,  active: isStandingsPage },
    { label: labels.transfers, href: `/${locale}/transfers`,             active: under(`/${locale}/transfers`) },
    { label: labels.aiPicks,   href: `/${locale}/analysis`,              active: under(`/${locale}/analysis`) },
    { label: labels.community, href: `/${locale}/community`,             active: under(`/${locale}/community`) },
  ];

  // ── Overflow links in the "More" dropdown ──────────────────────────────────
  const moreLinks: NavLink[] = [
    { label: labels.favorites,  href: `/${locale}/favorites`,  active: under(`/${locale}/favorites`) },
    { label: labels.teams,      href: `/${locale}/team`,       active: under(`/${locale}/team`) },
    { label: labels.notice,     href: `/${locale}/notice`,     active: under(`/${locale}/notice`) },
    { label: labels.attendance, href: `/${locale}/attendance`, active: under(`/${locale}/attendance`) },
  ];

  const searchActive = under(`/${locale}/search`);

  const moreIsActive = moreLinks.some((link) => link.active);

  // Close More dropdown on outside click or Escape
  useEffect(() => {
    if (!moreOpen) return;

    function onMouseDown(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMoreOpen(false);
    }

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown",   onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown",   onKeyDown);
    };
  }, [moreOpen]);

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between" style={{ height: 56 }}>

          {/* Logo */}
          <a
            href={`/${locale}`}
            className="flex items-center gap-2 shrink-0 no-underline"
          >
            {/* Data Prism symbol */}
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden>
              <defs>
                <linearGradient id="kv-sym" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0%" stopColor="#022C22"/>
                  <stop offset="100%" stopColor="#10B981"/>
                </linearGradient>
              </defs>
              <circle cx="16" cy="16" r="15.5" fill="url(#kv-sym)"/>
              <polygon points="16,9 22.66,13.84 20.11,21.66 11.89,21.66 9.34,13.84"
                       fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="1.2"/>
              <line x1="16"    y1="9"     x2="16"   y2="1.5"  stroke="rgba(255,255,255,0.35)" strokeWidth="0.8"/>
              <line x1="22.66" y1="13.84" x2="30"   y2="11.5" stroke="rgba(255,255,255,0.35)" strokeWidth="0.8"/>
              <line x1="20.11" y1="21.66" x2="24.5" y2="28"   stroke="rgba(255,255,255,0.35)" strokeWidth="0.8"/>
              <line x1="11.89" y1="21.66" x2="7.5"  y2="28"   stroke="rgba(255,255,255,0.35)" strokeWidth="0.8"/>
              <line x1="9.34"  y1="13.84" x2="2"    y2="11.5" stroke="rgba(255,255,255,0.35)" strokeWidth="0.8"/>
              <circle cx="16"    cy="9"     r="1.4" fill="#F59E0B"/>
              <circle cx="22.66" cy="13.84" r="1.4" fill="#F59E0B"/>
              <circle cx="20.11" cy="21.66" r="1.4" fill="#F59E0B"/>
              <circle cx="11.89" cy="21.66" r="1.4" fill="#F59E0B"/>
              <circle cx="9.34"  cy="13.84" r="1.4" fill="#F59E0B"/>
            </svg>
            {/* Wordmark */}
            <span className="text-lg font-black" style={{ letterSpacing: "-0.025em" }}>
              <span style={{ color: "#022C22" }}>Kick</span><span style={{ color: "#10B981" }}>Vista</span>
            </span>
          </a>

          {/* Desktop Nav — xl+ only */}
          <nav
            className="hidden xl:flex items-center gap-0.5"
            aria-label={locale === "ko" ? "기본 메뉴" : "Main navigation"}
          >
            {primaryLinks.map((link) => {
              const active = link.active;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "text-emerald-600 bg-emerald-50"
                      : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                  }`}
                >
                  {link.label}
                </a>
              );
            })}

            {/* More dropdown */}
            <div ref={moreRef} className="relative">
              <button
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-controls="more-dropdown"
                className={`flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  moreIsActive || moreOpen
                    ? "text-emerald-600 bg-emerald-50"
                    : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                {locale === "ko" ? "더보기" : "More"}
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {moreOpen && (
                <div
                  id="more-dropdown"
                  role="menu"
                  className="card absolute top-full right-0 mt-1 w-44 shadow-lg py-1 z-50"
                >
                  {moreLinks.map((link) => {
                    const active = link.active;
                    return (
                      <a
                        key={link.href}
                        href={link.href}
                        role="menuitem"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMoreOpen(false)}
                        className={`block px-4 py-2.5 text-sm font-medium transition-colors ${
                          active
                            ? "text-emerald-600 bg-emerald-50"
                            : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                        }`}
                      >
                        {link.label}
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right: locale + coin badge + auth + mobile toggle */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Search — every width (site search over leagues and teams) */}
            <a
              href={`/${locale}/search`}
              aria-label={labels.search}
              title={labels.search}
              aria-current={searchActive ? "page" : undefined}
              className={`p-2 rounded-lg transition-colors ${
                searchActive ? "text-emerald-600 bg-emerald-50" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" strokeWidth={2} />
                <path strokeLinecap="round" strokeWidth={2} d="M20 20l-3.5-3.5" />
              </svg>
            </a>
            <LocaleSwitcher currentLocale={locale} className="hidden sm:inline-flex" />

            {/* Coin badge — visible when logged in */}
            {user && (
              <a
                href={`/${locale}/settings#point-shop`}
                className="hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 no-underline hover:opacity-80 transition-opacity"
                style={{
                  backgroundColor: "#fffbeb",
                  border: "1px solid #fde68a",
                }}
                title={locale === "ko" ? "포인트 상점" : "Point Shop"}
              >
                <CoinIcon className="h-3.5 w-3.5" />
                <span
                  className="text-xs font-bold tabular-nums"
                  style={{ color: "#b45309" }}
                >
                  {user.points === null ? "—" : user.points.toLocaleString()}
                </span>
              </a>
            )}

            <div className="hidden sm:inline-flex flex-shrink-0">
              {user === undefined ? <span className="h-9 w-24 rounded-full bg-gray-100" aria-hidden="true" /> : <UserMenu user={user} locale={locale} />}
            </div>

            {/* Hamburger — xl:hidden */}
            <button
              type="button"
              className="xl:hidden p-2.5 -mr-1 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 active:bg-gray-200 transition-colors cursor-pointer"
              aria-label={
                mobileOpen
                  ? (locale === "ko" ? "메뉴 닫기" : "Close menu")
                  : (locale === "ko" ? "메뉴 열기" : "Open menu")
              }
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu — xl:hidden, all 10 links in a single column */}
      {mobileOpen && (
        <div className="xl:hidden bg-white border-t border-gray-200">
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col gap-0.5">
            {[...primaryLinks, ...moreLinks].map((link) => {
              const active = link.active;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? "text-emerald-600 bg-emerald-50"
                      : "text-gray-700 hover:text-gray-900 hover:bg-gray-100"
                  }`}
                  onClick={() => setMobileOpen(false)}
                >
                  {link.label}
                </a>
              );
            })}

            {/* Auth row — sm:hidden; LocaleSwitcher is always in the header, only UserMenu here */}
            <div className="sm:hidden flex items-center gap-3 pt-3 mt-1 border-t border-gray-200">
              {user === undefined ? <span className="h-9 w-24 rounded-full bg-gray-100" aria-hidden="true" /> : <UserMenu user={user} locale={locale} />}
            </div>
          </div>
        </div>
      )}
      {/* Settlement notification — signed-in users only; checks for wins on the client */}
      {user && <SettlementModal locale={locale} />}
    </header>
  );
}
