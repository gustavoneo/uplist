/** Per-browser queue; never share request-bound promises between Worker invocations. */
export const PORTAL_QUEUE_LIMITS = { concurrent: 3, perHost: 1, spacingMs: 350, waiting: 100 } as const;

export function createPortalQueue(options: { concurrent: number; perHost: number; spacingMs: number; waiting: number } = PORTAL_QUEUE_LIMITS) {
  const pending: { host: string; start: () => void }[] = [];
  const activeHosts = new Map<string, number>();
  const nextStart = new Map<string, number>();
  let active = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function drain() {
    if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
    let delay = Infinity;
    for (let i = 0; i < pending.length && active < options.concurrent;) {
      const item = pending[i];
      if (!item) break;
      if ((activeHosts.get(item.host) ?? 0) >= options.perHost) { i++; continue; }
      const wait = (nextStart.get(item.host) ?? 0) - Date.now();
      if (wait > 0) { delay = Math.min(delay, wait); i++; continue; }
      pending.splice(i, 1);
      active++;
      activeHosts.set(item.host, (activeHosts.get(item.host) ?? 0) + 1);
      nextStart.set(item.host, Date.now() + options.spacingMs);
      item.start();
    }
    if (pending.length && active < options.concurrent && Number.isFinite(delay)) timer = setTimeout(drain, delay);
  }

  return {
    run<T>(host: string, task: () => Promise<T>): Promise<T> {
      if (pending.length >= options.waiting) return Promise.reject(new Error("Há muitos envios aguardando. Aguarde a fila terminar e tente novamente."));
      return new Promise<T>((resolve, reject) => {
        pending.push({ host, start: () => {
          Promise.resolve().then(task).then(resolve, reject).finally(() => {
            active--;
            const count = (activeHosts.get(host) ?? 1) - 1;
            if (count) activeHosts.set(host, count); else activeHosts.delete(host);
            drain();
          });
        } });
        drain();
      });
    },
  };
}

export const portalQueue = createPortalQueue();