import React, { useState } from 'react';
import { ArrowRight, Camera, Eye, Search } from 'lucide-react';
import { DEMO_MANIFEST } from '../lib/demo';
import { extractGallerySlug } from '../lib/providers';
import { flattenPhotos } from '../lib/schema';
import { DriveImage } from './DriveImage';
import { TopBar } from './TopBar';

interface LandingHomeProps {
  loadError: string | null;
  onOpenByQuery: (value: string) => void;
  onExploreDemo: () => void;
  onOpenSourceModal: () => void;
}

export function LandingHome({
  loadError,
  onOpenByQuery,
  onExploreDemo,
  onOpenSourceModal,
}: LandingHomeProps) {
  const [finderInput, setFinderInput] = useState('');
  const [finderError, setFinderError] = useState<string | null>(null);

  const previewPhotos = flattenPhotos(DEMO_MANIFEST).slice(0, 3);

  const handleFindSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const raw = finderInput.trim();
    if (!raw) {
      setFinderError('Escribe el alias de la galería o pega el enlace que te enviaron.');
      return;
    }
    setFinderError(null);

    const slug = extractGallerySlug(raw);
    if (slug && !raw.includes('drive.google.com') && !raw.startsWith('http://') && !raw.startsWith('https://')) {
      window.location.href = `/g/${encodeURIComponent(slug)}`;
      return;
    }
    if (slug && (raw.includes('/g/') || raw.includes('?s='))) {
      window.location.href = `/g/${encodeURIComponent(slug)}`;
      return;
    }

    onOpenByQuery(raw);
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <TopBar activeRoute="gallery" onOpenSource={onOpenSourceModal} />

      {loadError ? (
        <div
          role="alert"
          className="border-b border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-3 text-center text-xs text-[var(--danger)] sm:px-6"
        >
          {loadError}
        </div>
      ) : null}

      <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-16">
        {/* Hero */}
        <section className="border-b border-[var(--line)] pb-10 sm:pb-14">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="hud-label rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2.5 py-1 text-[var(--accent-ink)]">
              GalleryCraft
            </span>
            <span className="hud-label text-[var(--faint)]">
              GOOGLE DRIVE · CLOUDFLARE D1 · OPEN SOURCE
            </span>
          </div>

          <h1 className="font-display mt-5 max-w-3xl text-4xl leading-[1.04] text-[var(--ink-strong)] sm:text-5xl lg:text-[58px]">
            Tus fotos de Drive, entregadas con estilo.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--muted)]">
            Encuentra tu galería con un enlace corto sin crear cuenta, o publica la tuya como fotógrafo directamente desde Google Drive en menos de un minuto.
          </p>
        </section>

        {/* Two Main Action Paths */}
        <section className="grid grid-cols-1 border-b border-[var(--line)] md:grid-cols-2">
          {/* Client Path — Find Gallery */}
          <div className="border-b border-[var(--line)] py-8 md:border-b-0 md:border-r md:pr-10">
            <div className="flex items-center gap-2 text-[var(--accent-ink)]">
              <Search size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className="hud-label">Clientes</span>
            </div>
            <h2 className="font-display mt-2 text-2xl text-[var(--ink-strong)]">
              ¿Tienes una galería que encontrar?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Escribe el nombre/alias de tu galería o pega el enlace que te enviaron por WhatsApp.
            </p>

            <form onSubmit={handleFindSubmit} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={finderInput}
                onChange={(e) => {
                  setFinderInput(e.target.value);
                  if (finderError) setFinderError(null);
                }}
                placeholder="Ej. motos-domingo o pega el enlace"
                aria-label="Nombre o enlace de la galería"
                className="min-w-0 flex-1 rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3.5 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
              />
              <button
                type="submit"
                className="hud-label flex h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--accent)] bg-[var(--accent)] px-5 text-white hover:opacity-95"
              >
                Abrir
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </form>

            {finderError ? (
              <p role="alert" className="mt-2.5 text-xs text-[var(--danger)]">
                {finderError}
              </p>
            ) : null}
          </div>

          {/* Photographer Path — Studio */}
          <div className="flex flex-col justify-between py-8 md:pl-10">
            <div>
              <div className="flex items-center gap-2 text-[var(--accent-ink)]">
                <Camera size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="hud-label">Fotógrafos</span>
              </div>
              <h2 className="font-display mt-2 text-2xl text-[var(--ink-strong)]">
                ¿Eres fotógrafo?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                Muestra tu galería en <strong>/studio</strong>: enlaza tu carpeta pública de Google Drive, elige portada, ponle contraseña de edición y comparte un enlace corto listo para WhatsApp.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="/studio"
                className="hud-label flex h-[40px] items-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] no-underline transition-opacity hover:opacity-90"
              >
                Ir a Studio
                <ArrowRight size={14} aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={onExploreDemo}
                className="hud-label flex h-[40px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]"
              >
                <Eye size={14} aria-hidden="true" />
                Ver ejemplo
              </button>
            </div>
          </div>
        </section>

        {/* Visual Editorial Demo Preview */}
        <section className="pt-10">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="hud-label text-[var(--faint)]">
              Vista previa del visor · Lightbox, favoritas y descarga original
            </span>
            <button
              type="button"
              onClick={onExploreDemo}
              className="hud-label cursor-pointer border-0 bg-transparent p-0 text-[var(--accent-ink)] hover:underline"
            >
              Abrir galería de ejemplo →
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            {previewPhotos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={onExploreDemo}
                aria-label={`Explorar galería de ejemplo (${photo.filename})`}
                className="corner-ticks group cursor-pointer overflow-hidden border border-[var(--line)] bg-[var(--panel)] p-0 text-left transition-colors hover:border-[var(--line-strong)]"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[var(--sunken)]">
                  <DriveImage
                    src={photo.thumb_url}
                    photoId={photo.id}
                    alt={photo.alt ?? photo.filename}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <span className="hud-label text-[var(--ink-strong)]">GALLERYCRAFT v0.1</span>
          <span className="hud-label text-[var(--faint)]">
            SIN CUENTAS PARA CLIENTES · ALINEADO CON ARTCRAFT
          </span>
        </div>
      </footer>
    </div>
  );
}
