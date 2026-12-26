"use client";

import { Loader2 } from "lucide-react";
import { MandateMark } from "./Brand";

export function LiveSyncOverlay({
  error,
  contractId,
  onRetry,
  onUseDemo,
}: {
  error: string | null;
  contractId?: string;
  onRetry: () => void;
  onUseDemo?: () => void;
}) {
  return (
    <div className="live-sync" role="status" aria-live="polite">
      <div className="live-sync__card">
        <span className="live-sync__mark">
          <MandateMark size={34} />
        </span>
        <strong>{error ? "Stellar testnet unreachable" : "Syncing Stellar testnet ledger"}</strong>
        <p>
          {error
            ? "The live read did not complete, so the app is holding off rather than showing demo data. Nothing was changed."
            : "Reading the contract, vault, mandates and pending approvals from Soroban."}
        </p>
        {error ? (
          <code className="live-sync__detail">{error}</code>
        ) : contractId ? (
          <code className="live-sync__detail">{contractId}</code>
        ) : null}
        {error ? (
          <div className="live-sync__actions">
            <button type="button" className="btn btn-lime" onClick={onRetry}>
              Retry live sync
            </button>
            {onUseDemo ? (
              <button type="button" className="btn btn-quiet" onClick={onUseDemo}>
                Continue with demo account
              </button>
            ) : null}
          </div>
        ) : (
          <Loader2 size={18} className="spin" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
