import type { Locale } from "@/lib/i18n";
import { TeamLogo } from "@/components/ui/TeamLogo";
import FavoriteButton from "@/components/favorites/FavoriteButton";
import { canonicalLeagueUrl, canonicalTeamUrl } from "@/lib/football/slugs";
import { focusRing } from "@/components/ui/kv";

interface TeamHeaderProps {
  slug: string;
  teamName: string;
  teamLogo: string;
  leagueSlug: string;
  leagueFlag: string;
  leagueName: string;
  locale: Locale;
  position?: number;
  points?: number;
  form?: string[];
  /** 0=overview 1=matches 2=squad 3=standings 4=stats */
  activeTab?: number;
}

const tabs = {
  en: ["Overview", "Matches", "Squad", "Standings", "Stats"],
  ko: ["개요", "경기", "스쿼드", "순위", "통계"],
};

const tabPaths = ["", "matches", "squad", "standings", "stats"];

const FORM_BG: Record<string, string> = {
  W: "bg-emerald-50 text-emerald-700",
  D: "bg-amber-100 text-amber-700",
  L: "bg-red-100 text-red-600",
};

export default function TeamHeader({
  slug,
  teamName,
  teamLogo,
  leagueSlug,
  leagueFlag,
  leagueName,
  locale,
  position,
  points,
  form,
  activeTab = 0,
}: TeamHeaderProps) {
  const isKo = locale === "ko";
  const ordinal = (n: number) => ["st", "nd", "rd"][n - 1] ?? "th";
  const urlSlug = canonicalTeamUrl(slug);
  const tabLabels = tabs[locale];

  return (
    <header className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
      <div className="px-4 sm:px-6 pt-5 pb-0">
        <div className="flex items-center gap-4 mb-4">
          <div className="bg-white rounded-full p-1.5 border border-gray-100 shadow-sm shrink-0">
            <TeamLogo logo={teamLogo} name={teamName} size={48} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-xl font-black text-gray-900 leading-tight m-0">{teamName}</h1>
              <FavoriteButton kind="team" slug={slug} name={teamName} locale={locale} className="shrink-0" />
            </div>
            <div className="flex items-center gap-2 flex-wrap text-sm mt-1">
              <a
                href={`/${locale}/league/${canonicalLeagueUrl(leagueSlug)}`}
                className="text-gray-500 hover:text-gray-700 no-underline transition-colors"
              >
                {leagueFlag} {leagueName}
              </a>
              {position && (
                <>
                  <span className="text-gray-300">·</span>
                  <span className={`font-bold ${position <= 4 ? "text-emerald-600" : "text-gray-700"}`}>
                    {isKo ? `${position}위` : `${position}${ordinal(position)}`}
                  </span>
                </>
              )}
              {points !== undefined && (
                <>
                  <span className="text-gray-300">·</span>
                  <span className="text-gray-500">{points} {isKo ? "승점" : "Pts"}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Form strip */}
        {form && form.length > 0 && (
          <div className="flex items-center gap-2 mb-4">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              {isKo ? "최근" : "Form"}
            </span>
            {form.map((f, i) => (
              <span
                key={i}
                className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[10px] font-black ${FORM_BG[f] ?? "bg-gray-100 text-gray-500"}`}
              >
                {f}
              </span>
            ))}
          </div>
        )}

        {/* Navigation tabs */}
        <nav
          aria-label={isKo ? `${teamName} 메뉴` : `${teamName} sections`}
          className="flex border-t border-gray-100 -mx-4 px-4 sm:-mx-6 sm:px-6 gap-0 overflow-x-auto"
          style={{ scrollbarWidth: "none" }}
        >
          {tabLabels.map((label, idx) => {
            const tabSlug = tabPaths[idx];
            const href = tabSlug
              ? `/${locale}/team/${urlSlug}/${tabSlug}`
              : `/${locale}/team/${urlSlug}`;

            const isActive = idx === activeTab;
            return (
              <a
                key={label}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-block px-4 py-3 text-sm font-semibold no-underline border-b-2 whitespace-nowrap transition-colors ${focusRing} ${
                  isActive
                    ? "text-emerald-700 border-emerald-600"
                    : "text-gray-500 border-transparent hover:text-emerald-700 hover:border-emerald-400"
                }`}
              >
                {label}
              </a>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
