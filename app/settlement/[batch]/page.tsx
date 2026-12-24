import { SettlementDetailClient } from "@/components/SettlementDetailClient";

export default async function SettlementBatchPage({
  params,
}: {
  params: Promise<{ batch: string }>;
}) {
  const { batch } = await params;
  return <SettlementDetailClient batchId={decodeURIComponent(batch)} />;
}
