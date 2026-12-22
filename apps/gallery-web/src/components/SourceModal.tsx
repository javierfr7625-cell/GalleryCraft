import React, { useEffect, useRef, useState } from 'react';
import { Link2, Sparkles, X } from 'lucide-react';
import { validateManifest } from '../lib/schema';
import type { GalleryManifest } from '../lib/types';

interface SourceModalProps {
  open: boolean;
  initialSourceId: string;
  onClose: () => void;
  onLoadRemote: (sourceId: string) => Promise<void>;
  onLoadManifest: (manifest: GalleryManifest, label: string) => void;
  onResetDemo: () => void;
}

export function SourceModal({
  open,
  initialSourceId,
  onClose,
  onLoadRemote,
  onLoadManifest,
  onResetDemo,
}: SourceModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [sourceInput, setSourceInput] = useState(initialSourceId);
  const [jsonInput, setJsonInput] = useState('');
  const [tab, setTab] = useState<'url' | 'json'>('url');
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
      setError('Introduce una URL de gallery.json o un ID de archivo público de Google Drive.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onLoadRemote(sourceInput.trim());
      dialogRef.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el manifiesto.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitJson = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonInput);
    } catch {
      setError('JSON inválido. Revisa la sintaxis antes de continuar.');
      return;
    }
    const result = validateManifest(parsed);
    if (!result.ok) {
      setError(result.errors.join(' '));
      return;
    }
    onLoadManifest(result.data, 'LOCAL JSON');
    dialogRef.current?.close();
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
      className="m-auto w-[min(92vw,580px)] border border-[var(--line)] bg-[var(--panel)] p-0 text-[var(--ink)] shadow-[var(--shadow-overlay)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
        <div>
          <p className="hud-label text-[var(--accent-ink)]">Origen de datos · Zero-DB</p>
          <h1 id="source-modal-title" className="font-display mt-1 text-lg text-[var(--ink-strong)]">
            Cargar galería
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar diálogo"
          className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] hover:border-[var(--line-strong)]"
        >
          <X size={15} />
        </button>
      </div>

      <div className="flex border-b border-[var(--line)] bg-[var(--chrome)]/50">
        <button
          type="button"
          onClick={() => {
            setTab('url');
            setError(null);
          }}
          className={`hud-label flex-1 cursor-pointer border-b-2 px-4 py-3 transition-colors ${
            tab === 'url'
              ? 'border-[var(--accent)] text-[var(--ink-strong)]'
              : 'border-transparent text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          Drive ID / URL
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('json');
            setError(null);
          }}
          className={`hud-label flex-1 cursor-pointer border-b-2 px-4 py-3 transition-colors ${
            tab === 'json'
              ? 'border-[var(--accent)] text-[var(--ink-strong)]'
              : 'border-transparent text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          Pegar gallery.json
        </button>
      </div>

      <div className="p-5">
        {tab === 'url' ? (
          <form onSubmit={handleSubmitUrl} className="space-y-4">
            <div>
              <label htmlFor="gallery-source-input" className="section-label mb-2 block text-[var(--muted)]">
                Token corto (?g=), enlace de Google Drive o URL de gallery.json
              </label>
              <input
                id="gallery-source-input"
                type="text"
                autoFocus
                value={sourceInput}
                onChange={(e) => setSourceInput(e.target.value)}
                placeholder="Token ?g=... · https://drive.google.com/... · https://.../gallery.json"
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-sm text-[var(--ink-strong)] placeholder:text-[var(--faint)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
              <p className="mt-2 text-xs text-[var(--muted)]">
                Acepta tokens compactos <code>?g=</code> (generados por GalleryCraft Studio/Desktop) y las cuadrículas cargan únicamente <code>thumb_url</code> optimizadas para evitar límites de cuota en Google Drive.
              </p>
            </div>

            {error ? (
              <p role="alert" className="border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onResetDemo();
                  dialogRef.current?.close();
                }}
                className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)] hover:border-[var(--line-strong)]"
              >
                <Sparkles size={13} aria-hidden="true" />
                Cargar Demo
              </button>

              <button
                type="submit"
                disabled={loading}
                className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] disabled:opacity-50"
              >
                <Link2 size={13} aria-hidden="true" />
                {loading ? 'Cargando...' : 'Abrir galería'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitJson} className="space-y-4">
            <div>
              <label htmlFor="gallery-json-input" className="section-label mb-2 block text-[var(--muted)]">
                Manifiesto JSON v1.0
              </label>
              <textarea
                id="gallery-json-input"
                rows={9}
                autoFocus
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                placeholder='{"version":"1.0","title":"...","date":"2026-12-22","provider":"gdrive","cover_id":"...","sections":[...]}'
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] p-3 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] focus:border-[var(--accent-ink)] focus:outline-none"
              />
            </div>

            {error ? (
              <p role="alert" className="border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {error}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="hud-label h-[34px] cursor-pointer rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="hud-label h-[34px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)]"
              >
                Validar y abrir
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
