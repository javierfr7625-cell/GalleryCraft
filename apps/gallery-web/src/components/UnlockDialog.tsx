import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Lock, X } from 'lucide-react';
import { useLang } from '../lib/i18n';

interface UnlockDialogProps {
  open: boolean;
  slug: string;
  title?: string;
  loading: boolean;
  error: string | null;
  onSubmit: (password: string) => void;
  onClose: () => void;
}

/**
 * Accessible native `<dialog>` modal shown when a photographer selects a
 * Google Drive folder that already has a published gallery in GalleryCraft.
 */
export function UnlockDialog({
  open,
  slug,
  title,
  loading,
  error,
  onSubmit,
  onClose,
}: UnlockDialogProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [password, setPassword] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setPassword('');
      if (!dialog.open) dialog.showModal();
      window.setTimeout(() => inputRef.current?.focus(), 20);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, slug]);

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      onClose();
    }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit(password);
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      aria-labelledby="unlock-dialog-title"
      className="m-auto w-[min(92vw,440px)] border border-[var(--line-strong)] bg-[var(--panel)] p-0 text-[var(--ink)] shadow-[var(--shadow-overlay)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <div className="flex items-start gap-2.5">
          <Lock size={16} className="mt-0.5 shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
          <div>
            <h2 id="unlock-dialog-title" className="font-display text-lg text-[var(--ink-strong)]">
              {isEs ? 'Esta carpeta ya existe' : 'Folder already published'}
            </h2>
            <p className="hud-label mt-1 text-[10px] text-[var(--faint)]">
              /g/{slug}
              {title ? ` · ${title}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isEs ? 'Cerrar' : 'Close'}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleFormSubmit} className="space-y-4 p-5">
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          {isEs
            ? 'Esta carpeta de Google Drive ya tiene una galería publicada. Introduce la contraseña de edición para abrirla y modificarla.'
            : 'This Google Drive folder already has a published gallery. Enter its edit password to open and modify it.'}
        </p>

        <label className="block">
          <span className="hud-label mb-1.5 block text-[10px] text-[var(--ink)]">
            {isEs ? 'Contraseña de edición' : 'Edit password'}
          </span>
          <input
            ref={inputRef}
            type="text"
            name="gallery-edit-pin"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isEs ? 'Introduce tu contraseña' : 'Enter your password'}
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            className="gc-masked-input w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-sm text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
          />
        </label>

        {error ? (
          <p
            role="alert"
            className="border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <a
            href={`/g/${encodeURIComponent(slug)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hud-label inline-flex items-center gap-1 text-[10px] text-[var(--accent-ink)] no-underline hover:underline"
          >
            {isEs ? 'Ver galería' : 'View gallery'}
            <ExternalLink size={11} aria-hidden="true" />
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="hud-label h-[36px] cursor-pointer rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3.5 text-[10px] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
            >
              {isEs ? 'Cancelar' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={loading || password.length < 4}
              className="hud-label h-[36px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[10px] text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-45"
            >
              {loading ? (isEs ? 'Abriendo...' : 'Opening...') : isEs ? 'Abrir para editar' : 'Open to edit'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
