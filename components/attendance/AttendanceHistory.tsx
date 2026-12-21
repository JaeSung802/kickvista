"use client";

import { useState } from "react";
import { ChevronRightIcon } from "@/components/ui/icons";
import { focusRing } from "@/components/ui/kv";

interface HistoryEntry {
  date: string;       // "YYYY-MM-DD"
  checkedIn: boolean;
  streakDay: number;
  pointsEarned: number;
}

interface AttendanceHistoryProps {
  /** one entry per day, 1st of last month to today */
  history: HistoryEntry[];
  locale: "ko" | "en";
  /** today's check-in day (UTC date, YYYY-MM-DD); defaults to the last day of the history */
  today?: string;
}

const t = {
  en: {
    subtitle: "A new day starts at 9:00 AM KST",
    today: "Today",
    todayOpen: "not checked in yet",
    checkedDays: "Days checked in",
    days: "days",
    empty: "No check-ins this month.",
    prev: "Previous month",
    next: "Next month",
    weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    note: "For reference only. Streaks and rewards use the check-in records shown in the check-in card.",
    checked: "Checked In",
    missed: "Missed",
  },
  ko: {
    subtitle: "매일 오전 9시(KST)에 날짜가 바뀝니다",
    today: "오늘",
    todayOpen: "아직 출석 전",
    checkedDays: "출석한 날",
    days: "일",
    empty: "이 달에는 출석 기록이 없습니다.",
    prev: "이전 달",
    next: "다음 달",
    weekdays: ["일", "월", "화", "수", "목", "금", "토"],
    note: "기록 확인용입니다. 연속 출석과 보상은 출석 체크 카드의 기록 기준입니다.",
    checked: "출석",
    missed: "미출석",
  },
};

export default function AttendanceHistory({ history, locale, today }: AttendanceHistoryProps) {
  const tx = t[locale];

  const byDate = new Map(history.map((d) => [d.date, d]));
  const months = [...new Set(history.map((d) => d.date.slice(0, 7)))].sort();
  const todayDate = today ?? [...byDate.keys()].sort().at(-1) ?? null;

  const [picked, setPicked] = useState<string | null>(null);
  const month = picked && months.includes(picked) ? picked : months.at(-1);
  if (!month) return null;
  const monthIndex = months.indexOf(month);

  // UTC throughout, so the reader's time zone never shifts a day.
  const [year, monthNo] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, monthNo - 1, 1));
  const monthLabel = firstDay.toLocaleDateString(locale === "ko" ? "ko-KR" : "en-US", { year: "numeric", month: "long", timeZone: "UTC" });
  const dayCount = new Date(Date.UTC(year, monthNo, 0)).getUTCDate();

  // No streak or point totals here: these rows include check-ins from before
  // the trusted records (policy A), so only the days are shown.
  const checkedDays = history.filter((d) => d.checkedIn && d.date.startsWith(month)).length;

  const navButton = (target: string | undefined, label: string, flip: boolean) => (
    <button
      type="button"
      aria-label={label}
      disabled={!target}
      onClick={() => setPicked(target ?? null)}
      className={`tap flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30 ${focusRing}`}
    >
      <ChevronRightIcon className={`h-4 w-4 ${flip ? "rotate-180" : ""}`} />
    </button>
  );

  return (
    <div className="card p-5 flex flex-col gap-4">
      {/* Month switcher */}
      <div className="flex items-center justify-between">
        {navButton(months[monthIndex - 1], tx.prev, true)}
        <p aria-live="polite" className="text-base font-bold text-gray-900">{monthLabel}</p>
        {navButton(months[monthIndex + 1], tx.next, false)}
      </div>

      {/* Calendar grid */}
      {/* Today = amber ring + label (independent of check-in); green fill = a recorded check-in only. */}
      <div className="grid grid-cols-7 gap-y-4 pb-3 text-xs">
        {tx.weekdays.map((w, i) => (
          <span key={w} aria-hidden="true" className={`text-center font-semibold ${i === 0 ? "text-red-500" : i === 6 ? "text-blue-500" : "text-gray-500"}`}>
            {w}
          </span>
        ))}
        {Array.from({ length: dayCount }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, "0")}`;
          const entry = byDate.get(date);
          const isToday = date === todayDate;
          const status = !entry ? null : entry.checkedIn ? tx.checked : isToday ? tx.todayOpen : tx.missed;
          return (
            <div key={date} className="relative flex justify-center" style={i === 0 ? { gridColumnStart: firstDay.getUTCDay() + 1 } : undefined}>
              <div
                role="img"
                title={date}
                aria-label={[date, isToday && tx.today, status].filter(Boolean).join(" · ")}
                aria-current={isToday ? "date" : undefined}
                className={`h-9 w-9 rounded-full flex items-center justify-center cursor-default ${
                  !entry
                    ? "text-gray-400"
                    : entry.checkedIn
                      ? "bg-emerald-500 text-white font-semibold"
                      : isToday
                        ? "bg-white text-gray-800 font-black border border-amber-300"
                        : "bg-gray-100 text-gray-400 font-semibold border border-gray-200"
                } ${isToday ? "ring-2 ring-amber-500 ring-offset-1 ring-offset-white" : ""}`}
              >
                {i + 1}
              </div>
              {isToday && (
                <span className="absolute left-1/2 -translate-x-1/2 top-full mt-1 text-[10px] leading-none font-bold text-amber-700 whitespace-nowrap">
                  {tx.today}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Days checked in this month (display only) */}
      <div className="bg-gray-50 border border-gray-100 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
        <span className="text-xs text-gray-500">{checkedDays === 0 ? tx.empty : tx.checkedDays}</span>
        <span className="text-lg font-black text-gray-800 tabular-nums">
          {checkedDays}
          <span className="text-xs font-medium ml-0.5">{tx.days}</span>
        </span>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span className="text-xs text-gray-500">{tx.checked}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-gray-100 border border-gray-200" />
          <span className="text-xs text-gray-500">{tx.missed}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-white ring-2 ring-amber-500" />
          <span className="text-xs text-gray-500">{tx.today}</span>
        </div>
      </div>
      <p className="text-xs text-gray-400 leading-relaxed">{tx.subtitle}. {tx.note}</p>
    </div>
  );
}
