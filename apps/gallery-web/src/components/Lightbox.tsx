import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Loader2,
  Minus,
  MoveHorizontal,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useLang } from '../lib/i18n';
import { buildThumbFallbackChain } from '../lib/providers';
import type { FlattenedPhoto } from '../lib/types';
import { DriveImage } from './DriveImage';

interface LightboxProps {
  photos: FlattenedPhoto[];
  activeIndex: number | null;
  favorites: ReadonlySet<string>;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
  onToggleFavorite: (photoId: string) => void;
  onDownload: (photo: FlattenedPhoto) => void;
}

interface ProgressiveStageImageProps {
  photo: FlattenedPhoto;
  isEs: boolean;
  onHdReady?: (ready: boolean) => void;
  style?: React.CSSProperties;
  className?: string;
  onDoubleClick?: () => void;
}

function resolveHighResSrc(photo: FlattenedPhoto): string {
  const dl = photo.download_url?.trim();
  if (dl && !dl.includes('drive.google.com/uc')) {
    if (dl.includes('dropbox.com') && dl.includes('dl=1')) {
      return dl.replace(/([?&])dl=1\b/, '$1raw=1');
    }
    return dl;
  }
  return photo.thumb_url;
}

function ProgressiveStageImage({
  photo,
  isEs,
  onHdReady,
  style,
  className,
  onDoubleClick,
}: ProgressiveStageImageProps) {
  const thumbSrc = buildThumbFallbackChain(photo.thumb_url, photo.id, 1200)[0] ?? photo.thumb_url;
  const hdSrc = resolveHighResSrc(photo);
  const [hdLoaded, setHdLoaded] = useState(false);
  const [hdFailed, setHdFailed] = useState(false);

  useEffect(() => {
    setHdLoaded(false);
    setHdFailed(false);
    onHdReady?.(false);
  }, [photo.id, hdSrc]);

  return (
    <div
      className="relative flex items-center justify-center"
      style={style}
      onDoubleClick={onDoubleClick}
    >
      {/* Instant cached thumbnail so there is never a black pop-in */}
      <img
        src={thumbSrc}
        alt={photo.alt ?? photo.filename}
        referrerPolicy="no-referrer"
        draggable={false}
        className={className}
      />

      {/* High-resolution overlay fading in seamlessly once loaded */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 ${
          hdLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <DriveImage
          key={`hd-${photo.id}`}
          src={hdSrc}
          photoId={photo.id}
          alt={photo.alt ?? photo.filename}
          loading="eager"
          preferredSize={2400}
          showLoader={false}
          draggable={false}
          className={className}
          onImageLoad={() => {
            setHdLoaded(true);
            onHdReady?.(true);
          }}
          onImageFail={() => {
            setHdFailed(true);
            onHdReady?.(true);
          }}
        />
      </div>

      {/* Subtle non-blocking HD loader pill while upgrading from thumbnail */}
      {!hdLoaded && !hdFailed ? (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-[#0a0a0c]/80 px-3 py-1 backdrop-blur-md"
        >
          <Loader2 size={12} className="animate-spin text-[#74aaff]" aria-hidden="true" />
          <span className="hud-label text-[9px] text-white/85">
            {isEs ? 'Cargando alta calidad…' : 'Loading HD…'}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function Lightbox({
  photos,
  activeIndex,
  favorites,
  onClose,
  onChangeIndex,
  onToggleFavorite,
  onDownload,
}: LightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerStartX = useRef<number | null>(null);
  const panOrigin = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  const [lang] = useLang();
  const isEs = lang === 'es';
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hdReady, setHdReady] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [swipeTransition, setSwipeTransition] = useState(false);
  const [showSwipeGuide, setShowSwipeGuide] = useState(true);
  const [showHud, setShowHud] = useState(true);
  const swipeTimerRef = useRef<number | null>(null);

  const photo = activeIndex !== null ? photos[activeIndex] ?? null : null;
  const isOpen = photo !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Hide mobile swipe guide automatically after 3.5s when lightbox opens
  useEffect(() => {
    if (!isOpen || photos.length <= 1) return;
    setShowSwipeGuide(true);
    const timer = window.setTimeout(() => setShowSwipeGuide(false), 3500);
    return () => window.clearTimeout(timer);
  }, [isOpen, photos.length]);

  // Preload next 2 photos (and previous 1) in browser cache for instant swipe
  useEffect(() => {
    if (!isOpen || activeIndex === null || photos.length <= 1) return;
    const len = photos.length;
    const indicesToPreload = [
      (activeIndex + 1) % len,
      (activeIndex + 2) % len,
      (activeIndex - 1 + len) % len,
    ];
    const uniqueIndices = Array.from(new Set(indicesToPreload)).filter((i) => i !== activeIndex);
    const preloaded: HTMLImageElement[] = [];

    for (const idx of uniqueIndices) {
      const target = photos[idx];
      if (!target) continue;
      const src = buildThumbFallbackChain(target.thumb_url, target.id, 2000)[0] ?? target.thumb_url;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = src;
      preloaded.push(img);
    }

    return () => {
      preloaded.length = 0;
    };
  }, [isOpen, activeIndex, photos]);

  useEffect(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setHdReady(false);
    setSwipeTransition(false);
    setSwipeX(0);
    return () => {
      if (swipeTimerRef.current !== null) window.clearTimeout(swipeTimerRef.current);
    };
  }, [activeIndex]);

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onChangeIndex((activeIndex + 1) % photos.length);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
      } else if ((event.key === '+' || event.key === '=') && hdReady) {
        event.preventDefault();
        setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))));
      } else if (event.key === '-' && hdReady) {
        event.preventDefault();
        setZoom((z) => {
          const next = Math.max(1, Number((z - 0.5).toFixed(1)));
          if (next === 1) setOffset({ x: 0, y: 0 });
          return next;
        });
      } else if (event.key === '0') {
        event.preventDefault();
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      } else if (event.key.toLowerCase() === 'f' && photo) {
        event.preventDefault();
        onToggleFavorite(photo.id);
      } else if (event.key.toLowerCase() === 'h') {
        setShowHud((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, activeIndex, photos.length, photo, hdReady, onChangeIndex, onToggleFavorite]);

  const handleCloseEvent = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose();
  };

  const triggerSwipeNavigate = (direction: 1 | -1) => {
    if (activeIndex === null || photos.length <= 1) return;
    setShowSwipeGuide(false);
    setSwipeTransition(true);
    setSwipeX(direction === 1 ? -window.innerWidth : window.innerWidth);
    if (swipeTimerRef.current !== null) window.clearTimeout(swipeTimerRef.current);
    swipeTimerRef.current = window.setTimeout(() => {
      const nextIdx = (activeIndex + direction + photos.length) % photos.length;
      setSwipeTransition(false);
      setSwipeX(0);
      onChangeIndex(nextIdx);
    }, 220);
  };

  const handleStagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pinchRef.current) return;
    if (zoom > 1) {
      panOrigin.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
    } else {
      pointerStartX.current = event.clientX;
      setSwipeTransition(false);
    }
  };

  const handleStagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pinchRef.current) return;
    if (panOrigin.current && zoom > 1) {
      setOffset({
        x: panOrigin.current.ox + (event.clientX - panOrigin.current.x),
        y: panOrigin.current.oy + (event.clientY - panOrigin.current.y),
      });
    } else if (pointerStartX.current !== null && zoom === 1 && photos.length > 1) {
      const delta = event.clientX - pointerStartX.current;
      setSwipeX(delta);
    }
  };

  const handleStagePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pinchRef.current) return;
    if (panOrigin.current) {
      panOrigin.current = null;
      return;
    }
    if (pointerStartX.current !== null && activeIndex !== null && photos.length > 1) {
      const delta = event.clientX - pointerStartX.current;
      if (Math.abs(delta) > 50) {
        triggerSwipeNavigate(delta < 0 ? 1 : -1);
      } else {
        setSwipeTransition(true);
        setSwipeX(0);
      }
    } else {
      setSwipeTransition(true);
      setSwipeX(0);
    }
    pointerStartX.current = null;
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2) {
      const t1 = event.touches[0]!;
      const t2 = event.touches[1]!;
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchRef.current = { startDist: dist || 1, startZoom: zoom };
      pointerStartX.current = null;
      panOrigin.current = null;
      setSwipeX(0);
      return;
    }

    if (event.touches.length === 1 && hdReady) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        lastTapRef.current = 0;
        if (zoom > 1) {
          setZoom(1);
          setOffset({ x: 0, y: 0 });
        } else {
          setZoom(2.5);
        }
      } else {
        lastTapRef.current = now;
      }
    }
  };

  const handleTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2 && pinchRef.current && hdReady) {
      const t1 = event.touches[0]!;
      const t2 = event.touches[1]!;
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const next = Math.max(1, Math.min(4, Number((pinchRef.current.startZoom * (dist / pinchRef.current.startDist)).toFixed(2))));
      setZoom(next);
      if (next === 1) setOffset({ x: 0, y: 0 });
    }
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length < 2) {
      pinchRef.current = null;
    }
  };

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!hdReady) return;
    if (event.ctrlKey || zoom > 1) {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.35 : -0.35;
      setZoom((z) => {
        const next = Math.max(1, Math.min(4, Number((z + delta).toFixed(2))));
        if (next === 1) setOffset({ x: 0, y: 0 });
        return next;
      });
    }
  };

  const isFav = photo ? favorites.has(photo.id) : false;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="lightbox-title"
      onClose={handleCloseEvent}
      className="fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none border-0 bg-[#060607] p-0 text-[#f2f1ee]"
    >
      {photo && activeIndex !== null ? (
        <div className="flex h-full w-full flex-col">
          {/* Top HUD bar */}
          <div className="flex h-[56px] shrink-0 items-center justify-between gap-3 border-b border-white/15 bg-[#0a0a0c] px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <h1 id="lightbox-title" className="hud-label truncate text-white">
                {photo.filename}
              </h1>
              <span className="hud-label hidden text-white/50 sm:inline">
                {String(activeIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}
              </span>
              <span className="hud-label hidden border-l border-white/15 pl-3 text-white/40 md:inline">
                {photo.sectionName}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(photo.id)}
                aria-pressed={isFav}
                aria-label={isFav ? (isEs ? 'Quitar de favoritas' : 'Remove from favorites') : isEs ? 'Añadir a favoritas' : 'Add to favorites'}
                className={`hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border px-3 transition-colors ${
                  isFav
                    ? 'border-[#2d81ff] bg-[#2d81ff] text-white'
                    : 'border-white/15 bg-[#1e1f22] text-[#f2f1ee] hover:border-white/40 hover:bg-white/10'
                }`}
              >
                <Heart size={13} strokeWidth={1.75} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
                <span className="hidden sm:inline">{isEs ? 'Favorita' : 'Favorite'}</span>
              </button>

              <button
                type="button"
                onClick={() => onDownload(photo)}
                className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-white bg-white px-3 text-[#0b0b0c] transition-opacity hover:opacity-90"
              >
                <Download size={13} strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Original</span>
              </button>

              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label={isEs ? 'Cerrar visor' : 'Close viewer'}
                autoFocus
                className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[3px] border border-white/15 bg-[#1e1f22] text-[#f2f1ee] hover:border-white/40 hover:bg-white/10"
              >
                <X size={15} strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Interactive viewport */}
          <div
            className={`relative flex flex-1 items-center justify-center overflow-hidden bg-[#060607] select-none ${
              zoom > 1 ? 'touch-none cursor-grab active:cursor-grabbing' : 'touch-pan-y cursor-default'
            }`}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={() => {
              panOrigin.current = null;
              pointerStartX.current = null;
              pinchRef.current = null;
              setSwipeTransition(true);
              setSwipeX(0);
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onWheel={handleWheel}
          >
            {zoom > 1 ? (
              <ProgressiveStageImage
                key={photo.id}
                photo={photo}
                isEs={isEs}
                onHdReady={setHdReady}
                onDoubleClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                style={{
                  transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
                  transition: panOrigin.current || pinchRef.current ? 'none' : 'transform 160ms ease-out',
                }}
                className="max-h-[calc(100dvh-132px)] max-w-[calc(100vw-24px)] object-contain sm:max-w-[calc(100vw-112px)]"
              />
            ) : (
              <div
                className="flex h-full w-full items-center"
                style={{
                  transform: `translate3d(${swipeX}px, 0, 0)`,
                  transition: swipeTransition ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
                }}
              >
                {photos.length > 1 ? (
                  <div className="flex h-full w-full shrink-0 -translate-x-full items-center justify-center">
                    {(() => {
                      const prevPhoto = photos[(activeIndex - 1 + photos.length) % photos.length];
                      return (
                        <DriveImage
                          key={`prev-${prevPhoto.id}`}
                          src={prevPhoto.thumb_url}
                          photoId={prevPhoto.id}
                          alt={prevPhoto.alt ?? prevPhoto.filename}
                          loading="eager"
                          preferredSize={1200}
                          showLoader={false}
                          draggable={false}
                          className="max-h-[calc(100dvh-132px)] max-w-[calc(100vw-24px)] object-contain sm:max-w-[calc(100vw-112px)]"
                        />
                      );
                    })()}
                  </div>
                ) : null}

                <div className="flex h-full w-full shrink-0 items-center justify-center" style={photos.length > 1 ? { marginLeft: '-100%' } : undefined}>
                  <ProgressiveStageImage
                    key={photo.id}
                    photo={photo}
                    isEs={isEs}
                    onHdReady={setHdReady}
                    onDoubleClick={() => {
                      if (hdReady) setZoom(2.5);
                    }}
                    className="max-h-[calc(100dvh-132px)] max-w-[calc(100vw-24px)] object-contain sm:max-w-[calc(100vw-112px)]"
                  />
                </div>

                {photos.length > 1 ? (
                  <div className="flex h-full w-full shrink-0 items-center justify-center">
                    {(() => {
                      const nextPhoto = photos[(activeIndex + 1) % photos.length];
                      return (
                        <DriveImage
                          key={`next-${nextPhoto.id}`}
                          src={nextPhoto.thumb_url}
                          photoId={nextPhoto.id}
                          alt={nextPhoto.alt ?? nextPhoto.filename}
                          loading="eager"
                          preferredSize={2000}
                          showLoader
                          draggable={false}
                          className="max-h-[calc(100dvh-132px)] max-w-[calc(100vw-24px)] object-contain sm:max-w-[calc(100vw-112px)]"
                        />
                      );
                    })()}
                  </div>
                ) : null}
              </div>
            )}

            {/* Mobile animated swipe guide (hidden on desktop/sm+) */}
            {photos.length > 1 && showSwipeGuide ? (
              <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 -translate-x-1/2 sm:hidden">
                <div className="gc-swipe-hint-anim flex items-center gap-2 rounded-full border border-white/20 bg-[#0a0a0c]/85 px-3.5 py-1.5 backdrop-blur-md">
                  <MoveHorizontal size={14} className="text-[#2d81ff]" aria-hidden="true" />
                  <span className="hud-label text-[10px] text-white/90">
                    {isEs ? 'Desliza para navegar' : 'Swipe to navigate'}
                  </span>
                </div>
              </div>
            ) : null}

            {/* Desktop arrows only (hidden on mobile where swipe is used) */}
            {photos.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => onChangeIndex((activeIndex - 1 + photos.length) % photos.length)}
                  aria-label={isEs ? 'Foto anterior' : 'Previous photo'}
                  className="absolute left-3 top-1/2 hidden -translate-y-1/2 cursor-pointer items-center justify-center rounded-[3px] border border-white/15 bg-[#101014]/85 text-[#f2f1ee] backdrop-blur hover:border-white/40 hover:bg-[#1e1f22] sm:flex sm:h-10 sm:w-10"
                >
                  <ChevronLeft size={18} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeIndex((activeIndex + 1) % photos.length)}
                  aria-label={isEs ? 'Siguiente foto' : 'Next photo'}
                  className="absolute right-3 top-1/2 hidden -translate-y-1/2 cursor-pointer items-center justify-center rounded-[3px] border border-white/15 bg-[#101014]/85 text-[#f2f1ee] backdrop-blur hover:border-white/40 hover:bg-[#1e1f22] sm:flex sm:h-10 sm:w-10"
                >
                  <ChevronRight size={18} strokeWidth={1.75} />
                </button>
              </>
            ) : null}
          </div>

          {/* Bottom metadata & zoom HUD */}
          {showHud ? (
            <div className="flex h-[52px] shrink-0 items-center justify-between gap-4 border-t border-white/15 bg-[#0a0a0c] px-4 sm:px-6">
              <div className="flex items-center gap-4 min-w-0">
                <span className="hud-label text-white/50">
                  {photo.width} × {photo.height} PX
                </span>
                <span className="hud-label hidden text-white/35 md:inline">
                  {isEs ? '←/→ NAVEGAR · F FAVORITA · +/- ZOOM · ESC CERRAR' : '←/→ NAVIGATE · F FAVORITE · +/- ZOOM · ESC CLOSE'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => {
                      const next = Math.max(1, Number((z - 0.5).toFixed(1)));
                      if (next === 1) setOffset({ x: 0, y: 0 });
                      return next;
                    })
                  }
                  aria-label={isEs ? 'Alejar zoom' : 'Zoom out'}
                  className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[3px] border border-white/15 bg-[#1e1f22] text-[#f2f1ee] hover:border-white/40"
                >
                  <Minus size={13} />
                </button>
                <span className="hud-label w-12 text-center text-white/70">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  disabled={!hdReady}
                  onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                  aria-label={isEs ? 'Acercar zoom' : 'Zoom in'}
                  className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[3px] border border-white/15 bg-[#1e1f22] text-[#f2f1ee] hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus size={13} />
                </button>
                {zoom > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    }}
                    aria-label={isEs ? 'Restablecer zoom' : 'Reset zoom'}
                    className="ml-1 flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-[3px] border border-white/15 bg-[#1e1f22] text-[#f2f1ee] hover:border-white/40"
                  >
                    <RotateCcw size={12} />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
