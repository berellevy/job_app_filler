type QueueTask<T> = () => Promise<T>;

type QueueEntry<T> = {
  task: QueueTask<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
};

class AsyncQueue<T> {
  private static instance: AsyncQueue<unknown>;
  private queue: QueueEntry<T>[];
  private running: boolean;

  private constructor() {
    this.queue = [];
    this.running = false;
  }

  public static getInstance(): AsyncQueue<unknown> {
    if (!AsyncQueue.instance) {
      AsyncQueue.instance = new AsyncQueue();
    }
    return AsyncQueue.instance;
  }

  /** Test-only: drop pending work and release the singleton lock. */
  public static resetForTests(): void {
    AsyncQueue.instance = new AsyncQueue();
  }

  public enqueue(task: QueueTask<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      void this.runNext();
    });
  }

  private async runNext(): Promise<void> {
    if (this.running || this.queue.length === 0) {
      return;
    }

    this.running = true;

    const entry = this.queue.shift();
    if (entry) {
      try {
        const result = await entry.task();
        entry.resolve(result);
      } catch (error) {
        console.error('Task failed', error);
        entry.reject(error);
      }
    }

    this.running = false;
    void this.runNext();
  }
}

const fieldFillerQueue = AsyncQueue.getInstance();
export { AsyncQueue };
export default fieldFillerQueue;
