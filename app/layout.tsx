import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "@fontsource-variable/manrope";
import "@fontsource-variable/geist";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import { MandateProvider } from "@/lib/store";
import { WalletProvider } from "@/lib/wallet";
import { getChainPresence } from "@/lib/stellar/config";
import { OnboardingHost } from "@/components/OnboardingHost";

export const metadata: Metadata = {
  title: "MANDATE — Payments on your terms",
  description:
    "Programmable payment codes with enforceable spending rules, AI agent delegation and consolidated merchant settlement on Stellar.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#10291b",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  const presence = getChainPresence();

  return (
    <html lang="en">
      <body>
        <WalletProvider>
          <MandateProvider initialPresence={presence}>
            {children}
            <OnboardingHost />
          </MandateProvider>
        </WalletProvider>
      </body>
    </html>
  );
}
