import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Columns2,
  Download,
  Heart,
  LayoutGrid,
  Maximize2,
  Sparkles,
} from 'lucide-react';
import { DEMO_MANIFEST } from '../lib/demo';
import { loadFavorites, saveFavorites } from '../lib/favorites';
import { fetchGalleryBySlug, fetchManifest } from '../lib/providers';
import { findCoverPhoto, flattenPhotos, galleryKey } from '../lib/schema';
import { encodeShortLink } from '../lib/shortlink';
import {
  buildGalleryShareUrl,
  buildMailtoFavoritesLink,
  buildWhatsAppFavoritesMessage,
  buildWhatsAppGalleryMessage,
  buildWhatsAppLink,
} from '../lib/share';
import type { FlattenedPhoto, GalleryManifest } from '../lib/types';
import { DriveImage } from './DriveImage';
import { FavoritesBar } from './FavoritesBar';
import { LandingHome } from './LandingHome';
import { Lightbox } from './Lightbox';
import { SourceModal } from './SourceModal';
import { TopBar } from './TopBar';

type LayoutMode = 'grid' | 'masonry';

export function GalleryApp() {
  const [manifest, setManifest] = useState<GalleryManifest>(DEMO_MANIFEST);
  const [sourceId, setSourceId] = useState('');
  const [sourceBadge, setSourceBadge] = useState<string>('DEMO');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [galleryActive, setGalleryActive] = useState(false);

  const [activeSection, setActiveSection] = useState<string>('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [layout, setLayout] = useState<LayoutMode>('masonry');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  const storageKey = useMemo(() => galleryKey(manifest, sourceId), [manifest, sourceId]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3200);
  }, []);

  const loadRemoteById = useCallback(
    async (idValue: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const result = await fetchManifest(idValue);
        setManifest(result.manifest);
        setSourceId(idValue);
        setSourceBadge(result.manifest.provider.toUpperCase());
        setGalleryActive(true);
        setActiveSection('ALL');
        setOnlyFavorites(false);
        const url = new URL(window.location.href);
        url.searchParams.delete('id');
        url.searchParams.delete('g');
        if (result.compactToken) {
          url.searchParams.set('g', result.compactToken);
        } else {
          try {
            url.searchParams.set('g', encodeShortLink(idValue));
          } catch {
            url.searchParams.set('id', idValue);
          }
        }
        window.history.replaceState({}, '', url.toString());
        showToast(`Galería cargada: ${result.manifest.title}`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al cargar gallery.json.';
        setLoadError(message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  // Hydrate from D1 short slug (?s=), compact token (?g=), or legacy (?id=) on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slugParam = params.get('s')?.trim();
    if (slugParam) {
      setGalleryActive(true);
      setLoading(true);
      setLoadError(null);
      fetchGalleryBySlug(slugParam)
        .then((result) => {
          setManifest(result.manifest);
          setSourceId(slugParam);
          setSourceBadge(result.manifest.provider.toUpperCase());
          setActiveSection('ALL');
          setOnlyFavorites(false);
        })
        .catch((err) => {
          setGalleryActive(false);
          setLoadError(err instanceof Error ? err.message : 'No se pudo cargar la galería.');
        })
        .finally(() => {
          setLoading(false);
        });
      return;
    }

    const shortToken = params.get('g');
    const idParam = params.get('id');
    const target = shortToken && shortToken.trim().length > 0 ? shortToken.trim() : idParam?.trim();
    if (target && target.length > 0) {
      loadRemoteById(target).catch(() => {
        // Error banner is shown inline; fallback remains visible
      });
    }
  }, [loadRemoteById]);

  // Restore favorites for current gallery
  useEffect(() => {
    setFavorites(loadFavorites(storageKey));
  }, [storageKey]);

  const allPhotos = useMemo(() => flattenPhotos(manifest), [manifest]);
  const coverPhoto = useMemo(() => findCoverPhoto(manifest), [manifest]);

  const visiblePhotos = useMemo(() => {
    return allPhotos.filter((photo) => {
      if (activeSection !== 'ALL' && photo.sectionName !== activeSection) return false;
      if (onlyFavorites && !favorites.has(photo.id)) return false;
      return true;
    });
  }, [allPhotos, activeSection, onlyFavorites, favorites]);

  const selectedPhotos = useMemo(
    () => allPhotos.filter((photo) => favorites.has(photo.id)),
    [allPhotos, favorites]
  );

  const toggleFavorite = useCallback(
    (photoId: string) => {
      setFavorites((prev) => {
        const next = new Set(prev);
        if (next.has(photoId)) next.delete(photoId);
        else next.add(photoId);
        saveFavorites(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  const triggerDownload = useCallback((photo: FlattenedPhoto) => {
    const anchor = document.createElement('a');
    anchor.href = photo.download_url;
    anchor.download = photo.filename;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    showToast(`Descargando original: ${photo.filename}`);
  }, [showToast]);

  const handleDownloadSelected = useCallback(() => {
    if (selectedPhotos.length === 0) return;
    selectedPhotos.forEach((photo, idx) => {
      window.setTimeout(() => triggerDownload(photo), idx * 350);
    });
    showToast(`Iniciando descarga de ${selectedPhotos.length} archivos originales`);
  }, [selectedPhotos, triggerDownload, showToast]);

  const handleShareGallery = useCallback(async () => {
    const shareUrl = buildGalleryShareUrl(window.location.origin, sourceId || '/sample-gallery.json');
    const message = buildWhatsAppGalleryMessage(manifest, shareUrl);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Enlace de la galería copiado al portapapeles');
    } catch {
      window.open(buildWhatsAppLink(message), '_blank', 'noopener,noreferrer');
    }
  }, [manifest, sourceId, showToast]);

  const handleExportWhatsApp = useCallback(() => {
    const message = buildWhatsAppFavoritesMessage(manifest, selectedPhotos);
    window.open(buildWhatsAppLink(message), '_blank', 'noopener,noreferrer');
  }, [manifest, selectedPhotos]);

  const handleExportEmail = useCallback(() => {
    window.location.href = buildMailtoFavoritesLink(manifest, selectedPhotos);
  }, [manifest, selectedPhotos]);

  const handleClearFavorites = useCallback(() => {
    const empty = new Set<string>();
    setFavorites(empty);
    saveFavorites(storageKey, empty);
    setOnlyFavorites(false);
    showToast('Selección de favoritas reiniciada');
  }, [storageKey, showToast]);

  const handleResetDemo = useCallback(() => {
    setManifest(DEMO_MANIFEST);
    setSourceId('');
    setSourceBadge('DEMO');
    setGalleryActive(true);
    setActiveSection('ALL');
    setOnlyFavorites(false);
    setLoadError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('s');
    url.searchParams.delete('id');
    url.searchParams.delete('g');
    window.history.replaceState({}, '', url.toString());
    showToast('Galería DEMO restaurada');
  }, [showToast]);

  if (!galleryActive && !loading) {
    return (
      <>
        <LandingHome
          loadError={loadError}
          onOpenByQuery={(value) => {
            loadRemoteById(value).catch(() => {
              // Error shown inline on LandingHome
            });
          }}
          onExploreDemo={() => {
            setManifest(DEMO_MANIFEST);
            setSourceId('');
            setSourceBadge('DEMO');
            setGalleryActive(true);
            setLoadError(null);
          }}
          onOpenSourceModal={() => setSourceModalOpen(true)}
        />
        <SourceModal
          open={sourceModalOpen}
          initialSourceId={sourceId}
          onClose={() => setSourceModalOpen(false)}
          onLoadRemote={loadRemoteById}
          onLoadManifest={(nextManifest, label) => {
            setManifest(nextManifest);
            setSourceId('');
            setSourceBadge(label);
            setGalleryActive(true);
            setActiveSection('ALL');
            setOnlyFavorites(false);
            setLoadError(null);
            showToast(`Manifiesto validado: ${nextManifest.title}`);
          }}
          onResetDemo={handleResetDemo}
        />
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <TopBar
        activeRoute="gallery"
        providerBadge={sourceBadge}
        onOpenSource={() => setSourceModalOpen(true)}
        onShare={handleShareGallery}
      />

      {loadError ? (
        <div
          role="alert"
          className="border-b border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-3 text-center text-xs text-[var(--danger)] sm:px-6"
        >
          {loadError} — Mostrando galería de respaldo.
        </div>
      ) : null}

      <main className="pb-28">
        {/* Hero Cover Band — ArtCraft brutalist framing */}
        <section className="border-b border-[var(--line)] bg-[var(--panel)]">
          <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:grid-cols-12">
            <div className="flex flex-col justify-between gap-6 border-b border-[var(--line)] p-6 sm:p-10 lg:col-span-5 lg:border-b-0 lg:border-r">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="hud-label rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2 py-1 text-[var(--accent-ink)]">
                    {manifest.date}
                  </span>
                  <span className="hud-label text-[var(--faint)]">
                    {allPhotos.length} FOTOS · {manifest.sections.length} SECCIONES
                  </span>
                </div>

                <h1 className="font-display text-3xl leading-[1.08] text-[var(--ink-strong)] sm:text-4xl lg:text-[42px]">
                  {manifest.title}
                </h1>

                {manifest.description ? (
                  <p className="max-w-prose text-sm leading-relaxed text-[var(--muted)]">
                    {manifest.description}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-5">
                <div>
                  <p className="hud-label text-[var(--faint)]">Fotografía / Estudio</p>
                  <p className="mt-1 text-sm font-medium text-[var(--ink-strong)]">
                    {manifest.photographer ?? 'Archivo Zero-DB'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {coverPhoto ? (
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(0)}
                      className="hud-label flex h-[36px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] transition-opacity hover:opacity-90"
                    >
                      <Maximize2 size={13} aria-hidden="true" />
                      Ver galería
                    </button>
                  ) : null}
                  <a
                    href="/studio"
                    className="hud-label flex h-[36px] items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)] no-underline hover:border-[var(--line-strong)]"
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    Studio
                  </a>
                </div>
              </div>
            </div>

            <div className="relative bg-[var(--sunken)] lg:col-span-7">
              {coverPhoto ? (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  aria-label={`Abrir portada ${coverPhoto.filename} en pantalla completa`}
                  className="corner-ticks group relative block h-[320px] w-full cursor-pointer overflow-hidden border-0 bg-[var(--sunken)] p-0 sm:h-[420px] lg:h-[460px]"
                >
                  <DriveImage
                    src={coverPhoto.thumb_url}
                    photoId={coverPhoto.id}
                    alt={coverPhoto.alt ?? manifest.title}
                    loading="eager"
                    fetchPriority="high"
                    width={coverPhoto.width}
                    height={coverPhoto.height}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-[#060607]/85 via-[#060607]/30 to-transparent p-4">
                    <span className="hud-label text-white/80">
                      PORTADA · {coverPhoto.filename}
                    </span>
                    <span className="hud-label rounded-[3px] border border-white/25 bg-[#0a0a0c]/75 px-2 py-1 text-white">
                      {coverPhoto.width} × {coverPhoto.height}
                    </span>
                  </div>
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Filter & Layout Toolbar */}
        <div className="sticky top-[56px] z-20 border-b border-[var(--line)] bg-[var(--bg)]/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Secciones de la galería">
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'ALL'}
                onClick={() => setActiveSection('ALL')}
                className={`hud-label h-[32px] cursor-pointer rounded-[3px] border px-3 transition-colors ${
                  activeSection === 'ALL'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                }`}
              >
                Todas ({allPhotos.length})
              </button>

              {manifest.sections.map((section) => (
                <button
                  key={section.name}
                  type="button"
                  role="tab"
                  aria-selected={activeSection === section.name}
                  onClick={() => setActiveSection(section.name)}
                  className={`hud-label h-[32px] cursor-pointer rounded-[3px] border px-3 transition-colors ${
                    activeSection === section.name
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                  }`}
                >
                  {section.name} ({section.photos.length})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                aria-pressed={onlyFavorites}
                className={`hud-label flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[3px] border px-3 transition-colors ${
                  onlyFavorites
                    ? 'border-[var(--accent-ink)] bg-[var(--wash-selected)] text-[var(--accent-ink)]'
                    : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                }`}
              >
                <Heart size={12} fill={onlyFavorites ? 'currentColor' : 'none'} aria-hidden="true" />
                Favoritas ({favorites.size})
              </button>

              <div className="flex overflow-hidden rounded-[3px] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setLayout('masonry')}
                  aria-pressed={layout === 'masonry'}
                  aria-label="Vista editorial masonry"
                  title="Vista editorial"
                  className={`flex h-[32px] w-[34px] cursor-pointer items-center justify-center transition-colors ${
                    layout === 'masonry'
                      ? 'bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                      : 'bg-[var(--controls)] text-[var(--muted)] hover:text-[var(--ink-strong)]'
                  }`}
                >
                  <Columns2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('grid')}
                  aria-pressed={layout === 'grid'}
                  aria-label="Vista cuadrícula uniforme"
                  title="Cuadrícula uniforme"
                  className={`flex h-[32px] w-[34px] cursor-pointer items-center justify-center border-l border-[var(--line)] transition-colors ${
                    layout === 'grid'
                      ? 'bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                      : 'bg-[var(--controls)] text-[var(--muted)] hover:text-[var(--ink-strong)]'
                  }`}
                >
                  <LayoutGrid size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Media Grid */}
        <section className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
          {loading ? (
            <div className="border border-[var(--line)] bg-[var(--panel)] p-12 text-center">
              <p className="hud-label text-[var(--accent-ink)]">Cargando gallery.json...</p>
            </div>
          ) : visiblePhotos.length === 0 ? (
            <div className="border border-[var(--line)] bg-[var(--panel)] p-12 text-center">
              <p className="hud-label text-[var(--muted)]">Sin fotografías en este filtro</p>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('ALL');
                  setOnlyFavorites(false);
                }}
                className="hud-label mt-4 h-[34px] cursor-pointer rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)]"
              >
                Mostrar todas las fotos
              </button>
            </div>
          ) : layout === 'masonry' ? (
            <div className="columns-2 gap-2.5 space-y-2.5 sm:gap-4 sm:space-y-4 lg:columns-3">
              {visiblePhotos.map((photo, visibleIdx) => {
                const isFav = favorites.has(photo.id);
                return (
                  <article
                    key={photo.id}
                    className={`group relative break-inside-avoid overflow-hidden border bg-[var(--panel)] transition-colors ${
                      isFav ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--line)] hover:border-[var(--line-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(visibleIdx)}
                      aria-label={`Abrir ${photo.filename} (${photo.sectionName})`}
                      className="block w-full cursor-pointer border-0 bg-[var(--sunken)] p-0 text-left"
                    >
                      <DriveImage
                        src={photo.thumb_url}
                        photoId={photo.id}
                        alt={photo.alt ?? photo.filename}
                        loading="lazy"
                        width={photo.width}
                        height={photo.height}
                        preserveNaturalAspect
                        style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                        className="block h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
                      />
                    </button>

                    <div className="flex items-center justify-between gap-1.5 border-t border-[var(--line)] bg-[var(--panel)] px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
                      <div className="min-w-0">
                        <p className="hud-label truncate text-[10px] text-[var(--ink)] sm:text-[11px]">{photo.filename}</p>
                        <p className="hud-label mt-0.5 hidden text-[10px] text-[var(--faint)] sm:block">
                          {photo.sectionName} · {photo.width}×{photo.height}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleFavorite(photo.id)}
                          aria-pressed={isFav}
                          aria-label={isFav ? `Quitar ${photo.filename} de favoritas` : `Marcar ${photo.filename} como favorita`}
                          className={`flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[3px] border transition-colors sm:h-[30px] sm:w-[30px] ${
                            isFav
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                              : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                          }`}
                        >
                          <Heart size={12} fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerDownload(photo)}
                          aria-label={`Descargar original ${photo.filename}`}
                          className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)] sm:h-[30px] sm:w-[30px]"
                        >
                          <Download size={12} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {visiblePhotos.map((photo, visibleIdx) => {
                const isFav = favorites.has(photo.id);
                return (
                  <article
                    key={photo.id}
                    className={`group overflow-hidden border bg-[var(--panel)] transition-colors ${
                      isFav ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--line)] hover:border-[var(--line-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(visibleIdx)}
                      aria-label={`Abrir ${photo.filename}`}
                      className="block aspect-square w-full cursor-pointer overflow-hidden border-0 bg-[var(--sunken)] p-0"
                    >
                      <DriveImage
                        src={photo.thumb_url}
                        photoId={photo.id}
                        alt={photo.alt ?? photo.filename}
                        loading="lazy"
                        width={photo.width}
                        height={photo.height}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>

                    <div className="flex items-center justify-between gap-1.5 border-t border-[var(--line)] px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
                      <span className="hud-label truncate text-[10px] text-[var(--ink)] sm:text-[11px]">{photo.filename}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleFavorite(photo.id)}
                          aria-pressed={isFav}
                          aria-label={isFav ? `Quitar ${photo.filename} de favoritas` : `Marcar ${photo.filename} como favorita`}
                          className={`flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-[3px] border transition-colors sm:h-[28px] sm:w-[28px] ${
                            isFav
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                              : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:text-[var(--ink-strong)]'
                          }`}
                        >
                          <Heart size={11} fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerDownload(photo)}
                          aria-label={`Descargar ${photo.filename}`}
                          className="flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:text-[var(--ink-strong)] sm:h-[28px] sm:w-[28px]"
                        >
                          <Download size={11} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Footer aligned with ArtCraft hairline spec */}
      <footer className="border-t border-[var(--line)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="hud-label text-[var(--ink-strong)]">GALLERYCRAFT v0.1</span>
            <span className="hud-label text-[var(--faint)]">ZERO-DB · ZERO-SERVER · MIT/APACHE-2.0</span>
          </div>
          <span className="hud-label text-[var(--faint)]">
            ALINEADO CON LA SUITE ARTCRAFT (STORYTOLD)
          </span>
        </div>
      </footer>

      <Lightbox
        photos={visiblePhotos}
        activeIndex={lightboxIndex}
        favorites={favorites}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={(nextIdx) => setLightboxIndex(nextIdx)}
        onToggleFavorite={toggleFavorite}
        onDownload={triggerDownload}
      />

      <SourceModal
        open={sourceModalOpen}
        initialSourceId={sourceId}
        onClose={() => setSourceModalOpen(false)}
        onLoadRemote={loadRemoteById}
        onLoadManifest={(nextManifest, label) => {
          setManifest(nextManifest);
          setSourceId('');
          setSourceBadge(label);
          setActiveSection('ALL');
          setOnlyFavorites(false);
          setLoadError(null);
          showToast(`Manifiesto validado: ${nextManifest.title}`);
        }}
        onResetDemo={handleResetDemo}
      />

      <FavoritesBar
        count={selectedPhotos.length}
        onlyFavorites={onlyFavorites}
        onToggleFilter={() => setOnlyFavorites((prev) => !prev)}
        onDownloadSelected={handleDownloadSelected}
        onExportWhatsApp={handleExportWhatsApp}
        onExportEmail={handleExportEmail}
        onClear={handleClearFavorites}
      />

      {/* Live region toast */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-[68px] z-40 flex items-center gap-2 border border-[var(--line-strong)] bg-[var(--panel)] px-3.5 py-2.5 shadow-[var(--shadow-overlay)]"
        >
          <Check size={14} className="text-[var(--accent-ink)]" aria-hidden="true" />
          <span className="hud-label text-[var(--ink-strong)]">{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
