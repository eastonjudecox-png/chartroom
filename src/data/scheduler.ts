export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    if (signal?.aborted) {
      clearTimeout(timer);
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Spaces requests and backs off after HTTP 429. */
export class RequestGate {
  private nextAt = 0;
  private penalty = 0;

  constructor(private readonly gapMs: number) {}

  async wait(signal?: AbortSignal): Promise<void> {
    const now = Date.now();
    const at = Math.max(this.nextAt, now);
    this.nextAt = at + this.gapMs + this.penalty;
    await sleep(at - now, signal);
  }

  backoff(): void {
    this.penalty = Math.min(30_000, this.penalty ? this.penalty * 2 : 2_000);
  }

  recover(): void {
    this.penalty = 0;
  }

  get penaltyMs(): number {
    return this.penalty;
  }
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export async function readJson(response: Response): Promise<unknown> {
  if (response.status === 429) throw new HttpError('Rate limited', 429);
  if (!response.ok) throw new HttpError(`Request failed (${response.status})`, response.status);
  return response.json() as Promise<unknown>;
}
