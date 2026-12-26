"use client";

import { useEffect, useState } from "react";

interface AutomationRun {
  id: string;
  kind: string;
  status: string;
  detail: string;
  txHash?: string;
  batchNo?: string;
  startedAt: string;
  finishedAt: string;
}

interface AutomationStatus {
  enabled: boolean;
  intervalMinutes: number;
  lastRun: AutomationRun | null;
}

export function useSettlementAutomation(live: boolean) {
  const [status, setStatus] = useState<AutomationStatus | null>();
  useEffect(() => {
    setStatus(undefined);
    if (!live) return;
    const controller = new AbortController();
    fetch("/api/v1/settlements/automation", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setStatus(data?.automation ?? null); })
      .catch(() => { if (!controller.signal.aborted) setStatus(null); });
    return () => controller.abort();
  }, [live]);
  const automation = live ? status : null;
  const schedule = !live ? "Browser simulation. Only manual demo payouts are available."
    : automation === undefined ? "Checking scheduled settlement status…"
    : !automation ? "Schedule unavailable. Check again before starting a manual batch."
    : automation.enabled ? `Scheduled every ${automation.intervalMinutes} minutes by Convex.`
    : "Scheduled settlement is disabled. Manual batches remain available.";
  return { automation, schedule };
}
