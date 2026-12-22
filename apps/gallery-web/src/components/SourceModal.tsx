import React, { useEffect, useRef, useState } from 'react';
import { Link2, X } from 'lucide-react';
import { useLang } from '../lib/i18n';

interface SourceModalProps {
  open: boolean;
  initialSourceId: string;
  onClose: () => void;
  onLoadRemote: (sourceId: string) => Promise<void>;
}

export function SourceModal({
  open,
  initialSourceId,
  onClose,
  onLoadRemote,
}: SourceModalProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [sourceInput, setSourceInput] = useState(initialSourceId);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setSourceInput(initialSourceId);
      setError(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialSourceId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleSubmitUrl = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sourceInput.trim()) {
      setError(isEs ? 'Introduce el enlace o alias de la galería.' : 'Enter a gallery link or alias.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onLoadRemote(sourceInput.trim());
      dialogRef.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : isEs ? 'No se pudo cargar la galería.' : 'Could not load gallery.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="source-modal-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="m-auto w-[min(92vw,520px)] border border-[var(--line)] bg-[var(--panel)] p-0 text-[var(--ink)] shadow-[var(--shadow-overlay)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
        <div>
          <p className="hud-label text-[var(--accent-ink)]">GalleryCraft</p>
          <h1 id="source-modal-title" className="font-display mt-1 text-lg text-[var(--ink-strong)]">
            {isEs ? 'Abrir galería' : 'Open gallery'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label={isEs ? 'Cerrar diálogo' : 'Close dialog'}
          className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] hover:border-[var(--line-strong)]"
        >
          <X size={15} />
        </button>
      </div>

      <form onSubmit={handleSubmitUrl} className="space-y-4 p-5">
        <div>
          <label htmlFor="gallery-source-input" className="section-label mb-2 block text-[var(--muted)]">
            {isEs ? 'Enlace corto o ID de Google Drive' : 'Short link or Google Drive ID'}
          </label>
          <input
            id="gallery-source-input"
            type="text"
            autoFocus
            value={sourceInput}
            onChange={(e) => setSourceInput(e.target.value)}
            placeholder={isEs ? 'https://gallerycraft.pages.dev/g/... o alias' : 'https://gallerycraft.pages.dev/g/... or alias'}
            className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-sm text-[var(--ink-strong)] placeholder:text-[var(--faint)] focus:border-[var(--accent-ink)] focus:outline-none"
          />
        </div>

        {error ? (
          <p role="alert" className="border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="submit"
            disabled={loading}
            className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] disabled:opacity-50"
          >
            <Link2 size={13} aria-hidden="true" />
            {loading ? (isEs ? 'Abriendo...' : 'Opening...') : isEs ? 'Abrir galería' : 'Open gallery'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
