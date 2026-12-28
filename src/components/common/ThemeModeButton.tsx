import React, { useEffect, useRef, useState } from 'react';
import { Monitor, Moon, Sun, Check } from 'lucide-react';
import { ThemeMode, useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';

interface ThemeModeButtonProps {
  /** Align dropdown menu edge relative to button. Defaults to 'right'. */
  align?: 'left' | 'right';
}

export const ThemeModeButton: React.FC<ThemeModeButtonProps> = ({ align = 'right' }) => {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const options: Array<{
    mode: ThemeMode;
    label: string;
    hint?: string;
    icon: React.FC<{ className?: string }>;
    iconClass: string;
  }> = [
    {
      mode: 'light',
      label: t.topbar.lightMode,
      icon: Sun,
      iconClass: 'text-amber-500',
    },
    {
      mode: 'dark',
      label: t.topbar.darkMode,
      icon: Moon,
      iconClass: 'text-indigo-400',
    },
    {
      mode: 'system',
      label: t.topbar.systemMode,
      hint: resolvedTheme === 'dark' ? 'Dark' : 'Light',
      icon: Monitor,
      iconClass: 'text-teal-600 dark:text-teal-400',
    },
  ];

  const currentLabel =
    theme === 'light'
      ? t.topbar.lightMode
      : theme === 'dark'
      ? t.topbar.darkMode
      : `${t.topbar.systemMode} (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})`;

  const renderTriggerIcon = () => {
    if (theme === 'light') {
      return <Sun className="w-4 h-4 text-amber-500" />;
    }
    if (theme === 'dark') {
      return <Moon className="w-4 h-4 text-amber-300" />;
    }
    return <Monitor className="w-4 h-4 text-teal-600 dark:text-teal-400" />;
  };

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Theme: ${currentLabel}`}
        title={currentLabel}
        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors shrink-0 cursor-pointer"
      >
        {renderTriggerIcon()}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Theme mode selector"
          className={`absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } mt-2 w-44 max-w-[calc(100vw-1rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-1.5 z-50`}
        >
          {options.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setTheme(opt.mode);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${opt.iconClass}`} />
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {opt.hint && (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      {opt.hint}
                    </span>
                  )}
                  {active && <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
