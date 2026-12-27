'use client';

import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PwaController() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorker | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
    const basePath = rawBasePath ? `/${rawBasePath.replace(/^\/+/, '')}` : '';

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register(`${basePath}/sw.js`, { scope: `${basePath}/` })
        .then((registration) => {
          if (registration.waiting) {
            setUpdateWaiting(registration.waiting);
          }
          registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            if (!worker) return;
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateWaiting(worker);
              }
            });
          });
        })
        .catch(() => {
          // Graceful degradation when SW cannot register (e.g., restricted private context)
        });
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleReloadUpdate = () => {
    if (!updateWaiting) return;
    updateWaiting.postMessage({ type: 'SKIP_WAITING' });
    window.location.reload();
  };

  if (!updateWaiting && (!installPrompt || dismissedInstall)) {
    return null;
  }

  return (
    <div className="bg-blue-950 text-blue-50 text-xs px-4 py-2 border-b border-blue-800">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        {updateWaiting ? (
          <>
            <span>A newer offline-ready version of Bengal Safety Map is available.</span>
            <button
              type="button"
              onClick={handleReloadUpdate}
              className="min-h-[36px] px-3 py-1 rounded bg-white text-blue-950 font-semibold hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white inline-flex items-center space-x-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reload to Update</span>
            </button>
          </>
        ) : (
          <>
            <span>Install Bengal Safety Map on this device for direct home-screen access and offline reliability.</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstall}
                className="min-h-[36px] px-3 py-1 rounded bg-white text-blue-950 font-semibold hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white inline-flex items-center space-x-1.5"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Install App (PWA)</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedInstall(true)}
                aria-label="Dismiss install prompt"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
