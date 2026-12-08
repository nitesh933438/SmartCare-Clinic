export type ConnectivitySignal =
  | { type: 'online_confirmed'; timestamp: number }
  | { type: 'network_failure'; message: string; timestamp: number };

type ConnectivityListener = (signal: ConnectivitySignal) => void;

const listeners = new Set<ConnectivityListener>();

export function subscribeConnectivitySignals(listener: ConnectivityListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isLikelyNetworkError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('network-request-failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('deadline-exceeded') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('could not reach cloud firestore')
  );
}

export function reportConnectivitySuccess(): void {
  const signal: ConnectivitySignal = { type: 'online_confirmed', timestamp: Date.now() };
  listeners.forEach((fn) => {
    try {
      fn(signal);
    } catch {
      // ignore listener errors
    }
  });
}

export function reportConnectivityFailure(error: unknown): void {
  if (!isLikelyNetworkError(error)) return;
  const message = error instanceof Error ? error.message : String(error || 'Network unavailable');
  const signal: ConnectivitySignal = {
    type: 'network_failure',
    message,
    timestamp: Date.now(),
  };
  listeners.forEach((fn) => {
    try {
      fn(signal);
    } catch {
      // ignore listener errors
    }
  });
}

/**
 * Known non-PHI Workbox/app-shell cache prefixes allowed to remain across sessions.
 * Any non-allowlisted runtime caches are purged on logout for shared clinic device safety.
 */
export const SAFE_APP_SHELL_CACHE_PREFIXES = [
  'workbox-precache',
  'google-fonts-stylesheets',
  'google-fonts-webfonts',
];

export async function purgeNonShellCachesOnLogout(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const names = await window.caches.keys();
    await Promise.all(
      names
        .filter(
          (name) => !SAFE_APP_SHELL_CACHE_PREFIXES.some((prefix) => name.startsWith(prefix))
        )
        .map((name) => window.caches.delete(name))
    );
  } catch {
    // ignore cache cleanup errors
  }
}
