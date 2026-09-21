'use client';

import { Moon, Sun, Monitor } from 'lucide-react';
import { useTheme } from './ThemeProvider';
import { useState, useEffect } from 'react';

export function ThemeToggle() {
  const { theme, setTheme, effectiveTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    // Avoid hydration mismatch
    return <div className="w-9 h-9" />;
  }

  return (
    <div className="relative group">
      <button
        className="btn-ghost p-2"
        aria-label="تغيير المظهر"
      >
        {effectiveTheme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
      </button>

      <div className="absolute end-0 mt-1 w-40 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
        {[
          { key: 'light', label: 'فاتح', icon: Sun },
          { key: 'dark', label: 'داكن', icon: Moon },
          { key: 'system', label: 'حسب النظام', icon: Monitor },
        ].map(opt => {
          const Icon = opt.icon;
          const active = theme === opt.key;
          return (
            <button
              key={opt.key}
              onClick={() => setTheme(opt.key as any)}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-700 first:rounded-t-lg last:rounded-b-lg ${
                active ? 'bg-slate-100 dark:bg-slate-700 font-semibold' : ''
              }`}
            >
              <Icon size={14} />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}