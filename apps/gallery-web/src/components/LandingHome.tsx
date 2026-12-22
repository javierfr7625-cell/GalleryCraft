import React, { useState } from 'react';
import { ArrowRight, Camera, FolderOpen, Link2, Search, Sparkles } from 'lucide-react';
import { extractGallerySlug } from '../lib/providers';
import type { FlattenedPhoto } from '../lib/types';
import { GalleryTile } from './GalleryTile';
import { Lightbox } from './Lightbox';
import { TopBar } from './TopBar';

interface LandingHomeProps {
  loadError: string | null;
  onOpenByQuery: (value: string) => void;
  onOpenSourceModal: () => void;
}

const EXAMPLE_PHOTOS: FlattenedPhoto[] = [
  {
    id: 'EX-01',
    filename: 'IMG_001_courtyard_light.svg',
    thumb_url: '/demo/01_courtyard_light.svg',
    download_url: '/demo/01_courtyard_light.svg',
    width: 1600,
    height: 1067,
    alt: 'Patio arquitectónico con luz lateral',
    sectionName: 'Ejemplo',
    sectionIndex: 0,
    globalIndex: 0,
  },
  {
    id: 'EX-02',
    filename: 'IMG_002_spiral_travertine.svg',
    thumb_url: '/demo/02_spiral_travertine.svg',
    download_url: '/demo/02_spiral_travertine.svg',
    width: 1067,
    height: 1600,
    alt: 'Escalera de travertino en vertical',
    sectionName: 'Ejemplo',
    sectionIndex: 0,
    globalIndex: 1,
  },
  {
    id: 'EX-03',
    filename: 'IMG_003_arch_window.svg',
    thumb_url: '/demo/03_arch_window.svg',
    download_url: '/demo/03_arch_window.svg',
    width: 1600,
    height: 1067,
    alt: 'Ventanal en arco y haz de luz',
    sectionName: 'Ejemplo',
    sectionIndex: 0,
    globalIndex: 2,
  },
  {
    id: 'EX-04',
    filename: 'IMG_004_orchid_chiaroscuro.svg',
    thumb_url: '/demo/04_orchid_chiaroscuro.svg',
    download_url: '/demo/04_orchid_chiaroscuro.svg',
    width: 1067,
    height: 1600,
    alt: 'Composición botánica en claroscuro',
    sectionName: 'Ejemplo',
    sectionIndex: 0,
    globalIndex: 3,
  },
  {
    id: 'EX-05',
    filename: 'IMG_005_pavilion_dusk.svg',
    thumb_url: '/demo/05_pavilion_dusk.svg',
    download_url: '/demo/05_pavilion_dusk.svg',
    width: 1600,
    height: 1067,
    alt: 'Pabellón al atardecer con luces cálidas',
    sectionName: 'Ejemplo',
    sectionIndex: 0,
    globalIndex: 4,
  },
  {
    id: 'EX-06',
    filename: 'IMG_006_basalt_rings.svg',
    thumb_url: '/demo/06_basalt_rings.svg',
    download_url: '/demo/06_basalt_rings.svg',
    width: 1067,
    height: 1600,
    alt: 'Detalle minimalista sobre basalto oscuro',
    sectionName: 'Ejemplo',
    sectionIndex: 0,
    globalIndex: 5,
  },
];

export function LandingHome({
  loadError,
  onOpenByQuery,
  onOpenSourceModal,
}: LandingHomeProps) {
  const [finderInput, setFinderInput] = useState('');
  const [finderError, setFinderError] = useState<string | null>(null);
  const [exampleFavs, setExampleFavs] = useState<Set<string>>(() => new Set(['EX-02']));
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const toggleExampleFav = (id: string) => {
    setExampleFavs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const triggerDownload = (photo: FlattenedPhoto) => {
    const a = document.createElement('a');
    a.href = photo.download_url;
    a.download = photo.filename;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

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
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-b border-[var(--line)] py-12 sm:py-14">
          <div className="mb-7">
            <span className="hud-label text-[var(--accent-ink)]">Flujo</span>
            <h2 className="font-display mt-1.5 text-2xl text-[var(--ink-strong)] sm:text-3xl">
              ¿Cómo funciona?
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="border border-[var(--line)] bg-[var(--panel)] p-5">
              <div className="flex items-center justify-between">
                <span className="hud-label text-[var(--accent-ink)]">01</span>
                <FolderOpen size={16} className="text-[var(--muted)]" aria-hidden="true" />
              </div>
              <h3 className="font-display mt-3 text-lg text-[var(--ink-strong)]">Conecta tu Drive</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                Inicia sesión con Google en <strong>/studio</strong> y elige tu carpeta. Si es privada, puedes hacerla pública con un clic.
              </p>
            </div>

            <div className="border border-[var(--line)] bg-[var(--panel)] p-5">
              <div className="flex items-center justify-between">
                <span className="hud-label text-[var(--accent-ink)]">02</span>
                <Sparkles size={16} className="text-[var(--muted)]" aria-hidden="true" />
              </div>
              <h3 className="font-display mt-3 text-lg text-[var(--ink-strong)]">Personaliza y protege</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                Elige la portada, ponle título y asigna una contraseña de edición solo para ti. Tus fotos siguen siempre en tu Drive.
              </p>
            </div>

            <div className="border border-[var(--line)] bg-[var(--panel)] p-5">
              <div className="flex items-center justify-between">
                <span className="hud-label text-[var(--accent-ink)]">03</span>
                <Link2 size={16} className="text-[var(--muted)]" aria-hidden="true" />
              </div>
              <h3 className="font-display mt-3 text-lg text-[var(--ink-strong)]">Comparte el enlace</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                Envía <code>/g/tu-alias</code> por WhatsApp. Tu cliente ve las fotos al instante, marca favoritas y descarga originales sin login.
              </p>
            </div>
          </div>
        </section>

        {/* Visual Example — exact clean gallery style */}
        <section className="pt-12 sm:pt-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="hud-label text-[var(--accent-ink)]">Ejemplo</span>
              <h2 className="font-display mt-1.5 text-2xl text-[var(--ink-strong)] sm:text-3xl">
                Así se ve tu galería
              </h2>
              <p className="mt-1.5 text-sm text-[var(--muted)]">
                Solo fotografía limpia. Pasa el ratón para ver nombre y descarga; pulsa el corazón para marcar favoritas ({exampleFavs.size}).
              </p>
            </div>
          </div>

          <div className="columns-2 gap-1 sm:gap-1.5 lg:columns-4">
            {EXAMPLE_PHOTOS.map((photo, idx) => (
              <GalleryTile
                key={photo.id}
                photo={photo}
                isFavorite={exampleFavs.has(photo.id)}
                variant="masonry"
                onOpen={() => setLightboxIdx(idx)}
                onToggleFavorite={() => toggleExampleFav(photo.id)}
                onDownload={() => triggerDownload(photo)}
              />
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-10 border-t border-[var(--line)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <span className="hud-label text-[var(--ink-strong)]">GALLERYCRAFT v0.1</span>
          <span className="hud-label text-[var(--faint)]">
            SIN CUENTAS PARA CLIENTES · ALINEADO CON ARTCRAFT
          </span>
        </div>
      </footer>

      <Lightbox
        photos={EXAMPLE_PHOTOS}
        activeIndex={lightboxIdx}
        favorites={exampleFavs}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
        onToggleFavorite={toggleExampleFav}
        onDownload={triggerDownload}
      />
    </div>
  );
}
