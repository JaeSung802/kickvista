"use client";

/**
 * Fan vote — pick home / draw / away before kick-off, no points. Results show once you have voted or voting has
 * closed, so a pick is not swayed by the crowd. Data comes from /api/match-votes (the match page itself is cached).
 */
import { useEffect, useState } from "react";
import { TeamLogo } from "@/components/ui/TeamLogo";

type Pick = "HOME" | "DRAW" | "AWAY";
type Stats = Record<Pick, number> & { total: number };

interface FanVoteProps {
  matchId: number;
  homeName: string;
  awayName: string;
  homeLogo?: string;
  awayLogo?: string;
  /** Scheduled and not started (the server checks again on every vote). */
  isOpen: boolean;
  locale: "ko" | "en";
  loginUrl: string;
}

export default function FanVote({ matchId, homeName, awayName, homeLogo, awayLogo, isOpen, locale, loginUrl }: FanVoteProps) {
  const isKo = locale === "ko";
  const [stats, setStats] = useState<Stats | null>(null);
  const [myPick, setMyPick] = useState<Pick | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [saving, setSaving] = useState<Pick | null>(null);
  const [closed, setClosed] = useState(!isOpen);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/match-votes?matchId=${matchId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { stats: Stats; myPick: Pick | null; signedIn: boolean }) => {
        if (!alive) return;
        setStats(d.stats); setMyPick(d.myPick); setSignedIn(d.signedIn); setState("ready");
      })
      .catch(() => alive && setState("error"));
    return () => { alive = false; };
  }, [matchId]);

  async function vote(pick: Pick) {
    if (saving || pick === myPick) return;
    setSaving(pick); setMessage(null);
    try {
      const r = await fetch("/api/match-votes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, pick }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) { setStats(d.stats); setMyPick(d.myPick); return; }
      if (d.code === "closed") { setClosed(true); setMessage(isKo ? "킥오프가 지나 투표가 마감되었습니다." : "Kick-off has passed — voting is closed."); }
      else if (d.code === "login_required") setSignedIn(false);
      else if (d.code === "banned") setMessage(isKo ? "이용이 제한된 계정입니다." : "This account is restricted.");
      else setMessage(isKo ? "투표를 저장하지 못했습니다. 다시 시도해 주세요." : "Could not save your vote. Please try again.");
    } catch {
      setMessage(isKo ? "투표를 저장하지 못했습니다. 다시 시도해 주세요." : "Could not save your vote. Please try again.");
    } finally {
      setSaving(null);
    }
  }

  const showResults = state === "ready" && (myPick !== null || closed);
  const total = stats?.total ?? 0;
  const pct = (p: Pick) => (stats && total > 0 ? Math.round((stats[p] / total) * 100) : 0);
  const leader = stats && total > 0 ? (["HOME", "DRAW", "AWAY"] as Pick[]).reduce((a, b) => (stats[b] > stats[a] ? b : a)) : null;

  if (state === "error") return null; // an optional extra: no card rather than an error box on every match
  // A finished or started match nobody voted on: no card at all rather than a row of 0%.
  if (closed && state === "ready" && total === 0 && !message) return null;

  const options: { pick: Pick; label: string; logo?: string; isDraw?: boolean }[] = [
    { pick: "HOME", label: homeName, logo: homeLogo },
    { pick: "DRAW", label: isKo ? "무승부" : "Draw", isDraw: true },
    { pick: "AWAY", label: awayName, logo: awayLogo },
  ];

  return (
    <section className="card overflow-hidden" aria-labelledby={`fan-vote-${matchId}`}>
      <div className="flex items-baseline justify-between gap-3 px-4 pt-4">
        <h3 id={`fan-vote-${matchId}`} className="text-sm font-bold text-gray-900">{isKo ? "팬 투표" : "Fan vote"}</h3>
        <span className="text-[11px] text-gray-400">
          {closed ? (isKo ? "투표 마감" : "Closed") : (isKo ? "킥오프 전까지 변경 가능" : "Change it until kick-off")}
        </span>
      </div>
      <p className="px-4 pt-1 text-[13px] text-gray-500">
        {showResults
          ? (isKo ? `${total.toLocaleString()}명이 참여했어요` : `${total.toLocaleString()} ${total === 1 ? "vote" : "votes"}`)
          : (isKo ? "누가 이길까요?" : "Who wins?")}
      </p>

      <div className="grid grid-cols-3 gap-2 p-4" role="group" aria-label={isKo ? "승부 선택" : "Pick a result"}>
        {options.map((o) => {
          const mine = myPick === o.pick;
          const p = pct(o.pick);
          const inner = (
            <>
              {o.isDraw ? (
                <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 font-score text-lg font-bold text-gray-500">=</span>
              ) : (
                <TeamLogo logo={o.logo} name={o.label} size={32} />
              )}
              <span className="line-clamp-2 min-h-[2.2em] text-[12px] font-semibold leading-tight text-gray-800 break-keep">{o.label}</span>
              {showResults && (
                <>
                  <span className={`font-score text-2xl font-bold leading-none tabular-nums ${o.pick === leader ? "text-emerald-600" : "text-gray-900"}`}>{p}%</span>
                  <span className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                    <span className={`block h-full rounded-full ${o.pick === leader ? "bg-emerald-500" : "bg-gray-300"}`} style={{ width: `${p}%` }} />
                  </span>
                </>
              )}
              {mine && <span className="text-[10px] font-bold text-emerald-700">{isKo ? "내 선택" : "Your pick"}</span>}
            </>
          );
          const cls = `flex h-full flex-col items-center gap-2 rounded-xl px-2 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
            mine ? "bg-emerald-50 ring-2 ring-emerald-500" : "bg-white ring-1 ring-gray-200 hover:ring-emerald-300"
          } ${saving === o.pick ? "opacity-60" : ""}`;

          if (state !== "ready" || closed) return <div key={o.pick} className={cls.replace("hover:ring-emerald-300", "")}>{inner}</div>;
          if (!signedIn) return <a key={o.pick} href={loginUrl} className={`${cls} no-underline`}>{inner}</a>;
          return (
            <button key={o.pick} type="button" onClick={() => vote(o.pick)} aria-pressed={mine} disabled={saving !== null} className={cls}>
              {inner}
            </button>
          );
        })}
      </div>

      {(message || (state === "ready" && !signedIn && !closed)) && (
        <p role={message ? "alert" : undefined} className="border-t border-gray-100 px-4 py-2.5 text-[12px] text-gray-500">
          {message ?? (isKo ? "로그인하면 투표할 수 있어요." : "Sign in to vote.")}
        </p>
      )}
    </section>
  );
}
