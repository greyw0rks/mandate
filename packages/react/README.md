# @mandate/react

React context, provider and hooks for MANDATE integrations.

```tsx
import { MandateProvider, useMandateMe } from "@mandate/react";

export function App() {
  return (
    <MandateProvider options={{ baseUrl: "https://your-mandate-host", apiKey: "mdt_live_..." }}>
      <AccountBadge />
    </MandateProvider>
  );
}

function AccountBadge() {
  const { data, loading, error, refresh } = useMandateMe();
  if (loading) return <span>Checking MANDATE…</span>;
  if (error) return <button onClick={() => void refresh()}>Retry</button>;
  return <span>{data?.account.label}</span>;
}
```

Keep the API key server-side. In browser apps, call your own backend route that proxies to
MANDATE rather than embedding a `mdt_live_*` secret in client code.
