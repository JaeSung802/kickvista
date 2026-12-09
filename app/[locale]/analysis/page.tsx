import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata } from "@/lib/seo/metadata";
import AnalysisCard from "@/components/analysis/AnalysisCard";
import AdBanner from "@/components/ads/AdBanner";
import { listAnalyses, AnalysesReadError } from "@/lib/analysis/db";
import type { MatchAnalysis } from "@/lib/ai-analysis";
import { PageHeader, StateBox, btnSecondary } from "@/components/ui/kv";
import { SparkleIcon } from "@/components/ui/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const loc = locale as Locale;
  return buildMetadata({
    locale: loc,
    title: loc === "ko" ? "AI 경기 분석" : "AI Match Analysis",
    description:
      loc === "ko"
        ? "AI가 분석한 프리미어리그, 라리가, 분데스리가, 세리에 A 경기 인사이트 및 전술 분석."
        : "AI-powered match previews, tactical breakdowns and data insights for Premier League, La Liga, Bundesliga, Serie A and more.",
    path: "/analysis",
  });
}

// ─── Supported leagues info ───────────────────────────────────────────────────

const ABOUT_LEAGUES = [
  { flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", en: "Premier League",    ko: "프리미어리그" },
  { flag: "🇪🇸",          en: "La Liga",           ko: "라리가" },
  { flag: "🇩🇪",          en: "Bundesliga",        ko: "분데스리가" },
  { flag: "🇮🇹",          en: "Serie A",           ko: "세리에 A" },
  { flag: "🇫🇷",          en: "Ligue 1",           ko: "리그 1" },
  { flag: "🌍",           en: "Champions League",  ko: "챔피언스리그" },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function AnalysisListPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  const { locale } = await params;
  const { type: typeParam } = await searchParams;
  if (!isValidLocale(locale)) notFound();
  const loc = locale as Locale;
  const isKo = loc === "ko";
  const activeType = typeParam === "preview" || typeParam === "recap" ? typeParam : undefined;

  // Published analyses only. (The old fallback built "analysis" cards from fixtures — "preview", "recap being
  // generated" — that were not analyses, cost 10 API requests per view, and used mock fixtures without a key.)
  let analyses: MatchAnalysis[] = [];
  let readState: "ok" | "unavailable" | "failed" = "ok";
  try {
    analyses = await listAnalyses(loc, activeType, 12);
  } catch (err) {
    if (!(err instanceof AnalysesReadError)) throw err; // a code error → error boundary
    readState = err.reason === "analyses_unavailable" ? "unavailable" : "failed";
  }

  const labels = {
    en: {
      pageTitle:    "AI Match Analysis",
      pageSubtitle: "Data-driven insights for every major league fixture",
      poweredBy:    "KickVista AI",
      countBadge:   (n: number) => `${n} published`,
      filterAll:     "All",
      filterPreview: "Previews",
      filterRecap:   "Recaps",
      latestAnalyses: "Latest Analyses",
      aboutTitle:    "About KickVista AI",
      howItWorksTitle: "How It Works",
      howItWorksDesc:  "We analyze structured match data including team form, head-to-head records, and statistical trends to generate objective, data-driven insights.",
      supportedLeagues: "Supported Leagues",
      updateSchedule:   "Update Schedule",
      updatePreview:    "Previews published 24h before kick-off",
      updateRecap:      "Recaps generated 2h after full-time",
      updateLive:       "Live predictions refreshed every hour",
    },
    ko: {
      pageTitle:    "AI 경기 분석",
      pageSubtitle: "주요 리그 모든 경기를 위한 데이터 기반 인사이트",
      poweredBy:    "KickVista AI",
      countBadge:   (n: number) => `${n}개 공개`,
      filterAll:     "전체",
      filterPreview: "프리뷰",
      filterRecap:   "리캡",
      latestAnalyses: "최신 분석",
      aboutTitle:    "KickVista AI 소개",
      howItWorksTitle: "작동 방식",
      howItWorksDesc:  "팀 폼, 상대 전적, 통계 트렌드 등 구조화된 경기 데이터를 분석하여 객관적이고 데이터 기반의 인사이트를 제공합니다.",
      supportedLeagues: "지원 리그",
      updateSchedule:   "업데이트 일정",
      updatePreview:    "프리뷰: 킥오프 24시간 전 게재",
      updateRecap:      "리캡: 경기 종료 2시간 후 생성",
      updateLive:       "라이브 분석: 매시간 업데이트",
    },
  };

  const t = labels[loc];

  const filterTabs = [
    { label: t.filterAll,     href: `/${loc}/analysis`,              active: !activeType },
    { label: t.filterPreview, href: `/${loc}/analysis?type=preview`, active: activeType === "preview" },
    { label: t.filterRecap,   href: `/${loc}/analysis?type=recap`,   active: activeType === "recap" },
  ];

  return (
    <main className="bg-gray-100 min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <PageHeader
          eyebrow={<span className="inline-flex items-center gap-1"><SparkleIcon className="h-3.5 w-3.5" />{t.poweredBy}</span>}
          title={<span className="inline-flex flex-wrap items-center gap-2">{t.pageTitle}{analyses.length > 0 && <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">{t.countBadge(analyses.length)}</span>}</span>}
          description={t.pageSubtitle}
        />
        {/* Filter tabs + section title */}
        <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
          <h2 className="text-lg font-bold text-gray-900">{t.latestAnalyses}</h2>
          <div className="flex items-center gap-1 flex-wrap bg-white border border-gray-200 rounded-lg p-1">
            {filterTabs.map((tab) => (
              <a
                key={tab.href}
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                className={`px-3 py-1.5 rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  tab.active
                    ? "bg-emerald-600 text-white"
                    : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                {tab.label}
              </a>
            ))}
          </div>
        </div>

        {/* Analysis grid */}
        {readState !== "ok" ? (
          <StateBox kind={readState === "unavailable" ? "unavailable" : "error"}
            title={readState === "unavailable" ? (isKo ? "지금은 AI 분석을 제공할 수 없습니다" : "AI analyses are not available right now") : (isKo ? "AI 분석을 불러오지 못했습니다" : "Could not load AI analyses")}
            action={readState === "failed" ? <a href={`/${loc}/analysis${activeType ? `?type=${activeType}` : ""}`} className={btnSecondary}>{isKo ? "다시 시도" : "Try again"}</a> : undefined}>
            {isKo ? "경기 일정과 결과는 리그 화면에서 계속 볼 수 있습니다." : "Fixtures and results are still on the league pages."}
          </StateBox>
        ) : analyses.length === 0 ? (
          <StateBox kind="empty" title={isKo ? "아직 공개된 AI 분석이 없습니다" : "No AI analyses published yet"}
            action={<a href={`/${loc}/leagues`} className={btnSecondary}>{isKo ? "리그별 경기 보기" : "Browse matches by league"}</a>}>
            {isKo ? "분석이 공개되면 이곳에 표시됩니다. 경기 일정과 결과는 리그 화면에서 볼 수 있습니다." : "Analyses appear here once published. Fixtures and results are on the league pages."}
          </StateBox>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {analyses.slice(0, 3).map((item) => (
                <AnalysisCard
                  key={item.id}
                  title={item.title}
                  summary={item.summary}
                  prediction={item.prediction
                    ? { ...item.prediction, labelKo: item.prediction.label }
                    : undefined}
                  keyFactors={item.keyFactors}
                  aiModel={item.aiModel}
                  generatedAt={item.generatedAt}
                  disclaimer={item.disclaimer}
                  type={item.type}
                  locale={loc}
                  slug={item.slug}
                  isAiGenerated={item.isAiGenerated}
                />
              ))}
            </div>

            {analyses.length > 3 && (
              <>
                <div className="my-8">
                  <AdBanner slot="analysis" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {analyses.slice(3).map((item) => (
                    <AnalysisCard
                      key={item.id}
                      title={item.title}
                      summary={item.summary}
                      prediction={item.prediction
                        ? { ...item.prediction, labelKo: item.prediction.label }
                        : undefined}
                      keyFactors={item.keyFactors}
                      aiModel={item.aiModel}
                      generatedAt={item.generatedAt}
                      disclaimer={item.disclaimer}
                      type={item.type}
                      locale={loc}
                      slug={item.slug}
                      isAiGenerated={item.isAiGenerated}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {/* About KickVista AI */}
        <section className="card mt-16 overflow-hidden">
          <div className="flex items-center gap-2.5 px-7 py-5 border-b border-gray-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><SparkleIcon /></span>
            <h2 className="text-[17px] font-bold tracking-tight text-gray-900">{t.aboutTitle}</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-gray-100">
            <div className="p-7">
              <div className="mb-3">
                <h3 className="text-sm font-bold text-gray-900">{t.howItWorksTitle}</h3>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">{t.howItWorksDesc}</p>
            </div>
            <div className="p-7">
              <div className="mb-3">
                <h3 className="text-sm font-bold text-gray-900">{t.supportedLeagues}</h3>
              </div>
              <div className="flex flex-col gap-1.5">
                {ABOUT_LEAGUES.map((league) => (
                  <div key={league.en} className="flex items-center gap-2">
                    <span className="text-sm">{league.flag}</span>
                    <span className="text-xs text-gray-500">{isKo ? league.ko : league.en}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="mt-10">
          <AdBanner slot="analysis" />
        </div>
      </div>
    </main>
  );
}
