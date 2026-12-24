import { notFound } from "next/navigation";
import { CheckoutClient } from "@/components/CheckoutClient";
import { MERCHANTS } from "@/lib/data";

export function generateStaticParams() {
  return MERCHANTS.map((merchant) => ({ merchant: merchant.id }));
}

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ merchant: string }>;
}) {
  const { merchant } = await params;
  if (!MERCHANTS.some((item) => item.id === merchant)) notFound();
  return <CheckoutClient merchantId={merchant} />;
}
