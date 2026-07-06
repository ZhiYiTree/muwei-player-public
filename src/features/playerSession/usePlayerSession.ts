import { useCallback, useSyncExternalStore } from "react";
import type { PlayerSessionState } from "./playerSessionTypes";
import { playerSessionStore } from "./playerSessionStore";

export function usePlayerSession(): PlayerSessionState {
  return useSyncExternalStore(
    (notify) => playerSessionStore.subscribe(() => notify()),
    () => playerSessionStore.get(),
    () => playerSessionStore.get(),
  );
}

export function usePlayerSessionSelector<T>(selector: (state: PlayerSessionState) => T): T {
  const snapshot = useCallback(() => selector(playerSessionStore.get()), [selector]);
  return useSyncExternalStore(
    (notify) => playerSessionStore.subscribe(() => notify()),
    snapshot,
    snapshot,
  );
}
