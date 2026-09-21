'use client';

import { useEffect, useState } from 'react';

interface PushState {
  supported: boolean;
  permission: NotificationPermission | 'unknown';
  subscribed: boolean;
  loading: boolean;
  vapidKey: string | null;
}

const urlBase64ToUint8Array = (base64String: string): Uint8Array<ArrayBuffer> => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = typeof window !== 'undefined' ? window.atob(base64) : '';
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
};

export function usePushNotifications() {
  const [state, setState] = useState<PushState>({
    supported: false,
    permission: 'unknown',
    subscribed: false,
    loading: true,
    vapidKey: null,
  });

  useEffect(() => {
    async function init() {
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

      if (!supported) {
        setState({
          supported: false,
          permission: 'unknown',
          subscribed: false,
          loading: false,
          vapidKey: null,
        });
        return;
      }

      const permission = Notification.permission;

      // Get VAPID public key
      try {
        const res = await fetch('/api/notifications/subscribe');
        const data = await res.json();

        // Check if already subscribed
        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();

        setState({
          supported: true,
          permission,
          subscribed: !!existing,
          loading: false,
          vapidKey: data.publicKey,
        });
      } catch {
        setState({
          supported: true,
          permission,
          subscribed: false,
          loading: false,
          vapidKey: null,
        });
      }
    }

    init();
  }, []);

  async function subscribe(): Promise<boolean> {
    if (!state.supported || !state.vapidKey) {
      alert('Push notifications غير مدعومة أو VAPID keys مش متضبطة');
      return false;
    }

    setState(s => ({ ...s, loading: true }));

    try {
      // Request permission
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(s => ({ ...s, permission, loading: false }));
        return false;
      }

      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(state.vapidKey),
      });

      const subJson = subscription.toJSON();

      const res = await fetch('/api/notifications/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subJson),
      });

      if (!res.ok) throw new Error('failed to save subscription');

      setState(s => ({ ...s, subscribed: true, permission, loading: false }));
      return true;
    } catch (err: any) {
      console.error('[push] subscribe failed', err);
      setState(s => ({ ...s, loading: false }));
      alert(`فشل الاشتراك: ${err.message}`);
      return false;
    }
  }

  async function unsubscribe(): Promise<boolean> {
    setState(s => ({ ...s, loading: true }));
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/notifications/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState(s => ({ ...s, subscribed: false, loading: false }));
      return true;
    } catch (err: any) {
      console.error('[push] unsubscribe failed', err);
      setState(s => ({ ...s, loading: false }));
      return false;
    }
  }

  return { state, subscribe, unsubscribe };
}