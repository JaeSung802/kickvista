import { notFound } from "next/navigation";
import { isValidLocale, type Locale } from "@/lib/i18n";
import { buildMetadata, notFoundMetadata } from "@/lib/seo/metadata";
import { articleJsonLd } from "@/lib/seo/jsonld";
import { PageContainer, StateBox, btnPrimary, btnSecondary } from "@/components/ui/kv";
import { isSupabaseReadError } from "@/lib/supabase/errors";

// Published analyses come only from the database (lib/analysis/db). The former hard-coded sample articles
// (with made-up predictions) and the "coming soon" page for any unknown slug were removed: unknown → 404.

const labels = {
  en: {
    backToAnalysis: "← All Analyses",
    breadcrumbAnalysis: "Analysis",
    match: "Match",
    published: "Published",
    aiModel: "AI Model",
    aiDisclaimer:
      "This analysis is AI-generated from structured match data for entertainment purposes only. It does not constitute betting advice. Please gamble responsibly.",
    confidence: "AI Confidence",
    prediction: "Prediction",
    keyTips: "Key Tips",
    keyFactors: "Key Factors",
    relatedAnalyses: "Related Analyses",
    preview: "Preview",
    recap: "Recap",
    generatedFrom: "Generated from structured match data only",
    backLink: "Back to Analysis",
  },
  ko: {
    backToAnalysis: "← 전체 분석",
    breadcrumbAnalysis: "분석",
    match: "경기",
    published: "발행",
    aiModel: "AI 모델",
    aiDisclaimer:
      "이 분석은 구조화된 경기 데이터를 바탕으로 AI가 생성한 오락 목적 콘텐츠입니다. 베팅 조언이 아닙니다. 책임감 있게 베팅하세요.",
    confidence: "AI 신뢰도",
    prediction: "예측",
    keyTips: "핵심 팁",
    keyFactors: "핵심 분석 요소",
    relatedAnalyses: "관련 분석",
    preview: "프리뷰",
    recap: "리캡",
    generatedFrom: "구조화된 경기 데이터만을 기반으로 생성됩니다",
    backLink: "전체 분석으로",
  },
};

export const dynamicParams = true;


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) return {};
  const loc = locale as Locale;

  // Try DB first
  const { getAnalysisBySlug } = await import("@/lib/analysis/db");
  const dbAnalysis = await getAnalysisBySlug(slug, loc).catch((e) => { if (isSupabaseReadError(e)) return null; throw e; }); // read failure: the page reports it
  if (dbAnalysis) {
    return buildMetadata({
      locale: loc,
      title: dbAnalysis.title,
      description: dbAnalysis.summary,
      path: `/analysis/${slug}`,
    });
  }

  return notFoundMetadata(loc, "page");
}

export default async function AnalysisDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isValidLocale(locale)) notFound();

  const loc = locale as Locale;
  const isKo = loc === "ko";
  const t = labels[loc];
  const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://kickvista.io";

  // ── Try DB first ─────────────────────────────────────────────────────────
  const { getAnalysisBySlug, listAnalyses } = await import("@/lib/analysis/db");
  // A failed read is answered on the page (not thrown: the error boundary / dev overlay are for unexpected errors).
  let readFailed = false;
  const dbAnalysis = await getAnalysisBySlug(slug, loc).catch((e) => { if (!isSupabaseReadError(e)) throw e; readFailed = true; return null; });
  if (readFailed) {
    return (
      <main className="min-h-[60vh] bg-gray-50" data-analysis-state="error">
        <PageContainer width="detail" className="py-10">
          <h1 className="sr-only">{isKo ? "AI 분석" : "AI analysis"}</h1>
          <StateBox kind="error" title={isKo ? "분석을 불러오지 못했습니다" : "Could not load the analysis"}
            action={<>
              <a href={`/${loc}/analysis/${slug}`} className={btnPrimary}>{isKo ? "다시 시도" : "Try again"}</a>
              <a href={`/${loc}/analysis`} className={btnSecondary}>{isKo ? "전체 분석" : "All analyses"}</a>
            </>}>
            {isKo ? "잠시 후 다시 시도해 주세요." : "Please try again in a moment."}
          </StateBox>
        </PageContainer>
      </main>
    );
  }

  if (dbAnalysis) {
    // optional block: hidden when it cannot be READ; a code error still goes to the error boundary
    const related = await listAnalyses(loc, undefined, 4).catch((e) => { if (isSupabaseReadError(e)) return []; throw e; });
    const relatedItems = related.filter((a) => a.slug !== slug).slice(0, 3);

    const jsonLd = articleJsonLd({
      title: dbAnalysis.title,
      description: dbAnalysis.summary,
      url: `${BASE_URL}/${loc}/analysis/${slug}`,
      publishedAt: dbAnalysis.generatedAt,
    });

    const paragraphs = dbAnalysis.insight.split("\n\n").filter(Boolean);
    const typeMeta =
      dbAnalysis.type === "preview"
        ? { label: isKo ? "프리뷰" : "Preview", color: "#059669", bg: "#ecfdf5", border: "#a7f3d0" }
        : { label: isKo ? "리캡" : "Recap",     color: "#2563eb", bg: "#eff6ff", border: "#bfdbfe" };

    const confidence = dbAnalysis.prediction?.confidence ?? 0;
    const confidenceTier =
      confidence >= 70 ? { label: isKo ? "높음" : "High",   color: "#059669" } :
      confidence >= 50 ? { label: isKo ? "보통" : "Medium", color: "#d97706" } :
                         { label: isKo ? "낮음" : "Low",    color: "#6b7280" };

    return (
      <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <main className="bg-gray-50 min-h-screen">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">

            {/* Breadcrumb */}
            <nav className="flex items-center gap-1.5 text-sm flex-wrap">
              <a href={`/${loc}/analysis`} className="text-gray-500 hover:text-gray-700 no-underline">
                {t.breadcrumbAnalysis}
              </a>
              <span className="text-gray-300">›</span>
              <span className="text-gray-700 truncate max-w-xs">{dbAnalysis.title}</span>
            </nav>

            {/* Article */}
            <article className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <div style={{ height: 3, backgroundColor: typeMeta.color }} />
              <div className="p-7 flex flex-col gap-5">
                {/* Badge row */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold rounded-full px-2.5 py-0.5 border"
                    style={{ color: typeMeta.color, backgroundColor: typeMeta.bg, borderColor: typeMeta.border }}>
                    {dbAnalysis.type === "preview" ? "🔮" : "📊"} {typeMeta.label}
                  </span>
                  <span className="text-xs text-gray-400 bg-gray-50 border border-gray-100 rounded-full px-2.5 py-0.5">
                    ✨ {dbAnalysis.aiModel}
                  </span>
                  <span className="text-xs text-gray-400">
                    {new Date(dbAnalysis.generatedAt).toLocaleDateString(isKo ? "ko-KR" : "en-GB", {
                      year: "numeric", month: "short", day: "numeric",
                    })}
                  </span>
                </div>

                {/* Title */}
                <h1 className="text-2xl font-extrabold text-gray-900 leading-tight">{dbAnalysis.title}</h1>

                {/* Summary */}
                <p className="text-base text-gray-600 leading-relaxed border-l-4 border-emerald-400 pl-4 bg-emerald-50 rounded-r-lg py-3">
                  {dbAnalysis.summary}
                </p>

                {/* AI Disclaimer */}
                <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-lg px-4 py-3">
                  <span className="text-sm shrink-0">🤖</span>
                  <p className="text-xs text-blue-600 leading-relaxed italic">{dbAnalysis.disclaimer}</p>
                </div>

                {/* Body */}
                {paragraphs.length > 0 && (
                  <div className="flex flex-col gap-4">
                    {paragraphs.map((para, idx) => (
                      <p key={idx} className="text-gray-700 text-sm leading-relaxed">{para}</p>
                    ))}
                  </div>
                )}

                {/* Key Factors */}
                {dbAnalysis.keyFactors && dbAnalysis.keyFactors.length > 0 && (
                  <div className="bg-gray-50 border border-gray-100 rounded-xl p-5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">{t.keyFactors}</h2>
                    <div className="flex flex-col gap-2">
                      {dbAnalysis.keyFactors.map((f, i) => (
                        <div key={i} className="flex items-center justify-between text-sm bg-white rounded-lg px-4 py-2.5 border border-gray-100">
                          <span className="text-gray-600 flex items-center gap-2">
                            <span>{f.icon}</span>
                            {isKo ? f.labelKo : f.label}
                          </span>
                          <span className="font-semibold text-gray-800">{isKo ? f.valueKo : f.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Prediction */}
                {dbAnalysis.prediction && (
                  <div className="bg-gray-50 border border-gray-100 rounded-xl p-5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">{t.prediction}</h2>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-bold text-gray-800">{dbAnalysis.prediction.label}</span>
                      <span className="text-lg font-black tabular-nums" style={{ color: confidenceTier.color }}>
                        {confidence}%
                      </span>
                    </div>
                    <div className="h-2.5 bg-gray-200 rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${confidence}%` }} />
                    </div>
                    <div className="flex justify-between mt-1.5">
                      <span className="text-xs text-gray-400">0%</span>
                      <span className="text-xs font-semibold" style={{ color: confidenceTier.color }}>{confidenceTier.label}</span>
                      <span className="text-xs text-gray-400">100%</span>
                    </div>
                  </div>
                )}

                {/* Tips */}
                {dbAnalysis.tips.length > 0 && (
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2.5">{t.keyTips}</h2>
                    <div className="flex flex-wrap gap-2">
                      {dbAnalysis.tips.map((tip, i) => (
                        <span key={i} className="text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full px-3 py-1">
                          {isKo ? tip.labelKo : tip.label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>

            {/* Related analyses */}
            {relatedItems.length > 0 && (
              <section>
                <h2 className="text-base font-extrabold text-gray-900 mb-3">{t.relatedAnalyses}</h2>
                <div className="flex flex-col gap-3">
                  {relatedItems.map((r) => (
                    <a key={r.id} href={`/${loc}/analysis/${r.slug}`}
                      className="bg-white border border-gray-200 rounded-xl p-4 hover:border-emerald-200 hover:bg-emerald-50 transition-colors no-underline block">
                      <div className="text-sm font-bold text-gray-900 mb-1">{r.title}</div>
                      <div className="text-xs text-gray-500 line-clamp-2">{r.summary}</div>
                    </a>
                  ))}
                </div>
              </section>
            )}

            <a href={`/${loc}/analysis`} className="text-sm text-gray-500 hover:text-gray-700 no-underline">
              {t.backToAnalysis}
            </a>
          </div>
        </main>
      </>
    );
  }

  notFound();
}
