/**
 * KickVista page building blocks — the one design standard every page uses (REDESIGN-WORKLOG.md "공통 기준").
 *
 *  Width     wide = max-w-7xl (lists/dashboards with a side column) · detail = max-w-4xl (match, post, notice, article)
 *            text = max-w-3xl (search, favourites, legal, forms) · auth = max-w-md (sign-in / sign-up / password)
 *            side gutter px-4 (phones) / sm:px-6 / lg:px-8 — same as the header.
 *  Title     h1 text-2xl font-extrabold, description text-sm text-gray-500; section titles with the green bar.
 *  Surfaces  page bg gray-50, cards white + border-gray-200 + rounded-xl + shadow-sm, rows divided by gray-100.
 *  Controls  primary = emerald-600, secondary = bordered white; inputs rounded-lg with an emerald focus ring;
 *            every interactive element has a visible focus ring (focus-visible:ring-2 ring-emerald-600).
 *  States    loading / empty / partial / error / unavailable / login needed / forbidden use <StateBox>, never a
 *            silent blank and never invented data.
 * Server-safe (no hooks): usable from server and client components.
 */
import type { ReactNode } from "react";

type Width = "wide" | "detail" | "text" | "auth";
const WIDTH: Record<Width, string> = { wide: "max-w-7xl", detail: "max-w-4xl", text: "max-w-3xl", auth: "max-w-md" };

export const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1";
export const btnPrimary = `inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
export const btnSecondary = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:border-emerald-300 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
export const btnDanger = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
export const inputCls = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-gray-50";
export const cardCls = "rounded-xl border border-gray-200 bg-white shadow-sm";

export function PageContainer({ width = "wide", className = "", children }: { width?: Width; className?: string; children: ReactNode }) {
  return <div className={`mx-auto w-full ${WIDTH[width]} px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

/** Page title block. `back` = link to the parent list; `actions` sit on the right (wrap under the title on phones). */
export function PageHeader({ title, description, back, actions, eyebrow }: {
  title: ReactNode; description?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode; eyebrow?: ReactNode;
}) {
  return (
    <div className="pt-6 pb-5 sm:pt-8" data-page-header="">
      {back && (
        <a href={back.href} className={`mb-3 inline-flex items-center gap-1 rounded text-[13px] text-gray-500 hover:text-gray-800 ${focusRing}`}>
          <span aria-hidden="true">←</span> {back.label}
        </a>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <div className="mb-1 text-xs font-semibold text-emerald-700">{eyebrow}</div>}
          <h1 className="break-words text-2xl font-extrabold tracking-tight text-gray-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function SectionTitle({ children, action, id, as: Tag = "h2" }: { children: ReactNode; action?: ReactNode; id?: string; as?: "h2" | "h3" }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <Tag id={id} className="flex items-center gap-2 text-base font-bold text-gray-900">
        <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-emerald-600" />
        {children}
      </Tag>
      {action}
    </div>
  );
}

export function Card({ children, className = "", as: Tag = "div", ...rest }: { children: ReactNode; className?: string; as?: "div" | "section" | "article" | "ul" } & Record<string, unknown>) {
  return <Tag className={`${cardCls} ${className}`} {...rest}>{children}</Tag>;
}

type StateKind = "empty" | "error" | "partial" | "unavailable" | "login" | "forbidden" | "loading" | "info" | "success";
const STATE_STYLE: Record<StateKind, { box: string; icon: string; role: "status" | "alert" }> = {
  empty:       { box: "border-gray-200 bg-white text-gray-600",        icon: "○", role: "status" },
  loading:     { box: "border-gray-200 bg-white text-gray-500",        icon: "…", role: "status" },
  info:        { box: "border-gray-200 bg-white text-gray-600",        icon: "ℹ", role: "status" },
  success:     { box: "border-emerald-200 bg-emerald-50 text-emerald-800", icon: "✓", role: "status" },
  unavailable: { box: "border-gray-200 bg-white text-gray-600",        icon: "⚠", role: "status" },
  partial:     { box: "border-amber-200 bg-amber-50 text-amber-800",   icon: "⚠", role: "status" },
  login:       { box: "border-emerald-200 bg-emerald-50/60 text-gray-700", icon: "🔒", role: "status" },
  forbidden:   { box: "border-amber-200 bg-amber-50 text-amber-900",   icon: "⛔", role: "alert" },
  error:       { box: "border-red-200 bg-red-50 text-red-800",         icon: "⚠", role: "alert" },
};

/** One box for every non-content state. Text only says what the user can know/do — no internal error details. */
export function StateBox({ kind, title, children, action, compact = false }: {
  kind: StateKind; title?: ReactNode; children?: ReactNode; action?: ReactNode; compact?: boolean;
}) {
  const s = STATE_STYLE[kind];
  return (
    <div role={s.role} data-state={kind}
      className={`flex flex-col items-center gap-2 rounded-xl border text-center ${s.box} ${compact ? "px-4 py-5" : "px-6 py-10"}`}>
      <span aria-hidden="true" className="text-xl leading-none opacity-70">{s.icon}</span>
      {title && <p className="text-sm font-semibold">{title}</p>}
      {children && <div className="max-w-md text-sm opacity-90">{children}</div>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Link tabs (each tab is a URL, works without JS); the current one has aria-current="page". */
export function LinkTabs({ items, label }: { items: { href: string; label: ReactNode; active: boolean; count?: number }[]; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto border-b border-gray-200 px-4 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }}>
      <ul className="flex min-w-max gap-1">
        {items.map((t) => (
          <li key={t.href}>
            <a href={t.href} aria-current={t.active ? "page" : undefined}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${focusRing} ${
                t.active ? "border-emerald-600 text-emerald-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}>
              {t.label}
              {typeof t.count === "number" && <span className="rounded-full bg-gray-100 px-1.5 text-[11px] font-bold text-gray-500">{t.count}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Previous / next page links for paged lists (URL based). Hidden when there is a single page. */
export function Pager({ page, hasPrev, hasNext, hrefFor, isKo }: { page: number; hasPrev: boolean; hasNext: boolean; hrefFor: (p: number) => string; isKo: boolean }) {
  if (!hasPrev && !hasNext) return null;
  return (
    <nav aria-label={isKo ? "페이지 이동" : "Pagination"} className="mt-6 flex items-center justify-center gap-3">
      {hasPrev ? <a href={hrefFor(page - 1)} rel="prev" className={btnSecondary}>← {isKo ? "이전" : "Previous"}</a> : <span className={`${btnSecondary} pointer-events-none opacity-40`} aria-hidden="true">← {isKo ? "이전" : "Previous"}</span>}
      <span className="text-sm font-semibold tabular-nums text-gray-600" aria-current="page">{page}</span>
      {hasNext ? <a href={hrefFor(page + 1)} rel="next" className={btnSecondary}>{isKo ? "다음" : "Next"} →</a> : <span className={`${btnSecondary} pointer-events-none opacity-40`} aria-hidden="true">{isKo ? "다음" : "Next"} →</span>}
    </nav>
  );
}
