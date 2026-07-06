import { useEffect, useState } from "react";
import { storage } from "./localStorageAdapter";
import { DEFAULT_PLAYER_PREFS, DEFAULT_SUBTITLE_PREFS, type PlayerPreferences, type SubtitlePreferences } from "./storageTypes";

/**
 * 字幕偏好 + 播放器偏好 hook。
 *
 * 加载时从 storage 恢复，change 时写回 storage。
 * ponytail: 两个独立 hook，状态本地化，写入立即落盘。
 */

export function useSubtitlePreferences() {
  const [prefs, setPrefs] = useState<SubtitlePreferences>(DEFAULT_SUBTITLE_PREFS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void storage.getSubtitlePreferences().then((p) => {
      setPrefs(p);
      setLoaded(true);
    });
  }, []);

  const update = (patch: Partial<SubtitlePreferences>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      void storage.saveSubtitlePreferences(next);
      return next;
    });
  };

  return { prefs, update, loaded };
}

export function usePlayerPreferences() {
  const [prefs, setPrefs] = useState<PlayerPreferences>(DEFAULT_PLAYER_PREFS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void storage.getPlayerPreferences().then((p) => {
      setPrefs(p);
      setLoaded(true);
    });
  }, []);

  const update = (patch: Partial<PlayerPreferences>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      void storage.savePlayerPreferences(next);
      return next;
    });
  };

  return { prefs, update, loaded };
}
