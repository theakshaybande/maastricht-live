/**
 * Coalesces concurrent asynchronous requests sharing the same cache key
 * so components or polling hooks never issue duplicate network requests.
 */
export class RequestDeduplicator {
  private readonly inFlight = new Map<string, Promise<unknown>>();

  public run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) {
      return existing;
    }

    const promise = task().finally(() => {
      this.inFlight.delete(key);
    });

    this.inFlight.set(key, promise);
    return promise;
  }

  public isPending(key: string): boolean {
    return this.inFlight.has(key);
  }

  public getPendingCount(): number {
    return this.inFlight.size;
  }
}
