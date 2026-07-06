import { POSTER_KEY, type AssetStorageAdapter, type MediaPosterAsset } from "./assetTypes";

/**
 * IndexedDbAssetStorage —— 手写轻量 wrapper，无依赖。
 *
 * DB: lumi-assets / store: media-posters / keyPath: posterKey
 * ponytail: 任何步骤失败都 resolve(null) 或静默，不抛——缩略图是增强不是前置。
 */

const DB_NAME = "lumi-assets";
const DB_VERSION = 1;
const STORE = "media-posters";

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") { resolve(null); return; }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "posterKey" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export class IndexedDbAssetStorage implements AssetStorageAdapter {
  private dbPromise: Promise<IDBDatabase | null>;

  constructor() {
    this.dbPromise = openDb();
  }

  async getPoster(mediaId: string): Promise<MediaPosterAsset | null> {
    const db = await this.dbPromise;
    if (!db) return null;
    return tx<MediaPosterAsset>(db, "readonly", (s) => s.get(POSTER_KEY(mediaId)));
  }

  async savePoster(asset: MediaPosterAsset): Promise<void> {
    const db = await this.dbPromise;
    if (!db) return;
    await tx(db, "readwrite", (s) => s.put(asset));
  }

  async removePoster(mediaId: string): Promise<void> {
    const db = await this.dbPromise;
    if (!db) return;
    await tx(db, "readwrite", (s) => s.delete(POSTER_KEY(mediaId)));
  }

  async clearPosters(): Promise<void> {
    const db = await this.dbPromise;
    if (!db) return;
    await tx(db, "readwrite", (s) => s.clear());
  }
}

export const assetStorage = new IndexedDbAssetStorage();
