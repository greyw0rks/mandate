"use client";

import { useMandate } from "@/lib/store";
import { Ban, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from "lucide-react";
import { money, shortHash } from "@/lib/format";
import type { ChargeResult } from "@/lib/types";

export function ChargeResultCard({
  result,
  merchantName,
}: {
  result: ChargeResult;
  merchantName: string;
}) {
  const { mode } = useMandate();
  const isApproved = result.ok;
  const isPending = result.status === "pending";
  const tone = isApproved ? "approved" : isPending ? "pending" : "declined";
  return (
    <div
      className={`checkout-result checkout-result--${tone}`}
      role="status"
    >
      <span className="checkout-result-icon">
        {isApproved ? (
          <CheckCircle2 size={22} />
        ) : isPending ? (
          <Clock3 size={21} />
        ) : result.code === "duplicate" ? (
          <RefreshCw size={21} />
        ) : (
          <Ban size={21} />
        )}
      </span>
      <div>
        <span>
          {isApproved
            ? "Payment successful"
            : isPending
              ? "Payment pending"
            : result.code === "duplicate"
              ? "Already processed"
              : "Payment declined"}
        </span>
        <strong>{result.title}</strong>
        <p>{result.reason}</p>
        <div className="checkout-result-meta">
          <span>
            Vault balance: <strong>{money(result.balanceAfter, 2)} USDC</strong>
          </span>
          <span>
            {merchantName} entitlement: <strong>{money(result.merchantBalanceAfter, 2)} USDC</strong>
          </span>
          {result.charge?.txHash && (
            <span>
              {mode === "demo" ? "Browser simulation" :
                <a href={`https://stellar.expert/explorer/testnet/tx/${result.charge.txHash}`} target="_blank" rel="noreferrer">
                  View on Stellar · {shortHash(result.charge.txHash)}
                </a>}
            </span>
          )}
        </div>
        {!isApproved && !isPending && result.code !== "invalid" && result.code !== "duplicate" && (
          <em>
            <ShieldCheck size={13} /> Customer balance unchanged · no funds moved
          </em>
        )}
        {isPending && (
          <em>
            <ShieldCheck size={13} /> Awaiting verification · balances may be out of date
          </em>
        )}
      </div>
    </div>
  );
}
