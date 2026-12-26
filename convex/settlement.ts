"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";

type MaintenanceResponse = {
  ok?: boolean;
  status?: string;
  settled?: boolean;
  txHash?: string;
  settlement?: { batchNo?: string; payouts?: unknown[] };
  error?: { message?: string };
};

export const runSettlement = internalAction({
  args: {},
  handler: async (ctx) => {
    if (process.env.MANDATE_AUTO_SETTLE_ENABLED?.trim() === "false") {
      return { ok: true, status: "disabled" as const };
    }
    const appUrl = (process.env.MANDATE_APP_URL ?? "").trim().replace(/\/+$/, "");
    const secret = (process.env.MANDATE_MAINTENANCE_SECRET ?? "").trim();
    if (!appUrl || !secret) {
      return { ok: false, status: "not_configured" as const };
    }

    const startedAt = new Date().toISOString();
    let status: "settled" | "idle" | "failed" = "failed";
    let detail = "Settlement request failed.";
    let txHash: string | undefined;
    let batchNo: string | undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 55_000);
    try {
      const response = await fetch(`${appUrl}/api/v1/maintenance/settlement`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-mandate-maintenance-secret": secret,
          "user-agent": "MANDATE-Automation/1.0",
        },
        body: "{}",
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as
        | MaintenanceResponse
        | null;
      if (response.ok) {
        if (
          payload?.settled === false ||
          payload?.status === "idle" ||
          payload?.status === "nothing_due"
        ) {
          status = "idle";
          detail = "No unsettled merchant entitlements.";
        } else {
          status = "settled";
          txHash = payload?.txHash;
          batchNo = payload?.settlement?.batchNo;
          detail = `Settled batch ${batchNo ?? "unknown"} with ${
            payload?.settlement?.payouts?.length ?? 0
          } merchant payout(s).`;
        }
      } else if (response.status === 409) {
        status = "idle";
        detail = payload?.error?.message ?? "No unsettled merchant entitlements.";
      } else {
        detail =
          payload?.error?.message ??
          `Maintenance endpoint responded with HTTP ${response.status}.`;
      }
    } catch (cause) {
      detail = cause instanceof Error ? cause.message : "Settlement request failed.";
    } finally {
      clearTimeout(timer);
    }

    await ctx.runMutation(internal.automation.record, {
      kind: "settlement",
      status,
      detail,
      startedAt,
      finishedAt: new Date().toISOString(),
      ...(txHash ? { txHash } : {}),
      ...(batchNo ? { batchNo } : {}),
    });
    return { ok: status !== "failed", status, detail };
  },
});
