"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const WALLET_KEY = "mandate-wallet-v1";

let freighterPromise: Promise<typeof import("@stellar/freighter-api")> | null = null;

function loadFreighter() {
  freighterPromise ??= import("@stellar/freighter-api");
  return freighterPromise;
}

export const STELLAR_TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

export interface WalletConnection {
  address: string;
  network: string;
  networkPassphrase: string;
  connectedAt: string;
}

interface WalletContextValue {
  wallet: WalletConnection | null;
  hydrated: boolean;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<WalletConnection | null>;
  disconnect: () => void;
  clearError: () => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

function errorText(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return fallback;
}

function isValidConnection(value: unknown): value is WalletConnection {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<WalletConnection>;
  return (
    typeof candidate.address === "string" &&
    /^G[A-Z2-7]{55}$/.test(candidate.address) &&
    typeof candidate.network === "string" &&
    candidate.networkPassphrase === STELLAR_TESTNET_PASSPHRASE &&
    typeof candidate.connectedAt === "string"
  );
}

function persistWallet(wallet: WalletConnection | null) {
  try {
    if (wallet) {
      window.localStorage.setItem(WALLET_KEY, JSON.stringify(wallet));
    } else {
      window.localStorage.removeItem(WALLET_KEY);
    }
  } catch {
    // Wallet linkage remains valid for the current session.
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<WalletConnection | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generation = useRef(0);

  useEffect(() => {
    const verify = async () => {
      const ticket = ++generation.current;
      let stored: WalletConnection | null = null;
      try {
        const raw = window.localStorage.getItem(WALLET_KEY);
        if (!raw) {
          setWallet(null);
          return;
        }
        const parsed: unknown = JSON.parse(raw);
        if (!isValidConnection(parsed)) throw new Error("Invalid wallet record");
        stored = parsed;
        const freighter = await loadFreighter();
        const status = await freighter.isConnected();
        if (status.error || !status.isConnected) throw new Error("Disconnected");
        const [account, network] = await Promise.all([freighter.getAddress(), freighter.getNetwork()]);
        if (ticket !== generation.current) return;
        if (account.error || network.error || account.address !== stored.address ||
            network.networkPassphrase !== STELLAR_TESTNET_PASSPHRASE) {
          throw new Error("Wallet account or network changed");
        }
        setWallet(stored);
      } catch {
        if (ticket !== generation.current) return;
        setWallet(null);
        persistWallet(null);
        setError("Wallet verification failed. Reconnect your testnet account to continue.");
      } finally {
        if (ticket === generation.current) setHydrated(true);
      }
    };
    const onFocus = () => { void verify(); };
    const onStorage = (event: StorageEvent) => {
      if (event.key === WALLET_KEY || event.key === null) void verify();
    };
    void verify();
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    const timer = window.setInterval(() => {
      if (!document.hidden) void verify();
    }, 30000);
    return () => {
      generation.current++;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const connect = useCallback(async (): Promise<WalletConnection | null> => {
    setConnecting(true);
    setError(null);
    try {
      if (typeof window === "undefined") {
        setError("Wallet connection is only available in the browser.");
        return null;
      }
      const freighter = await loadFreighter();
      const availability = await freighter.isConnected();
      if (availability.error || !Boolean(availability.isConnected)) {
        setError(
          "Freighter isn't available in this browser. Install the extension, or continue with the demo account.",
        );
        return null;
      }
      const access = await freighter.requestAccess();
      if (access.error || !access.address) {
        const raw = errorText(access.error, "");
        setError(
          /declin|reject|denied|cancel/i.test(raw)
            ? "Connection request canceled. Try again, or continue with the demo account."
            : raw || "Freighter did not return an account address. Try again.",
        );
        return null;
      }
      const network = await freighter.getNetwork();
      if (network.error || !network.networkPassphrase) {
        setError(
          errorText(
            network.error,
            "Could not verify the network in Freighter. Open the extension and try again.",
          ),
        );
        return null;
      }
      if (network.networkPassphrase !== STELLAR_TESTNET_PASSPHRASE) {
        setError(
          `Freighter is on ${network.network || "a different network"}, not Stellar Testnet. Switch networks in Freighter and try again.`,
        );
        return null;
      }
      const connection: WalletConnection = {
        address: access.address,
        network: network.network || "TESTNET",
        networkPassphrase: network.networkPassphrase,
        connectedAt: new Date().toISOString(),
      };
      generation.current++;
      setHydrated(true);
      setWallet(connection);
      persistWallet(connection);
      return connection;
    } catch (caught) {
      setError(
        errorText(
          caught,
          "Wallet connection failed. You can still use the demo account.",
        ),
      );
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    generation.current++;
    setHydrated(true);
    setWallet(null);
    setError(null);
    persistWallet(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<WalletContextValue>(
    () => ({
      wallet,
      hydrated,
      connecting,
      error,
      connect,
      disconnect,
      clearError,
    }),
    [wallet, hydrated, connecting, error, connect, disconnect, clearError],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error("useWallet must be used inside WalletProvider");
  }
  return context;
}
