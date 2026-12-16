"use client";

/**
 * AI analysis list with the All / Previews / Recaps filter.
 * The page is cached (ISR), so the server sends all three lists and the filter is read from the URL here
 * (?type=preview|recap); a click updates the list and the URL in place (pushState; back/forward re-read it).
 */

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import AnalysisCard from "@/components/analysis/AnalysisCard";
import type { MatchAnalysis } from "@/lib/ai-analysis";
import type { Locale } from "@/lib/i18n";

type ListType = "all" | "preview" | "recap";

export default function AnalysisList({
  locale,
  lists,
  title,
  tabLabels,
  empty,
  ad,
}: {
  locale: Locale;
  lists: Record<ListType, MatchAnalysis[]>;
  title: string;
  tabLabels: Record<ListType, string>;
  /** Shown when the selected list has no analyses. */
  empty: ReactNode;
  /** Shown between the first three cards and the rest. */
  ad: ReactNode;
}) {
  const [type, setType] = useState<ListType>("all");

  useEffect(() => {
    const read = () => {
      const t = new URLSearchParams(window.location.search).get("type");
      setType(t === "preview" || t === "recap" ? t : "all");
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const href = (t: ListType) => `/${locale}/analysis${t === "all" ? "" : `?type=${t}`}`;

  function select(e: MouseEvent<HTMLAnchorElement>, next: ListType) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    window.history.pushState(null, "", href(next));
    setType(next);
  }

  const items = lists[type];
  const card = (item: MatchAnalysis) => (
    <AnalysisCard
      key={item.id}
      title={item.title}
      summary={item.summary}
      prediction={item.prediction ? { ...item.prediction, labelKo: item.prediction.label } : undefined}
      keyFactors={item.keyFactors}
      aiModel={item.aiModel}
      generatedAt={item.generatedAt}
      disclaimer={item.disclaimer}
      type={item.type}
      locale={locale}
      slug={item.slug}
      isAiGenerated={item.isAiGenerated}
    />
  );

  return (
    <>
      {/* Filter tabs + section title */}
      <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
        <h2 className="text-lg font-bold text-gray-900">{title}</h2>
        <div className="flex items-center gap-1 flex-wrap bg-white border border-gray-200 rounded-lg p-1">
          {(["all", "preview", "recap"] as const).map((t) => (
            <a
              key={t}
              href={href(t)}
              onClick={(e) => select(e, t)}
              aria-current={type === t ? "page" : undefined}
              className={`px-3 py-1.5 rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                type === t ? "bg-emerald-600 text-white" : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
              }`}
            >
              {tabLabels[t]}
            </a>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        empty
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">{items.slice(0, 3).map(card)}</div>
          {items.length > 3 && (
            <>
              <div className="my-8">{ad}</div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">{items.slice(3).map(card)}</div>
            </>
          )}
        </>
      )}
    </>
  );
}
