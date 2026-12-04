export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface StorageChangeLike {
  newValue?: unknown;
  oldValue?: unknown;
}

export type StorageChangeListener = (
  changes: Record<string, StorageChangeLike>,
  areaName: string,
) => void;

export interface TabLike {
  url?: string;
}

export interface WebExtApi {
  storage: {
    local: StorageAreaLike;
    onChanged: {
      addListener(listener: StorageChangeListener): void;
      removeListener(listener: StorageChangeListener): void;
    };
  };
  tabs?: {
    query(queryInfo: { active: boolean; currentWindow: boolean }): Promise<TabLike[]>;
  };
}

/**
 * Returns the WebExtension API namespace (`browser` on Firefox/Zen, `chrome` elsewhere).
 */
export function getWebExt(): WebExtApi | null {
  const root = globalThis as unknown as {
    browser?: WebExtApi;
    chrome?: WebExtApi;
  };
  return root.browser ?? root.chrome ?? null;
}
