import React from 'react';
import { Download, Heart } from 'lucide-react';
import { useLang } from '../lib/i18n';
import type { GalleryPhoto } from '../lib/types';
import { DriveImage } from './DriveImage';

interface GalleryTileProps {
  photo: GalleryPhoto;
  isFavorite: boolean;
  variant: 'masonry' | 'square';
  onOpen: () => void;
  onToggleFavorite: () => void;
  onDownload: () => void;
  onImageLoad?: () => void;
  onImageFail?: () => void;
}

/**
 * Pure photo tile aligned with the ArtCraft brutalist aesthetic:
 * - Zero persistent caption/details underneath — only the photograph is visible.
 * - Top-right Heart button (always visible when favorited or on touch; subtle on desktop hover).
 * - Bottom gradient bar revealed on desktop hover / keyboard focus showing filename + Download.
 */
export function GalleryTile({
  photo,
  isFavorite,
  variant,
  onOpen,
  onToggleFavorite,
  onDownload,
  onImageLoad,
  onImageFail,
}: GalleryTileProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';
  const isMasonry = variant === 'masonry';

  return (
    <article
      className={`group relative overflow-hidden bg-[var(--sunken)] ${
        isMasonry ? 'mb-1 break-inside-avoid sm:mb-1.5' : ''
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={isEs ? `Abrir ${photo.filename}` : `Open ${photo.filename}`}
        className={`block w-full cursor-pointer overflow-hidden border-0 bg-[var(--sunken)] p-0 ${
          isMasonry ? '' : 'aspect-square'
        }`}
      >
        <DriveImage
          src={photo.thumb_url}
          photoId={photo.id}
          alt={photo.alt ?? photo.filename}
          loading="lazy"
          width={photo.width}
          height={photo.height}
          preserveNaturalAspect={isMasonry}
          onImageLoad={onImageLoad}
          onImageFail={onImageFail}
          style={isMasonry ? { aspectRatio: `${photo.width} / ${photo.height}` } : undefined}
          className={`block w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
            isMasonry ? 'h-auto' : 'h-full'
          }`}
        />
      </button>

      {/* Top-right Favorite Heart (compact on mobile so it never dominates thumbnails) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        aria-pressed={isFavorite}
        aria-label={
          isFavorite
            ? isEs
              ? `Quitar ${photo.filename} de favoritas`
              : `Remove ${photo.filename} from favorites`
            : isEs
              ? `Marcar ${photo.filename} como favorita`
              : `Mark ${photo.filename} as favorite`
        }
        className={`absolute right-1.5 top-1.5 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border backdrop-blur-sm transition-opacity sm:right-2 sm:top-2 sm:h-8 sm:w-8 ${
          isFavorite
            ? 'border-[var(--accent)] bg-[var(--accent)] text-white opacity-100'
            : 'border-white/25 bg-[#0a0a0c]/55 text-white opacity-90 hover:border-white/60 hover:bg-[#0a0a0c]/85 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100'
        }`}
      >
        <Heart className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={1.9} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>

      {/* Desktop Hover Bottom Overlay (filename + Download only) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden items-center justify-between gap-2 bg-gradient-to-t from-[#060607]/90 via-[#060607]/55 to-transparent px-3 pb-2.5 pt-8 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100 md:flex">
        <span className="hud-label truncate text-[10px] text-white/95">{photo.filename}</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDownload();
          }}
          aria-label={isEs ? `Descargar original ${photo.filename}` : `Download original ${photo.filename}`}
          title={isEs ? 'Descargar original' : 'Download original'}
          className="pointer-events-auto flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[3px] border border-white/25 bg-[#0a0a0c]/75 text-white hover:border-white hover:bg-white hover:text-[#0b0b0c]"
        >
          <Download size={13} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
