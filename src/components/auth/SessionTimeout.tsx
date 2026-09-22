'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, LogOut } from 'lucide-react';

const IDLE_LIMIT_MS = 30 * 60 * 1000;       // 30 minutes hard logout
const WARNING_AT_MS = 15 * 60 * 1000;       // 15 minutes soft warning
const ACTIVITY_EVENTS = ['mousedown', 'keydown', 'touchstart', 'scroll'] as const;

/**
 * Watches user activity. After 15 minutes of inactivity, shows a warning
 * dialog. After 30 minutes, force-logs-out and redirects to /login.
 */
export function SessionTimeout() {
  const router = useRouter();
  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const lastActivityRef = useRef(Date.now());
  const warningTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const warningTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    function bump() {
      lastActivityRef.current = Date.now();
      if (showWarning) setShowWarning(false);
      scheduleTimeouts();
    }

    function scheduleTimeouts() {
      if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
      if (logoutTimeoutRef.current) clearTimeout(logoutTimeoutRef.current);
      warningTimeoutRef.current = setTimeout(() => setShowWarning(true), WARNING_AT_MS);
      logoutTimeoutRef.current = setTimeout(() => doLogout(), IDLE_LIMIT_MS);
    }

    async function doLogout() {
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      } catch {}
      // Hard navigation so cookies are cleared and middleware bounces to /login
      window.location.href = '/login?reason=timeout';
    }

    // Initial schedule
    scheduleTimeouts();

    // Activity listeners
    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, bump, { passive: true });
    }

    return () => {
      if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
      if (logoutTimeoutRef.current) clearTimeout(logoutTimeoutRef.current);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, bump);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Countdown timer for the warning dialog
  useEffect(() => {
    if (!showWarning) {
      setCountdown(60);
      if (warningTimerRef.current) {
        clearInterval(warningTimerRef.current);
        warningTimerRef.current = null;
      }
      return;
    }

    setCountdown(60);
    warningTimerRef.current = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);

    return () => {
      if (warningTimerRef.current) {
        clearInterval(warningTimerRef.current);
        warningTimerRef.current = null;
      }
    };
  }, [showWarning]);

  if (!showWarning) return null;

  function stayLoggedIn() {
    lastActivityRef.current = Date.now();
    setShowWarning(false);
  }

  function logoutNow() {
    if (warningTimerRef.current) clearInterval(warningTimerRef.current);
    if (logoutTimeoutRef.current) clearTimeout(logoutTimeoutRef.current);
    window.location.href = '/api/auth/logout?next=/login';
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
            <Clock size={24} />
          </div>
          <h2 className="text-lg font-bold text-slate-900">إنهاء الجلسة قريباً</h2>
        </div>
        <p className="text-slate-600 mb-6">
          أنت مش نشط من فترة. عشان أمان حسابك، الجسة هتقفل تلقائياً بعد
          {' '}{countdown}{' '}ثانية.
        </p>
        <div className="flex gap-3">
          <button
            onClick={stayLoggedIn}
            className="flex-1 btn-primary"
          >
            فضّلني مسجّل
          </button>
          <button
            onClick={logoutNow}
            className="flex-1 btn-secondary flex items-center justify-center gap-2"
          >
            <LogOut size={16} />
            تسجيل خروج
          </button>
        </div>
      </div>
    </div>
  );
}