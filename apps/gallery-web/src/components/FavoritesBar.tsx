import React from 'react';
import { Download, Heart, Mail, MessageCircle, Trash2 } from 'lucide-react';

interface FavoritesBarProps {
  count: number;
  onlyFavorites: boolean;
  onToggleFilter: () => void;
  onDownloadSelected: () => void;
  onExportWhatsApp: () => void;
  onExportEmail: () => void;
  onClear: () => void;
}

export function FavoritesBar({
  count,
  onlyFavorites,
  onToggleFilter,
  onDownloadSelected,
  onExportWhatsApp,
  onExportEmail,
  onClear,
}: FavoritesBarProps) {
  if (count === 0) return null;

  return (
    <aside
      aria-label="Selección de favoritas"
      className="fixed bottom-4 left-1/2 z-20 w-[min(94vw,860px)] -translate-x-1/2 border border-[var(--line-strong)] bg-[var(--panel)]/95 px-4 py-3 shadow-[var(--shadow-overlay)] backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-7 items-center gap-1.5 rounded-[3px] bg-[var(--accent)] px-2.5 hud-label text-white">
            <Heart size={12} fill="currentColor" aria-hidden="true" />
            {count} {count === 1 ? 'SELECCIONADA' : 'SELECCIONADAS'}
          </span>

          <button
            type="button"
            onClick={onToggleFilter}
            aria-pressed={onlyFavorites}
            className={`hud-label h-[30px] cursor-pointer rounded-[3px] border px-2.5 transition-colors ${
              onlyFavorites
                ? 'border-[var(--accent-ink)] bg-[var(--wash-selected)] text-[var(--accent-ink)]'
                : 'border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] hover:border-[var(--line-strong)]'
            }`}
          >
            {onlyFavorites ? 'Ver todas' : 'Solo favoritas'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadSelected}
            className="hud-label flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--wash-hover)]"
          >
            <Download size={13} aria-hidden="true" />
            Descargar ({count})
          </button>

          <button
            type="button"
            onClick={onExportWhatsApp}
            className="hud-label flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-3 text-[var(--invert-fg)] hover:opacity-90"
          >
            <MessageCircle size={13} aria-hidden="true" />
            WhatsApp
          </button>

          <button
            type="button"
            onClick={onExportEmail}
            aria-label="Exportar favoritas por correo"
            className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] hover:border-[var(--line-strong)]"
          >
            <Mail size={13} />
          </button>

          <button
            type="button"
            onClick={onClear}
            aria-label="Limpiar selección de favoritas"
            className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--danger)] hover:text-[var(--danger)]"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </aside>
  );
}
