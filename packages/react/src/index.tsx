"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  MandateClient,
  type MandateClientOptions,
  type MandateMeResponse,
} from "@mandate/sdk";

const MandateClientContext = createContext<MandateClient | null>(null);

export interface MandateProviderProps {
  client?: MandateClient;
  options?: MandateClientOptions;
  children: ReactNode;
}

export function MandateProvider({ client, options, children }: MandateProviderProps) {
  const { baseUrl, apiKey, headers, fetchImpl } = options ?? {};
  const resolved = useMemo(() => {
    if (client) return client;
    if (!baseUrl) {
      throw new Error("MandateProvider requires a `client` prop or `options.baseUrl`.");
    }
    return new MandateClient({ baseUrl, apiKey, headers, fetchImpl });
  }, [client, baseUrl, apiKey, headers, fetchImpl]);

  return (
    <MandateClientContext.Provider value={resolved}>
      {children}
    </MandateClientContext.Provider>
  );
}

export function useMandateClient(): MandateClient {
  const client = useContext(MandateClientContext);
  if (!client) {
    throw new Error("useMandateClient must be used inside <MandateProvider>.");
  }
  return client;
}

export interface UseMandateMeResult {
  data: MandateMeResponse | null;
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

export function useMandateMe(): UseMandateMeResult {
  const client = useMandateClient();
  const [data, setData] = useState<MandateMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    client
      .me()
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause : new Error(String(cause)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, nonce]);

  const refresh = useCallback(async () => {
    setNonce((value) => value + 1);
  }, []);

  return { data, loading, error, refresh };
}

export type {
  MandateClientOptions,
  MandateMeResponse,
} from "@mandate/sdk";
export { MandateClient, createMandateClient } from "@mandate/sdk";
