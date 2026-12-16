"use client";

import { useState, useTransition } from "react";
import { updateReportStatus, type ReportStatus } from "@/lib/community/reportActions";

interface ReportStatusActionsProps {
  reportId: string;
  reportType: "post" | "comment";
  status: string;
  isKo: boolean;
}

const ACTIONS: {
  status: ReportStatus;
  ko: string;
  en: string;
  background: string;
  color: string;
  border: string;
}[] = [
  { status: "reviewed",  ko: "검토됨", en: "Reviewed", background: "rgba(59,130,246,0.1)",   color: "#3b82f6", border: "1px solid rgba(59,130,246,0.25)" },
  { status: "actioned",  ko: "조치됨", en: "Actioned", background: "rgba(34,197,94,0.1)",    color: "var(--accent)", border: "1px solid rgba(34,197,94,0.25)" },
  { status: "dismissed", ko: "기각",   en: "Dismiss",  background: "rgba(139,148,158,0.08)", color: "var(--text-secondary)", border: "1px solid rgba(139,148,158,0.2)" },
  { status: "open",      ko: "재개",   en: "Reopen",   background: "rgba(239,68,68,0.08)",   color: "#ef4444", border: "1px solid rgba(239,68,68,0.2)" },
];

/**
 * Status buttons for one report row. On success the server action's
 * revalidatePath refreshes the list; on failure a generic message is shown
 * (never the raw database error).
 */
export default function ReportStatusActions({ reportId, reportType, status, isKo }: ReportStatusActionsProps) {
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function changeStatus(next: ReportStatus) {
    setFailed(false);
    startTransition(async () => {
      try {
        const result = await updateReportStatus(reportId, reportType, next);
        if (result.error) setFailed(true);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
        {ACTIONS.filter((a) => a.status !== status).map((a) => (
          <button
            key={a.status}
            type="button"
            onClick={() => changeStatus(a.status)}
            disabled={isPending}
            style={{
              background: a.background, color: a.color,
              border: a.border, borderRadius: 5,
              padding: "4px 8px", fontSize: 11, fontWeight: 600,
              cursor: isPending ? "default" : "pointer", whiteSpace: "nowrap",
              opacity: isPending ? 0.6 : 1,
            }}
          >
            {isKo ? a.ko : a.en}
          </button>
        ))}
      </div>
      {failed && (
        <p role="alert" style={{ color: "#b91c1c", fontSize: 11, margin: "4px 0 0" }}>
          {isKo
            ? "상태 변경에 실패했습니다. 잠시 후 다시 시도해 주세요."
            : "Failed to update status. Please try again later."}
        </p>
      )}
    </div>
  );
}
