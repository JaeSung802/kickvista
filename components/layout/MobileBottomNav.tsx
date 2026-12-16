"use client";

/**
 * Mobile bottom navigation (below md): Home · Leagues · Community · More.
 * Search keeps its header entry. "More" opens a sheet with existing pages only.
 *
 * Layout contract (no overlap):
 *  - the bar pads itself by the bottom safe area;
 *  - its measured height is published as the CSS variable --kv-bottom-nav-h on <html> and reserved by a
 *    spacer after the page, so the last content and the footer are never covered;
 *  - the mobile anchor ad (when ads are configured) sits ON TOP of the bar (bottom: var(--kv-bottom-nav-h))
 *    and leaves the safe-area padding to the bar (--kv-anchor-safe-pad: 0px).
 */
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AI_ANALYSIS_LISTED } from "@/lib/analysis/visibility";

type Item = { key: string; label: string; href: string; active: boolean; icon: React.ReactNode };

const Icon = ({ d }: { d: string }) => (
  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

export default function MobileBottomNav({ locale }: { locale: "ko" | "en" }) {
  const isKo = locale === "ko";
  const pathname = usePathname() ?? "";
  const current = pathname.replace(/\/$/, "") || `/${locale}`;
  const under = (p: string) => current === p || current.startsWith(`${p}/`);
  const barRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const [height, setHeight] = useState(0);
  // The sheet remembers the path it was opened on, so any route change closes it without an effect.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const setOpen = (v: boolean | ((prev: boolean) => boolean)) =>
    setOpenedOn((prev) => ((typeof v === "function" ? v(prev === pathname) : v) ? pathname : null));

  // Publish the bar's real height (0 when hidden at md+) for the spacer and the anchor ad.
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      setHeight(h);
      root.style.setProperty("--kv-bottom-nav-h", `${h}px`);
      root.style.setProperty("--kv-anchor-safe-pad", h > 0 ? "0px" : "env(safe-area-inset-bottom, 0px)");
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--kv-bottom-nav-h"); root.style.removeProperty("--kv-anchor-safe-pad"); };
  }, []);

  // Close the sheet on Escape and outside press (route change: see openedOn); focus its first link when it opens.
  useEffect(() => {
    if (!open) return;
    sheetRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpenedOn(null); moreBtnRef.current?.focus(); } };
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (!sheetRef.current?.contains(t) && !moreBtnRef.current?.contains(t)) setOpenedOn(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); };
  }, [open]);

  const moreLinks = [
    { label: isKo ? "순위" : "Standings",            href: `/${locale}/league/epl/standings` },
    { label: isKo ? "이적 센터" : "Transfers",        href: `/${locale}/transfers` },
    { label: isKo ? "AI 분석" : "AI Picks",           href: `/${locale}/analysis` },
    { label: isKo ? "즐겨찾기" : "Favourites",         href: `/${locale}/favorites` },
    { label: isKo ? "팀" : "Teams",       href: `/${locale}/team` },
    { label: isKo ? "공지사항" : "Notices",            href: `/${locale}/notice` },
    { label: isKo ? "출석" : "Attendance",             href: `/${locale}/attendance` },
  ].filter((l) => AI_ANALYSIS_LISTED || !l.href.endsWith("/analysis")).map((l) => ({ ...l, active: under(l.href) }));
  const moreActive = moreLinks.some((l) => l.active) && !under(`/${locale}/league`);

  const items: Item[] = [
    { key: "home",      label: isKo ? "홈" : "Home",            href: `/${locale}`,           active: current === `/${locale}`,
      icon: <Icon d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1v-9.5z" /> },
    { key: "leagues",   label: isKo ? "리그" : "Leagues",       href: `/${locale}/leagues`,   active: under(`/${locale}/leagues`) || under(`/${locale}/league`),
      icon: <Icon d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4zM17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3" /> },
    { key: "community", label: isKo ? "커뮤니티" : "Community", href: `/${locale}/community`, active: under(`/${locale}/community`),
      icon: <Icon d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.4A8 8 0 1121 12z" /> },
  ];

  const itemClass = (active: boolean) =>
    `flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 ${
      active ? "text-emerald-700" : "text-gray-500 hover:text-gray-800"
    }`;

  return (
    <>
      {/* Spacer: reserves the bar's measured height after the page (footer included) */}
      <div aria-hidden="true" data-bottom-nav-spacer="" className="md:hidden" style={{ height }} />

      {open && (
        <div
          id="mobile-more-sheet"
          ref={sheetRef}
          role="dialog"
          aria-label={isKo ? "더보기 메뉴" : "More menu"}
          className="fixed inset-x-0 z-50 border-t border-gray-200 bg-white shadow-[0_-8px_24px_rgba(0,0,0,0.08)] md:hidden"
          style={{ bottom: "var(--kv-bottom-nav-h, 0px)" }}
        >
          <ul className="grid grid-cols-2 gap-1 p-3">
            {moreLinks.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  aria-current={l.active ? "page" : undefined}
                  className={`block rounded-lg px-3 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    l.active ? "bg-emerald-50 text-emerald-700" : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <nav
        ref={barRef}
        aria-label={isKo ? "하단 메뉴" : "Bottom navigation"}
        data-bottom-nav=""
        className="fixed inset-x-0 bottom-0 z-50 flex border-t border-gray-200 bg-white md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {items.map((it) => (
          <a key={it.key} href={it.href} aria-current={it.active ? "page" : undefined} className={itemClass(it.active)}>
            {it.icon}
            <span>{it.label}</span>
          </a>
        ))}
        <button
          ref={moreBtnRef}
          type="button"
          aria-expanded={open}
          aria-controls="mobile-more-sheet"
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
          className={itemClass(open || moreActive)}
        >
          <Icon d="M5 12h.01M12 12h.01M19 12h.01" />
          <span>{isKo ? "더보기" : "More"}</span>
        </button>
      </nav>
    </>
  );
}
