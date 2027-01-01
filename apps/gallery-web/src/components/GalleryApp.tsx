import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Columns2,
  Download,
  Heart,
  LayoutGrid,
  Lock,
  Share2,
} from 'lucide-react';
import { DEMO_MANIFEST } from '../lib/demo';
import { loadFavorites, saveFavorites } from '../lib/favorites';
import { useLang } from '../lib/i18n';
import {
  extractGallerySlug,
  fetchGalleryBySlug,
  fetchManifest,
  GalleryLockedError,
  unlockClientGallery,
} from '../lib/providers';
import { findCoverPhoto, flattenPhotos, galleryKey } from '../lib/schema';
import { encodeShortLink } from '../lib/shortlink';
import {
  buildGalleryShareUrl,
  buildMailtoFavoritesLink,
  buildWhatsAppFavoritesMessage,
  buildWhatsAppGalleryMessage,
  buildWhatsAppLink,
} from '../lib/share';
import { downloadPhotosAsZip, type ZipProgress } from '../lib/zip-download';
import type { FlattenedPhoto, GalleryManifest } from '../lib/types';
import { FavoritesBar } from './FavoritesBar';
import { GalleryHero } from './GalleryHero';
import { GalleryTile } from './GalleryTile';
import { LandingHome } from './LandingHome';
import { Lightbox } from './Lightbox';
import { TopBar } from './TopBar';

type LayoutMode = 'grid' | 'masonry';

function isDemoRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const p = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/g/ejemplo') return true;
  const s = p.get('s')?.trim().toLowerCase();
  const id = p.get('id')?.trim().toLowerCase();
  return s === 'ejemplo' || id === 'ejemplo';
}

function hasGalleryQueryParams(): boolean {
  if (typeof window === 'undefined') return false;
  const p = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/\/+$/, '');
  return Boolean(p.get('s')?.trim() || p.get('g')?.trim() || p.get('id')?.trim() || path === '/g/ejemplo');
}

interface GalleryAppProps {
  demoMode?: boolean;
}

export function GalleryApp({ demoMode = false }: GalleryAppProps = {}) {
  const [lang] = useLang();
  const isEs = lang === 'es';
  const [manifest, setManifest] = useState<GalleryManifest | null>(demoMode ? DEMO_MANIFEST : null);
  const [sourceId, setSourceId] = useState(demoMode ? 'ejemplo' : '');
  const [sourceBadge, setSourceBadge] = useState<string>(demoMode ? 'DEMO' : '');
  const [loading, setLoading] = useState<boolean>(() => !demoMode && !isDemoRoute() && hasGalleryQueryParams());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [galleryActive, setGalleryActive] = useState<boolean>(() => demoMode || hasGalleryQueryParams());
  const [lockedGallery, setLockedGallery] = useState<{
    slug: string;
    title: string;
    date: string;
    provider: string;
  } | null>(null);
  const [clientPasswordInput, setClientPasswordInput] = useState('');
  const [clientUnlockError, setClientUnlockError] = useState<string | null>(null);
  const [clientUnlocking, setClientUnlocking] = useState(false);

  const [activeSection, setActiveSection] = useState<string>('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [layout, setLayout] = useState<LayoutMode>('masonry');
  const [masonryCols, setMasonryCols] = useState(4);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    const syncCols = () => setMasonryCols(window.innerWidth >= 1024 ? 4 : 2);
    syncCols();
    window.addEventListener('resize', syncCols);
    return () => window.removeEventListener('resize', syncCols);
  }, []);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState<ZipProgress | null>(null);
  const [loadedPhotosCount, setLoadedPhotosCount] = useState(0);
  const [failedPhotosCount, setFailedPhotosCount] = useState(0);

  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  useEffect(() => {
    setLoadedPhotosCount(0);
    setFailedPhotosCount(0);
  }, [manifest, sourceId]);

  const storageKey = useMemo(() => (manifest ? galleryKey(manifest, sourceId) : 'gallerycraft:favs:empty'), [manifest, sourceId]);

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

  // Hydrate from demoMode, D1 short slug (?s=), compact token (?g=), or legacy (?id=) on mount
  useEffect(() => {
    document.documentElement.classList.remove('gc-pending-gallery');
    const pathname = window.location.pathname.replace(/\/+$/, '');
    if (demoMode || pathname === '/g/ejemplo') {
      setManifest(DEMO_MANIFEST);
      setSourceId('ejemplo');
      setSourceBadge('DEMO');
      setGalleryActive(true);
      setActiveSection('ALL');
      setOnlyFavorites(false);
      setLoading(false);
      setLoadError(null);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const slugParam = params.get('s')?.trim();
    const shortToken = params.get('g')?.trim();
    const idParam = params.get('id')?.trim();

    // Treat short ?id=<slug> links (e.g. ?id=gyJSKS, < 16 chars so Drive IDs stay distinct) as D1 slugs
    const resolvedSlug =
      slugParam ||
      (!shortToken && idParam && idParam.length < 16 ? extractGallerySlug(idParam) : null);

    if (resolvedSlug?.toLowerCase() === 'ejemplo') {
      setManifest(DEMO_MANIFEST);
      setSourceId('ejemplo');
      setSourceBadge('DEMO');
      setGalleryActive(true);
      setActiveSection('ALL');
      setOnlyFavorites(false);
      setLoading(false);
      setLoadError(null);
      return;
    }
    if (resolvedSlug) {
      setGalleryActive(true);
      setLoading(true);
      setLoadError(null);
      fetchGalleryBySlug(resolvedSlug)
        .then((result) => {
          setManifest(result.manifest);
          setSourceId(resolvedSlug);
          setSourceBadge(result.manifest.provider.toUpperCase());
          setActiveSection('ALL');
          setOnlyFavorites(false);
        })
        .catch((err) => {
          if (err instanceof GalleryLockedError) {
            setLockedGallery({
              slug: err.slug,
              title: err.title,
              date: err.date,
              provider: err.provider,
            });
            setGalleryActive(true);
            setLoadError(null);
            return;
          }
          setGalleryActive(false);
          setLoadError(err instanceof Error ? err.message : 'No se pudo cargar la galería.');
        })
        .finally(() => {
          setLoading(false);
        });
      return;
    }

    const target = shortToken && shortToken.length > 0 ? shortToken : idParam;
    if (target && target.length > 0) {
      loadRemoteById(target).catch(() => {
        // Error banner is shown inline; fallback remains visible
      });
    }
  }, [demoMode, loadRemoteById]);

  // Restore favorites for current gallery
  useEffect(() => {
    setFavorites(loadFavorites(storageKey));
  }, [storageKey]);

  // Auto-hide main header when scrolling down inside an active gallery; reveal when scrolling up or at top
  useEffect(() => {
    if (!galleryActive) {
      setHeaderHidden(false);
      return;
    }

    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY;
      if (y < 64) {
        setHeaderHidden(false);
      } else if (delta > 10 && y > 120) {
        setHeaderHidden(true);
      } else if (delta < -14) {
        setHeaderHidden(false);
      }
      lastY = y;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [galleryActive]);

  const allPhotos = useMemo(() => (manifest ? flattenPhotos(manifest) : []), [manifest]);
  const coverPhoto = useMemo(() => (manifest ? findCoverPhoto(manifest) : null), [manifest]);
  const isDriveUnavailable =
    !demoMode &&
    manifest?.provider === 'gdrive' &&
    allPhotos.length > 0 &&
    loadedPhotosCount === 0 &&
    failedPhotosCount >= Math.min(4, allPhotos.length);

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

  const handleDownloadAllZip = useCallback(async () => {
    if (!manifest || allPhotos.length === 0 || zipping) return;
    setZipping(true);
    setZipProgress({ completed: 0, total: allPhotos.length });
    try {
      const result = await downloadPhotosAsZip(allPhotos, manifest.title, (progress) => {
        setZipProgress(progress);
      });
      if (result.failed > 0) {
        showToast(
          isEs
            ? `ZIP descargado (${result.downloaded} fotos, ${result.failed} omitidas)`
            : `ZIP downloaded (${result.downloaded} photos, ${result.failed} skipped)`
        );
      } else {
        showToast(
          isEs
            ? `ZIP listo (${result.downloaded} fotos)`
            : `ZIP ready (${result.downloaded} photos)`
        );
      }
    } catch {
      showToast(
        isEs
          ? 'No se pudo generar el ZIP desde el navegador.'
          : 'Could not generate ZIP in browser.'
      );
    } finally {
      setZipping(false);
      setZipProgress(null);
    }
  }, [manifest, allPhotos, zipping, isEs, showToast]);

  const handleShareGallery = useCallback(async () => {
    if (!manifest) return;
    const shareUrl = buildGalleryShareUrl(window.location.origin, sourceId);
    const message = buildWhatsAppGalleryMessage(manifest, shareUrl);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Enlace de la galería copiado al portapapeles');
    } catch {
      window.open(buildWhatsAppLink(message), '_blank', 'noopener,noreferrer');
    }
  }, [manifest, sourceId, showToast]);

  const handleExportWhatsApp = useCallback(() => {
    if (!manifest) return;
    const message = buildWhatsAppFavoritesMessage(manifest, selectedPhotos);
    window.open(buildWhatsAppLink(message), '_blank', 'noopener,noreferrer');
  }, [manifest, selectedPhotos]);

  const handleExportEmail = useCallback(() => {
    if (!manifest) return;
    window.location.href = buildMailtoFavoritesLink(manifest, selectedPhotos);
  }, [manifest, selectedPhotos]);

  const handleClearFavorites = useCallback(() => {
    const empty = new Set<string>();
    setFavorites(empty);
    saveFavorites(storageKey, empty);
    setOnlyFavorites(false);
    showToast('Selección de favoritas reiniciada');
  }, [storageKey, showToast]);

  if (!galleryActive || (!manifest && !loading)) {
    return (
      <LandingHome
        loadError={loadError}
        onOpenByQuery={(value) => {
          loadRemoteById(value).catch(() => {
            // Error shown inline on LandingHome
          });
        }}
      />
    );
  }

  const handleClientUnlock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lockedGallery) return;
    if (clientPasswordInput.length < 4) {
      setClientUnlockError(
        isEs
          ? 'Introduce el PIN de acceso (mínimo 4 caracteres).'
          : 'Enter the access PIN (min. 4 characters).'
      );
      return;
    }

    setClientUnlocking(true);
    setClientUnlockError(null);
    try {
      const result = await unlockClientGallery(lockedGallery.slug, clientPasswordInput);
      setManifest(result.manifest);
      setSourceId(lockedGallery.slug);
      setSourceBadge(result.manifest.provider.toUpperCase());
      setLockedGallery(null);
      setClientPasswordInput('');
      setActiveSection('ALL');
      setOnlyFavorites(false);
    } catch (err) {
      setClientUnlockError(
        err instanceof Error ? err.message : isEs ? 'PIN incorrecto.' : 'Incorrect PIN.'
      );
    } finally {
      setClientUnlocking(false);
    }
  };

  if (lockedGallery && !manifest) {
    return (
      <div className="min-h-svh bg-[var(--bg)] text-[var(--ink)]">
        <TopBar activeRoute="gallery" />
        <main className="mx-auto flex min-h-[calc(100svh-var(--topbar-h))] max-w-md flex-col items-center justify-center px-4 py-12">
          <form
            onSubmit={(e) => void handleClientUnlock(e)}
            className="w-full space-y-5 border border-[var(--line-strong)] bg-[var(--panel)] p-6 sm:p-8"
          >
            <div className="flex flex-col items-center text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent-ink)]">
                <Lock size={20} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="hud-label text-[10px] text-[var(--accent-ink)]">
                {isEs ? 'Galería protegida' : 'Protected gallery'}
              </p>
              <h1 className="mt-2 font-display text-2xl uppercase tracking-[0.04em] text-[var(--ink-strong)]">
                {lockedGallery.title}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                {isEs
                  ? 'Introduce el PIN que te compartió el fotógrafo para ver y descargar las fotos.'
                  : 'Enter the PIN shared by the photographer to view and download the photos.'}
              </p>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                name="gallery-client-access"
                autoComplete="off"
                autoFocus
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                value={clientPasswordInput}
                onChange={(e) => setClientPasswordInput(e.target.value)}
                placeholder={isEs ? 'PIN de acceso' : 'Access PIN'}
                className="gc-masked-input w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3.5 py-2.5 text-center text-sm text-[var(--ink-strong)] placeholder:text-[var(--faint)] focus:border-[var(--accent)] focus:outline-none"
              />

              {clientUnlockError ? (
                <p
                  role="alert"
                  className="border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-center text-xs text-[var(--danger)]"
                >
                  {clientUnlockError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={clientUnlocking}
                className="hud-label h-[42px] w-full cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
              >
                {clientUnlocking
                  ? isEs
                    ? 'Verificando...'
                    : 'Verifying...'
                  : isEs
                    ? 'Entrar a la galería'
                    : 'Open gallery'}
              </button>
            </div>
          </form>
        </main>
      </div>
    );
  }

  if (!manifest) {
    return (
      <div className="min-h-svh bg-[var(--bg)] text-[var(--ink)]">
        <TopBar activeRoute="gallery" />
        <main className="flex min-h-[calc(100svh-var(--topbar-h))] flex-col items-center justify-center gap-3 px-4 text-center">
          <span
            aria-hidden="true"
            className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-[var(--accent-ink)]"
          />
          <p className="hud-label text-[var(--accent-ink)]">
            {isEs ? 'Cargando galería...' : 'Loading gallery...'}
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-svh bg-[var(--bg)] text-[var(--ink)]">
      <TopBar
        activeRoute="gallery"
        providerBadge={sourceBadge}
        hidden={headerHidden}
        onShare={handleShareGallery}
      />

      {loadError ? (
        <div
          role="alert"
          className="border-b border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-3 text-center text-xs text-[var(--danger)] sm:px-6"
        >
          {loadError} — {isEs ? 'Mostrando galería de respaldo.' : 'Showing fallback gallery.'}
        </div>
      ) : null}

      <main className="pb-28">
        {/* Configurable Hero Cover (defaults to centered full-bleed cover) */}
        <GalleryHero
          manifest={manifest}
          coverPhoto={coverPhoto}
          photoCount={allPhotos.length}
          onViewGallery={() => {
            document.getElementById('gallery-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onOpenCover={() => setLightboxIndex(0)}
        />

        {/* Sleek Gallery Header & Controls Bar */}
        <div
          className={`sticky z-20 border-b border-[var(--line)] bg-[var(--bg)]/95 backdrop-blur-md ${
            headerHidden ? 'top-0' : 'top-[56px]'
          }`}
        >
          <div className="flex w-full flex-nowrap items-center justify-between gap-2 px-3 py-2 sm:px-5 sm:py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-strong)] sm:text-sm">
                {manifest.title}
              </p>
              {manifest.photographer ? (
                <p className="hud-label mt-0.5 hidden truncate text-[10px] text-[var(--faint)] sm:block">
                  {manifest.photographer}
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              {manifest.sections.length > 1 ? (
                <div className="mr-1 flex flex-wrap items-center gap-1" role="tablist" aria-label={isEs ? 'Secciones de la galería' : 'Gallery sections'}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeSection === 'ALL'}
                    onClick={() => setActiveSection('ALL')}
                    className={`hud-label h-[30px] cursor-pointer rounded-[3px] border px-2.5 text-[10px] transition-colors ${
                      activeSection === 'ALL'
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                    }`}
                  >
                    {isEs ? 'Todas' : 'All'} ({allPhotos.length})
                  </button>

                  {manifest.sections.map((section) => (
                    <button
                      key={section.name}
                      type="button"
                      role="tab"
                      aria-selected={activeSection === section.name}
                      onClick={() => setActiveSection(section.name)}
                      className={`hud-label h-[30px] cursor-pointer rounded-[3px] border px-2.5 text-[10px] transition-colors ${
                        activeSection === section.name
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                      }`}
                    >
                      {section.name} ({section.photos.length})
                    </button>
                  ))}
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                aria-pressed={onlyFavorites}
                title={isEs ? 'Filtrar favoritas' : 'Filter favorites'}
                className={`hud-label flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[3px] border px-2.5 text-[10px] transition-colors ${
                  onlyFavorites
                    ? 'border-[var(--accent-ink)] bg-[var(--wash-selected)] text-[var(--accent-ink)]'
                    : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                }`}
              >
                <Heart size={12} fill={onlyFavorites ? 'currentColor' : 'none'} aria-hidden="true" />
                <span>{favorites.size}</span>
              </button>

              {selectedPhotos.length > 0 ? (
                <button
                  type="button"
                  onClick={handleDownloadSelected}
                  aria-label={isEs ? 'Descargar favoritas' : 'Download favorites'}
                  title={isEs ? 'Descargar favoritas' : 'Download favorites'}
                  className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
                >
                  <Download size={13} aria-hidden="true" />
                </button>
              ) : null}

              {allPhotos.length > 0 ? (
                <button
                  type="button"
                  disabled={zipping}
                  onClick={() => void handleDownloadAllZip()}
                  aria-label={isEs ? 'Descargar todas en .zip' : 'Download all as .zip'}
                  title={isEs ? 'Descargar todas las fotos en .zip' : 'Download all photos as .zip'}
                  className="hud-label flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2.5 text-[10px] text-[var(--ink-strong)] hover:border-[var(--line-strong)] disabled:opacity-60"
                >
                  <Archive size={12} aria-hidden="true" />
                  <span>
                    {zipping && zipProgress
                      ? `${zipProgress.completed}/${zipProgress.total}`
                      : isEs
                        ? 'Descargar'
                        : 'Download'}
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleShareGallery}
                aria-label={isEs ? 'Compartir galería' : 'Share gallery'}
                title={isEs ? 'Compartir enlace' : 'Share link'}
                className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
              >
                <Share2 size={13} aria-hidden="true" />
              </button>

              <div className="flex overflow-hidden rounded-[3px] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setLayout('masonry')}
                  aria-pressed={layout === 'masonry'}
                  aria-label={isEs ? 'Vista editorial masonry' : 'Masonry editorial view'}
                  title={isEs ? 'Vista editorial' : 'Editorial view'}
                  className={`flex h-[30px] w-[30px] cursor-pointer items-center justify-center transition-colors ${
                    layout === 'masonry'
                      ? 'bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                      : 'bg-[var(--controls)] text-[var(--muted)] hover:text-[var(--ink-strong)]'
                  }`}
                >
                  <Columns2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('grid')}
                  aria-pressed={layout === 'grid'}
                  aria-label={isEs ? 'Vista cuadrícula uniforme' : 'Uniform square grid'}
                  title={isEs ? 'Cuadrícula uniforme' : 'Square grid'}
                  className={`flex h-[30px] w-[30px] cursor-pointer items-center justify-center border-l border-[var(--line)] transition-colors ${
                    layout === 'grid'
                      ? 'bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                      : 'bg-[var(--controls)] text-[var(--muted)] hover:text-[var(--ink-strong)]'
                  }`}
                >
                  <LayoutGrid size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Media Grid (symmetric outer margin matching photo gap, 4 columns on desktop) */}
        <section id="gallery-grid" className="w-full scroll-mt-[118px] px-1 py-1 sm:px-1.5 sm:py-1.5">
          {loading ? (
            <div className="border-y border-[var(--line)] bg-[var(--panel)] p-12 text-center">
              <p className="hud-label text-[var(--accent-ink)]">
                {isEs ? 'Cargando galería...' : 'Loading gallery...'}
              </p>
            </div>
          ) : isDriveUnavailable ? (
            <div
              role="alert"
              className="mx-auto my-8 max-w-lg border border-[var(--line)] bg-[var(--panel)] p-8 text-center"
            >
              <p className="hud-label text-[var(--danger)]">
                {isEs ? 'Galería no disponible' : 'Gallery unavailable'}
              </p>
              <h2 className="font-display mt-2 text-2xl text-[var(--ink-strong)]">
                {isEs
                  ? 'No se han podido cargar las fotografías'
                  : 'Could not load photographs'}
              </h2>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {isEs
                  ? 'Es posible que el fotógrafo haya eliminado esta carpeta de Google Drive o la haya puesto en privado.'
                  : 'The photographer may have removed this Google Drive folder or set it to private.'}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="hud-label mt-5 h-[36px] cursor-pointer rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[10px] text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]"
              >
                {isEs ? 'Reintentar' : 'Retry'}
              </button>
            </div>
          ) : visiblePhotos.length === 0 ? (
            <div className="border-y border-[var(--line)] bg-[var(--panel)] p-12 text-center">
              <p className="hud-label text-[var(--muted)]">
                {isEs ? 'Sin fotografías en este filtro' : 'No photos in this filter'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('ALL');
                  setOnlyFavorites(false);
                }}
                className="hud-label mt-4 h-[34px] cursor-pointer rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)]"
              >
                {isEs ? 'Mostrar todas las fotos' : 'Show all photos'}
              </button>
            </div>
          ) : layout === 'masonry' ? (
            <div className="grid grid-cols-2 items-start gap-1 sm:gap-1.5 lg:grid-cols-4">
              {Array.from({ length: masonryCols }, (_, colIdx) => (
                <div key={colIdx} className="flex min-w-0 flex-col">
                  {visiblePhotos.map((photo, visibleIdx) =>
                    visibleIdx % masonryCols === colIdx ? (
                      <GalleryTile
                        key={photo.id}
                        photo={photo}
                        isFavorite={favorites.has(photo.id)}
                        variant="masonry"
                        onOpen={() => setLightboxIndex(visibleIdx)}
                        onToggleFavorite={() => toggleFavorite(photo.id)}
                        onDownload={() => triggerDownload(photo)}
                        onImageLoad={() => setLoadedPhotosCount((c) => c + 1)}
                        onImageFail={() => setFailedPhotosCount((c) => c + 1)}
                      />
                    ) : null
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1 sm:gap-1.5 lg:grid-cols-4">
              {visiblePhotos.map((photo, visibleIdx) => (
                <GalleryTile
                  key={photo.id}
                  photo={photo}
                  isFavorite={favorites.has(photo.id)}
                  variant="square"
                  onOpen={() => setLightboxIndex(visibleIdx)}
                  onToggleFavorite={() => toggleFavorite(photo.id)}
                  onDownload={() => triggerDownload(photo)}
                  onImageLoad={() => setLoadedPhotosCount((c) => c + 1)}
                  onImageFail={() => setFailedPhotosCount((c) => c + 1)}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Footer aligned with ArtCraft hairline spec */}
      <footer className="border-t border-[var(--line)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="hud-label text-[var(--ink-strong)]">GALLERYCRAFT v0.1</span>
            <span className="hud-label text-[var(--faint)]">ZERO MEDIA HOSTING · SQLITE METADATA · MIT/APACHE-2.0</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="/privacy" className="hud-label text-[var(--faint)] no-underline hover:text-[var(--ink-strong)]">
              {isEs ? 'Privacidad' : 'Privacy'}
            </a>
            <a href="/terms" className="hud-label text-[var(--faint)] no-underline hover:text-[var(--ink-strong)]">
              {isEs ? 'Términos' : 'Terms'}
            </a>
            <span className="hud-label text-[var(--faint)]">
              INSPIRED BY ARTCRAFT
            </span>
          </div>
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
