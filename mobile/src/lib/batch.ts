export type BatchResult = { done: number; failed: { id: string; title: string; error: string }[]; stoppedEarly: boolean };

/**
 * Runs `job` for each item one at a time (to keep cost and rate limits predictable).
 * A failure on one item is recorded and the batch continues, except for errors where
 * every later call would fail too (service not configured, server unreachable, rate limited).
 */
export async function runSequential<T extends { id: string; title: string }>(
  items: T[],
  job: (item: T) => Promise<unknown>,
  onProgress?: (completed: number, total: number) => void,
): Promise<BatchResult> {
  const result: BatchResult = { done: 0, failed: [], stoppedEarly: false };
  for (let i = 0; i < items.length; i++) {
    onProgress?.(i, items.length);
    try {
      await job(items[i]);
      result.done++;
    } catch (e: any) {
      result.failed.push({ id: items[i].id, title: items[i].title, error: e?.message ?? String(e) });
      const status = e?.status;
      if (status === 0 || status === 401 || status === 429 || status === 503) {
        result.stoppedEarly = true;
        break;
      }
    }
  }
  onProgress?.(items.length, items.length);
  return result;
}
