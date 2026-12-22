import React, { useEffect, useState } from 'react';
import { FolderOpen, Languages, Layers, Moon, Share2, Sun } from 'lucide-react';
import { useLang } from '../lib/i18n';

interface TopBarProps {
  activeRoute: 'gallery' | 'studio';
  providerBadge?: string;
  hidden?: boolean;
  onOpenSource?: () => void;
  onShare?: () => void;
}

type SchemeState = 'dark' | 'light' | 'light dark';

function getStoredScheme(): SchemeState {
  if (typeof window === 'undefined') return 'dark';
  try {
    const val = window.localStorage.getItem('gallerycraft-color-scheme');
    if (val === 'light' || val === 'dark' || val === 'light dark') return val;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function getEffectiveDark(scheme: SchemeState): boolean {
  if (scheme === 'dark') return true;
  if (scheme === 'light') return false;
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function TopBar({ activeRoute, providerBadge, hidden = false, onOpenSource, onShare }: TopBarProps) {
  const [scheme, setScheme] = useState<SchemeState>('dark');
  const [lang, setLang] = useLang();

  useEffect(() => {
    const initial = getStoredScheme();
    setScheme(initial);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) meta.content = initial;

    const onStorage = (event: StorageEvent) => {
      if (event.key === 'gallerycraft-color-scheme') {
        const next = getStoredScheme();
        setScheme(next);
        if (meta) meta.content = next;
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const isDark = getEffectiveDark(scheme);

  const toggleScheme = () => {
    const next: SchemeState = isDark ? 'light' : 'dark';
    setScheme(next);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) meta.content = next;
    try {
      window.localStorage.setItem('gallerycraft-color-scheme', next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleLang = () => {
    setLang(lang === 'en' ? 'es' : 'en');
  };

  const isEs = lang === 'es';

  return (
    <header
      aria-hidden={hidden}
      className={`sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--panel)]/95 backdrop-blur-md transition-transform duration-200 ${
        hidden ? '-translate-y-full pointer-events-none' : 'translate-y-0'
      }`}
      style={{ height: 'var(--topbar-h)' }}
    >
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-4 min-w-0">
          <a
            href="/"
            className="flex items-center gap-2.5 text-[var(--ink-strong)] no-underline shrink-0"
            aria-label="GalleryCraft Home"
          >
            <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" fill="#0a0a0c" />
              <rect x="3" y="3" width="26" height="26" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="1.5" />
              <rect x="7" y="7" width="11" height="11" fill="#2d81ff" />
              <rect x="20" y="7" width="5" height="18" fill="#f2f1ee" />
              <rect x="7" y="20" width="11" height="5" fill="#f2f1ee" fillOpacity="0.55" />
            </svg>
            <span className="font-display text-[15px] tracking-tight">GalleryCraft</span>
          </a>

          <span className="hidden h-4 w-px bg-[var(--line)] sm:block" aria-hidden="true" />

          <nav aria-label={isEs ? 'Navegación principal' : 'Primary navigation'} className="hidden items-center gap-1 sm:flex">
            <a
              href="/"
              aria-current={activeRoute === 'gallery' ? 'page' : undefined}
              className={`hud-label rounded-[3px] border px-2.5 py-1.5 no-underline transition-colors ${
                activeRoute === 'gallery'
                  ? 'border-[var(--line-strong)] bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                  : 'border-transparent text-[var(--muted)] hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]'
              }`}
            >
              {isEs ? 'Galería' : 'Gallery'}
            </a>
            <a
              href="/studio"
              aria-current={activeRoute === 'studio' ? 'page' : undefined}
              className={`hud-label flex items-center gap-1.5 rounded-[3px] border px-2.5 py-1.5 no-underline transition-colors ${
                activeRoute === 'studio'
                  ? 'border-[var(--line-strong)] bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                  : 'border-transparent text-[var(--muted)] hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]'
              }`}
            >
              <Layers size={12} strokeWidth={1.75} aria-hidden="true" />
              Studio
            </a>
          </nav>

          {providerBadge ? (
            <span
              className={`hud-label hidden rounded-[3px] border px-2 py-1 md:inline-flex items-center ${
                providerBadge === 'DEMO'
                  ? 'border-[var(--badge-warn)]/40 bg-[var(--badge-warn-bg)] text-[var(--badge-warn)]'
                  : 'border-[var(--line)] bg-[var(--controls)] text-[var(--accent-ink)]'
              }`}
            >
              {providerBadge}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenSource ? (
            <button
              type="button"
              onClick={onOpenSource}
              className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]"
            >
              <FolderOpen size={13} strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{isEs ? 'Cargar' : 'Load'}</span>
            </button>
          ) : null}

          {onShare ? (
            <button
              type="button"
              onClick={onShare}
              className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-3 text-[var(--invert-fg)] transition-opacity hover:opacity-90"
            >
              <Share2 size={13} strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{isEs ? 'Compartir' : 'Share'}</span>
            </button>
          ) : null}

          <button
            type="button"
            translate="no"
            onClick={toggleLang}
            aria-label={isEs ? 'Switch language to English' : 'Cambiar idioma a español'}
            title={isEs ? 'Idioma actual: Español (clic para inglés)' : 'Current language: English (click for Spanish)'}
            className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2.5 text-[10px] text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--wash-hover)]"
          >
            <Languages size={13} strokeWidth={1.75} className="text-[var(--ink)]" aria-hidden="true" />
            <span className={!isEs ? 'font-bold text-[var(--accent-ink)]' : 'opacity-60'}>EN</span>
            <span aria-hidden="true" className="opacity-35">/</span>
            <span className={isEs ? 'font-bold text-[var(--accent-ink)]' : 'opacity-60'}>ES</span>
          </button>

          <button
            type="button"
            onClick={toggleScheme}
            aria-label={
              isDark
                ? isEs
                  ? 'Cambiar a tema claro Blueprint'
                  : 'Switch to Blueprint light theme'
                : isEs
                  ? 'Cambiar a tema oscuro Viewport'
                  : 'Switch to Viewport dark theme'
            }
            title={isDark ? (isEs ? 'Blueprint (claro)' : 'Blueprint (light)') : 'Viewport (dark)'}
            className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]"
          >
            {isDark ? <Sun size={14} strokeWidth={1.75} /> : <Moon size={14} strokeWidth={1.75} />}
          </button>
        </div>
      </div>
    </header>
  );
}
