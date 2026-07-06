import { useState } from "react";

export function ErrorBoundary({ children }: { children: React.ReactNode }) {
  const [err, setErr] = useState<Error | null>(null);
  if (err) return (
    <div style={{ padding: 40, color: "#ffb4ad", fontFamily: "monospace", whiteSpace: "pre-wrap" }}>
      <h2>Player Error</h2>
      <p>{err.message}</p>
      <pre>{err.stack}</pre>
    </div>
  );
  try {
    return <>{children}</>;
  } catch (e: any) {
    setErr(e);
    return null;
  }
}
