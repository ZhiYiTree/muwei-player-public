import { useEffect, useState } from "react";
import { assetStorage } from "./indexedDbAssetStorage";
import { DEFAULT_TINT, type MediaPosterAsset } from "./assetTypes";

/**
 * useMediaPoster —— 根据 mediaId 读取缩略图，返回 object URL + tint。
 *
 * ponytail: 读取失败/无 poster 时返回 null + tint fallback。
 * object URL 在组件卸载时自动 revoke。
 */
export function useMediaPoster(mediaId: string | null, posterTint?: string): { url: string | null; tint: string } {
  const [url, setUrl] = useState<string | null>(null);
  const [tint, setTint] = useState<string>(posterTint || DEFAULT_TINT);

  useEffect(() => {
    let revoked = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setTint(posterTint || DEFAULT_TINT);

    if (!mediaId) return;

    void (async () => {
      const asset: MediaPosterAsset | null = await assetStorage.getPoster(mediaId);
      if (revoked || !asset) return;
      objectUrl = URL.createObjectURL(asset.blob);
      setUrl(objectUrl);
      setTint(asset.tint);
    })();

    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId, posterTint]);

  return { url, tint };
}
