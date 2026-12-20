import { storeMode, type StoreMode } from "./config";

/**
 * Picks a store's file or database implementation from `MINDSPARK_STORE`, built on first use. The mode is
 * re-read on each call (cheap) so a test can switch it; the implementation is rebuilt only when it changes.
 */
export function byMode<T>(make: Record<StoreMode, () => T>): () => T {
  let cached: { mode: StoreMode; value: T } | null = null;
  return () => {
    const mode = storeMode();
    if (!cached || cached.mode !== mode) cached = { mode, value: make[mode]() };
    return cached.value;
  };
}
