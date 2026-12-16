"use client";

import { useState, useTransition } from "react";
import { adminBtn } from "@/components/admin/AdminUi";
import { updateReportStatus, type ReportStatus } from "@/lib/community/reportActions";

interface ReportStatusActionsProps {
  reportId: string;
  reportType: "post" | "comment";
  status: string;
  isKo: boolean;
}

const ACTIONS: { status: ReportStatus; ko: string; en: string; cls: string }[] = [
  { status: "reviewed",  ko: "검토됨", en: "Reviewed", cls: "text-blue-700" },
  { status: "actioned",  ko: "조치됨", en: "Actioned", cls: "text-emerald-700" },
  { status: "dismissed", ko: "기각",   en: "Dismiss",  cls: "text-gray-600" },
  { status: "open",      ko: "재개",   en: "Reopen",   cls: "text-red-600" },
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
    <div className="w-full">
      <div className="flex flex-wrap gap-1.5">
        {ACTIONS.filter((a) => a.status !== status).map((a) => (
          <button key={a.status} type="button" onClick={() => changeStatus(a.status)} disabled={isPending} className={`${adminBtn} ${a.cls}`}>
            {isKo ? a.ko : a.en}
          </button>
        ))}
      </div>
      {failed && (
        <p role="alert" className="mt-1.5 text-xs text-red-700">
          {isKo
            ? "상태 변경에 실패했습니다. 잠시 후 다시 시도해 주세요."
            : "Failed to update status. Please try again later."}
        </p>
      )}
    </div>
  );
}
