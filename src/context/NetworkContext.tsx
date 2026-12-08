import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { subscribeConnectivitySignals } from '../lib/connectivity';
import { testConnection } from '../lib/firebase';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type FirebaseConnectivityState = 'connected' | 'checking' | 'offline';

interface NetworkContextValue {
  browserOnline: boolean;
  firebaseStatus: FirebaseConnectivityState;
  isOffline: boolean;
  justRestored: boolean;
  lastNetworkError: string | null;
  dismissRestoredToast: () => void;
  recheckConnection: () => Promise<boolean>;
  // PWA Install
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  installApp: () => Promise<boolean>;
  // PWA Updates
  updateAvailable: boolean;
  updatingApp: boolean;
  offlineShellReady: boolean;
  applyAppUpdate: () => Promise<void>;
  dismissUpdatePrompt: () => void;
}

const NetworkContext = createContext<NetworkContextValue | undefined>(undefined);

export const NetworkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const [browserOnline, setBrowserOnline] = useState<boolean>(initialOnline);
  const [firebaseStatus, setFirebaseStatus] = useState<FirebaseConnectivityState>(
    initialOnline ? 'connected' : 'offline'
  );
  const [justRestored, setJustRestored] = useState<boolean>(false);
  const [lastNetworkError, setLastNetworkError] = useState<string | null>(null);

  const wasOfflineRef = useRef<boolean>(!initialOnline);
  const restoreTimerRef = useRef<number | null>(null);

  // PWA Install state
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);

  // PWA Service Worker update state
  const [updateAvailable, setUpdateAvailable] = useState<boolean>(false);
  const [updatingApp, setUpdatingApp] = useState<boolean>(false);
  const [offlineShellReady, setOfflineShellReady] = useState<boolean>(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  const markRestoredIfRecovered = useCallback(() => {
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setJustRestored(true);
      if (restoreTimerRef.current) {
        window.clearTimeout(restoreTimerRef.current);
      }
      restoreTimerRef.current = window.setTimeout(() => {
        setJustRestored(false);
      }, 4500);
    }
  }, []);

  const recheckConnection = useCallback(async (): Promise<boolean> => {
    const navOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    setBrowserOnline(navOnline);
    if (!navOnline) {
      wasOfflineRef.current = true;
      setFirebaseStatus('offline');
      setLastNetworkError('Browser reports no active internet connection.');
      return false;
    }

    setFirebaseStatus('checking');
    const ok = await testConnection();
    if (ok) {
      setFirebaseStatus('connected');
      setLastNetworkError(null);
      markRestoredIfRecovered();
      return true;
    }

    wasOfflineRef.current = true;
    setFirebaseStatus('offline');
    setLastNetworkError('Unable to reach clinic Firebase servers.');
    return false;
  }, [markRestoredIfRecovered]);

  // Listen to browser online/offline + real Firestore connectivity signals
  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      void recheckConnection();
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      setFirebaseStatus('offline');
      wasOfflineRef.current = true;
      setJustRestored(false);
      setLastNetworkError('Internet connection lost.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribeSignals = subscribeConnectivitySignals((signal) => {
      if (signal.type === 'network_failure') {
        wasOfflineRef.current = true;
        setFirebaseStatus('offline');
        setJustRestored(false);
        setLastNetworkError(signal.message);
      } else if (signal.type === 'online_confirmed') {
        setFirebaseStatus('connected');
        setLastNetworkError(null);
        markRestoredIfRecovered();
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribeSignals();
      if (restoreTimerRef.current) {
        window.clearTimeout(restoreTimerRef.current);
      }
    };
  }, [recheckConnection, markRestoredIfRecovered]);

  // PWA Installation detection
  useEffect(() => {
    const media = window.matchMedia?.('(display-mode: standalone)');
    const checkStandalone = () => {
      const standalone =
        Boolean(media?.matches) ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone);
    };
    checkStandalone();

    const ua = window.navigator.userAgent.toLowerCase();
    const isAppleMobile =
      /iphone|ipad|ipod/.test(ua) ||
      (ua.includes('macintosh') && navigator.maxTouchPoints > 1);
    setIsIOS(isAppleMobile);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    media?.addEventListener?.('change', checkStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media?.removeEventListener?.('change', checkStandalone);
    };
  }, []);

  // Safe Service Worker registration & non-disruptive update prompt
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let intervalId: number | undefined;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setUpdateAvailable(true);
        },
        onOfflineReady() {
          setOfflineShellReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            intervalId = window.setInterval(() => {
              registration.update().catch(() => {
                // ignore periodic update check failures while offline
              });
            }, 60 * 60 * 1000);
          }
        },
        onRegisterError(err) {
          console.warn('Service worker registration notice:', err);
        },
      });
      updateSWRef.current = updateSW;
    } catch (err) {
      console.warn('PWA service worker initialization skipped:', err);
    }

    return () => {
      if (intervalId) window.clearInterval(intervalId);
    };
  }, []);

  const installApp = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const applyAppUpdate = useCallback(async () => {
    if (!updateSWRef.current) return;
    setUpdatingApp(true);
    try {
      await updateSWRef.current(true);
    } finally {
      setUpdatingApp(false);
    }
  }, []);

  const dismissUpdatePrompt = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  const dismissRestoredToast = useCallback(() => {
    setJustRestored(false);
  }, []);

  const isOffline = !browserOnline || firebaseStatus === 'offline';

  const value = useMemo<NetworkContextValue>(
    () => ({
      browserOnline,
      firebaseStatus,
      isOffline,
      justRestored,
      lastNetworkError,
      dismissRestoredToast,
      recheckConnection,
      isInstallable: Boolean(deferredPrompt),
      isInstalled,
      isIOS,
      installApp,
      updateAvailable,
      updatingApp,
      offlineShellReady,
      applyAppUpdate,
      dismissUpdatePrompt,
    }),
    [
      browserOnline,
      firebaseStatus,
      isOffline,
      justRestored,
      lastNetworkError,
      dismissRestoredToast,
      recheckConnection,
      deferredPrompt,
      isInstalled,
      isIOS,
      installApp,
      updateAvailable,
      updatingApp,
      offlineShellReady,
      applyAppUpdate,
      dismissUpdatePrompt,
    ]
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
};

export function useNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) {
    throw new Error('useNetwork must be used within a NetworkProvider');
  }
  return ctx;
}
