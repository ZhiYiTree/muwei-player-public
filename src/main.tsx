import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { AppErrorBoundary } from "./app/AppErrorBoundary";
import { getRuntimeDiagnostics } from "./features/diagnostics/runtimeDiagnostics";
import { getGlassOpticsDiagnostics } from "./features/glass/glassOpticsDiagnostics";
import "./styles/tokens.css";
import "./styles/glass-tokens.css";
import "./styles/glass-base.css";
import "./styles/global.css";
import "./styles/motion.css";
import "./styles/glass-motion.css";

Object.defineProperty(window, "__lumiDiagnostics", { value: getRuntimeDiagnostics, configurable: false });
Object.defineProperty(window, "__lumiGlassDiagnostics", { value: getGlassOpticsDiagnostics, configurable: false });

createRoot(document.getElementById("root")!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
