import type { LoadGuard } from './load-lifecycle';

/**
 * Reads independent parts of the page and, after a pause, only the failed ones once more.
 * `apply` receives what arrived, what is still missing and whether another attempt follows.
 */
export async function loadParts<T>(
  parts: ReadonlyArray<keyof T>,
  readers: { [K in keyof T]: () => Promise<T[K]> },
  guard: LoadGuard,
  apply: (loaded: Partial<T>, missing: Array<keyof T>, retrying: boolean) => void,
  retryAfter = 3_000,
): Promise<void> {
  const read = async (names: ReadonlyArray<keyof T>, retrying: boolean): Promise<Array<keyof T>> => {
    const results = await Promise.allSettled(names.map((name) => readers[name]()));
    if (!guard.isCurrent()) return [];
    const loaded: Partial<T> = {};
    const missing: Array<keyof T> = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') loaded[names[index]] = result.value as T[keyof T];
      else missing.push(names[index]);
    });
    apply(loaded, missing, retrying && missing.length > 0);
    return missing;
  };
  const missing = await read(parts, true);
  if (!missing.length) return;
  await new Promise((resolve) => setTimeout(resolve, retryAfter));
  if (guard.isCurrent()) await read(missing, false);
}
