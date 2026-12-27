import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { buildThumbFallbackChain } from '../lib/providers';

interface DriveImageProps {
  src: string;
  photoId?: string;
  alt: string;
  width?: number;
  height?: number;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  draggable?: boolean;
  className?: string;
  style?: React.CSSProperties;
  preserveNaturalAspect?: boolean;
  preferredSize?: number;
  showLoader?: boolean;
  onDoubleClick?: () => void;
  onImageLoad?: () => void;
  onImageFail?: () => void;
}

/**
 * Resilient image loader tailored for Google Drive CDN quirks:
 * - Always sends `referrerPolicy="no-referrer"` to prevent lh3 403 blocks.
 * - Retries failed thumbnails with jittered backoff across lh3 / drive.google.com fallback sizes.
 * - Shows a clean ArtCraft skeleton placeholder and manual Retry button if all attempts fail.
 */
export function DriveImage({
  src,
  photoId,
  alt,
  width,
  height,
  loading = 'lazy',
  fetchPriority,
  draggable,
  className,
  style,
  preserveNaturalAspect = false,
  preferredSize = 1200,
  showLoader = false,
  onDoubleClick,
  onImageLoad,
  onImageFail,
}: DriveImageProps) {
  const candidates = useMemo(() => buildThumbFallbackChain(src, photoId, preferredSize), [src, photoId, preferredSize]);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [naturalRatio, setNaturalRatio] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setAttempt(0);
    setLoaded(false);
    setFailed(false);
    setNaturalRatio(null);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [src, photoId]);

  const rawSrc = candidates[Math.min(attempt, candidates.length - 1)] ?? src;
  const isDesktop = typeof window !== 'undefined' && window.location.search.includes('desktop=1');
  const currentSrc =
    isDesktop && rawSrc.startsWith('https://')
      ? `/local/thumb?url=${encodeURIComponent(rawSrc)}`
      : rawSrc;

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [currentSrc]);

  const handleError = () => {
    if (attempt + 1 < candidates.length) {
      // Jittered backoff spreads out concurrent Google Drive CDN retries
      const delayMs = 350 + attempt * 500 + Math.floor(Math.random() * 450);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setAttempt((prev) => prev + 1);
      }, delayMs);
    } else {
      setFailed(true);
      onImageFail?.();
    }
  };

  const handleManualRetry = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setFailed(false);
    setAttempt(0);
  };

  if (failed) {
    return (
      <div
        className="flex h-full min-h-[160px] w-full flex-col items-center justify-center gap-2 bg-[var(--sunken)] p-4 text-center"
        style={style}
      >
        <span className="hud-label text-[10px] text-[var(--muted)]">Error de cuota / red</span>
        <span className="max-w-full truncate font-mono-ui text-[11px] text-[var(--faint)]">{alt}</span>
        <button
          type="button"
          onClick={handleManualRetry}
          className="hud-label mt-1 flex h-[28px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-2.5 text-[10px] text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]"
        >
          <RefreshCw size={11} aria-hidden="true" />
          Reintentar
        </button>
      </div>
    );
  }

  const handleLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    setLoaded(true);
    onImageLoad?.();
    if (!preserveNaturalAspect) return;
    const img = event.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNaturalRatio(`${img.naturalWidth} / ${img.naturalHeight}`);
    }
  };

  const mergedStyle = preserveNaturalAspect && naturalRatio
    ? { ...style, aspectRatio: naturalRatio }
    : style;

  const imgEl = (
    <img
      ref={imgRef}
      src={currentSrc}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      fetchPriority={fetchPriority}
      draggable={draggable}
      onLoad={handleLoad}
      onError={handleError}
      onDoubleClick={onDoubleClick}
      className={
        showLoader
          ? `${className ?? ''} transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`
          : className
      }
      style={mergedStyle}
    />
  );

  if (!showLoader) {
    return imgEl;
  }

  return (
    <div className="relative flex min-h-[220px] min-w-[220px] items-center justify-center">
      {!loaded ? (
        <div
          aria-label="Cargando imagen"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <div className="flex h-11 w-11 shrink-0 aspect-square items-center justify-center rounded-full border border-white/15 bg-[#0a0a0c]/85 backdrop-blur-sm">
            <Loader2 size={20} className="shrink-0 animate-spin text-[#2d81ff]" aria-hidden="true" />
          </div>
        </div>
      ) : null}
      {imgEl}
    </div>
  );
}
