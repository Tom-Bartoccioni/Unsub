// Tracks in-flight API requests so the UI can show a "server is waking up"
// notice when one stays pending past SLOW_AFTER_MS (Render free tier cold start).
export const SLOW_AFTER_MS = 5000;
export const REQUEST_TIMEOUT_MS = 60000;

type Listener = (slow: boolean) => void;

let slowCount = 0;
const listeners = new Set<Listener>();

function notify(before: boolean) {
  const after = slowCount > 0;
  if (after !== before) listeners.forEach((l) => l(after));
}

export function trackRequest(): () => void {
  let isSlow = false;
  let finished = false;
  const timer = setTimeout(() => {
    if (finished) return;
    const before = slowCount > 0;
    isSlow = true;
    slowCount += 1;
    notify(before);
  }, SLOW_AFTER_MS);

  return () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (isSlow) {
      const before = slowCount > 0;
      slowCount -= 1;
      notify(before);
    }
  };
}

export function subscribeSlow(listener: Listener): () => void {
  listeners.add(listener);
  listener(slowCount > 0);
  return () => {
    listeners.delete(listener);
  };
}
