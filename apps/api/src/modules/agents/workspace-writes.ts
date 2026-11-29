export class WorkspaceWrites {
  private tails = new Map<string, Promise<void>>();
  async run<T>(path: string, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(path) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const tail = previous.then(() => gate);
    this.tails.set(path, tail);
    let abort!: () => void;
    try {
      await new Promise<void>((resolve, reject) => {
        abort = () => reject(signal.reason ?? new Error("执行已取消"));
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) abort(); else void previous.then(resolve, reject);
      });
      signal.throwIfAborted();
      return await work();
    } finally {
      signal.removeEventListener("abort", abort); release();
      void tail.then(() => { if (this.tails.get(path) === tail) this.tails.delete(path); });
    }
  }
}
