'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    // Only register in production or when explicitly enabled
    const enableSW = process.env.NEXT_PUBLIC_ENABLE_SW === 'true';

    if (!enableSW && window.location.hostname === 'localhost') {
      console.log('[sw] disabled in dev');
      return;
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(reg => {
        console.log('[sw] registered', reg.scope);

        // Check for updates periodically
        setInterval(() => reg.update(), 60 * 60 * 1000);
      })
      .catch(err => {
        console.error('[sw] registration failed', err);
      });

    // Listen for SW updates and prompt user
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload();
    });
  }, []);

  return null;
}