import { diagnosticsService } from "./diagnosticsService";

export function getRuntimeDiagnostics() {
  return diagnosticsService.collect();
}
