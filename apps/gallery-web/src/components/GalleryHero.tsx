import React from 'react';
import { formatGalleryDate, resolveHeroLayout } from '../lib/hero';
import { useLang } from '../lib/i18n';
import type { GalleryManifest, GalleryPhoto } from '../lib/types';
import { DriveImage } from './DriveImage';

interface GalleryHeroProps {
  manifest: GalleryManifest;
  coverPhoto: GalleryPhoto | null;
  photoCount: number;
  onViewGallery: () => void;
  onOpenCover?: () => void;
}

/**
 * Renders the gallery cover/hero according to `manifest.hero_layout`.
 * Defaults to `center`: full-bleed photograph, centered uppercase title,
 * date, outlined "VIEW GALLERY" CTA, and photographer credit near the bottom.
 */
export function GalleryHero({
  manifest,
  coverPhoto,
  photoCount,
  onViewGallery,
  onOpenCover,
}: GalleryHeroProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';
  const layout = resolveHeroLayout(manifest.hero_layout);
  const formattedDate = formatGalleryDate(manifest.date, lang).toUpperCase();
  const studioLabel = (manifest.photographer ?? '').trim();
  const viewGalleryLabel = isEs ? 'Ver galería' : 'View Gallery';

  if (layout === 'split') {
    return (
      <section className="border-b border-[var(--line)] bg-[var(--panel)]">
        <div className="grid min-h-[calc(100dvh-var(--topbar-h))] w-full grid-cols-1 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-6 border-b border-[var(--line)] p-6 sm:p-10 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hud-label rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2 py-1 text-[var(--accent-ink)]">
                  {formattedDate}
                </span>
                <span className="hud-label text-[var(--faint)]">
                  {photoCount} {isEs ? 'FOTOS' : 'PHOTOS'}
                </span>
              </div>
              <h1 className="font-display text-3xl leading-[1.06] text-[var(--ink-strong)] sm:text-4xl lg:text-[46px]">
                {manifest.title}
              </h1>
              {manifest.description ? (
                <p className="max-w-prose text-sm leading-relaxed text-[var(--muted)]">{manifest.description}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-5">
              {studioLabel ? (
                <div>
                  <p className="hud-label text-[var(--faint)]">{isEs ? 'Fotografía / Estudio' : 'Photography / Studio'}</p>
                  <p className="mt-1 text-sm font-medium text-[var(--ink-strong)]">{studioLabel}</p>
                </div>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={onViewGallery}
                className="hud-label h-[38px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] transition-opacity hover:opacity-90"
              >
                {viewGalleryLabel}
              </button>
            </div>
          </div>

          <div className="relative bg-[var(--sunken)] lg:col-span-7">
            {coverPhoto ? (
              <button
                type="button"
                onClick={onOpenCover ?? onViewGallery}
                aria-label={`${isEs ? 'Abrir portada' : 'Open cover'} ${coverPhoto.filename}`}
                className="group relative block h-[52svh] w-full cursor-pointer overflow-hidden border-0 bg-[var(--sunken)] p-0 lg:h-full"
              >
                <DriveImage
                  src={coverPhoto.thumb_url}
                  photoId={coverPhoto.id}
                  alt={coverPhoto.alt ?? manifest.title}
                  loading="eager"
                  fetchPriority="high"
                  preferredSize={1800}
                  width={coverPhoto.width}
                  height={coverPhoto.height}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
                />
              </button>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  if (layout === 'classic') {
    return (
      <section className="flex min-h-[calc(100dvh-var(--topbar-h))] flex-col border-b border-[var(--line)] bg-[var(--panel)]">
        <div className="w-full flex-1 px-0 pt-0">
          <div className="relative h-full min-h-[42svh] w-full overflow-hidden bg-[var(--sunken)]">
            {coverPhoto ? (
              <DriveImage
                src={coverPhoto.thumb_url}
                photoId={coverPhoto.id}
                alt={coverPhoto.alt ?? manifest.title}
                loading="eager"
                fetchPriority="high"
                preferredSize={1800}
                width={coverPhoto.width}
                height={coverPhoto.height}
                className="h-full w-full object-cover"
              />
            ) : null}
          </div>
        </div>

        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 py-8 text-center sm:py-10">
          <h1 className="font-display text-3xl uppercase tracking-[0.06em] text-[var(--ink-strong)] sm:text-5xl">
            {manifest.title}
          </h1>
          <p className="hud-label mt-2.5 text-[var(--muted)]">{formattedDate}</p>
          <button
            type="button"
            onClick={onViewGallery}
            className="hud-label mt-5 h-[40px] cursor-pointer rounded-[2px] border border-[var(--line-strong)] bg-transparent px-6 text-[var(--ink-strong)] transition-colors hover:bg-[var(--invert-bg)] hover:text-[var(--invert-fg)]"
          >
            {viewGalleryLabel}
          </button>
          {studioLabel ? (
            <p className="hud-label mt-5 text-[10px] text-[var(--faint)]">{studioLabel}</p>
          ) : null}
        </div>
      </section>
    );
  }

  const coverImage = coverPhoto ? (
    <DriveImage
      src={coverPhoto.thumb_url}
      photoId={coverPhoto.id}
      alt={coverPhoto.alt ?? manifest.title}
      loading="eager"
      fetchPriority="high"
      preferredSize={1800}
      width={coverPhoto.width}
      height={coverPhoto.height}
      className="absolute inset-0 h-full w-full object-cover"
    />
  ) : null;

  const ctaButton = (
    <button
      type="button"
      onClick={onViewGallery}
      className="hud-label mt-5 h-[40px] cursor-pointer rounded-[2px] border border-white/80 bg-[#0a0a0c]/30 px-6 text-[11px] text-white backdrop-blur-[2px] transition-colors hover:bg-white hover:text-[#0b0b0c]"
    >
      {viewGalleryLabel}
    </button>
  );

  if (layout === 'left') {
    return (
      <section className="relative flex h-[calc(100dvh-var(--topbar-h))] min-h-[500px] w-full items-end overflow-hidden bg-[#060607]">
        {coverImage}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060607]/85 via-[#060607]/30 to-[#060607]/15"
          aria-hidden="true"
        />
        <div className="relative z-10 flex w-full flex-col items-start px-6 pb-10 sm:px-12 sm:pb-14">
          <h1 className="font-display max-w-3xl text-3xl uppercase leading-[1.04] tracking-[0.04em] text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.55)] sm:text-5xl lg:text-6xl">
            {manifest.title}
          </h1>
          <p className="hud-label mt-3 text-[11px] text-white/85">{formattedDate}</p>
          {ctaButton}
          {studioLabel ? (
            <p className="hud-label mt-6 text-[10px] tracking-[0.2em] text-white/70">{studioLabel}</p>
          ) : null}
        </div>
      </section>
    );
  }

  if (layout === 'frame') {
    return (
      <section className="relative flex h-[calc(100dvh-var(--topbar-h))] min-h-[500px] w-full items-center justify-center overflow-hidden bg-[#060607] p-4 sm:p-7">
        {coverImage}
        <div className="pointer-events-none absolute inset-0 bg-[#060607]/40" aria-hidden="true" />
        <div className="relative z-10 flex h-full w-full flex-col items-center justify-center border border-white/75 px-6 text-center">
          <h1 className="font-display max-w-3xl text-3xl uppercase leading-[1.05] tracking-[0.06em] text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.55)] sm:text-5xl lg:text-6xl">
            {manifest.title}
          </h1>
          <p className="hud-label mt-3 text-[11px] text-white/90">{formattedDate}</p>
          {ctaButton}
          {studioLabel ? (
            <p className="hud-label absolute bottom-5 text-[10px] tracking-[0.2em] text-white/80">
              {studioLabel}
            </p>
          ) : null}
        </div>
      </section>
    );
  }

  if (layout === 'editorial') {
    return (
      <section className="relative flex h-[calc(100dvh-var(--topbar-h))] min-h-[500px] w-full flex-col justify-between overflow-hidden bg-[#060607] px-6 py-8 sm:px-12 sm:py-12">
        {coverImage}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060607]/75 via-[#060607]/45 to-[#060607]/25"
          aria-hidden="true"
        />
        <div className="relative z-10 border-t border-white/75 pt-4">
          {studioLabel ? (
            <p className="hud-label text-[10px] tracking-[0.22em] text-white/80">{studioLabel}</p>
          ) : null}
        </div>

        <div className="relative z-10 w-full">
          <h1 className="font-display max-w-3xl text-3xl uppercase leading-[1.05] tracking-[0.06em] text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.55)] sm:text-5xl lg:text-6xl">
            {manifest.title}
          </h1>
          <p className="hud-label mt-3 text-[11px] text-white/90">{formattedDate}</p>
          {ctaButton}
        </div>

        <div className="relative z-10 border-b border-white/75 pb-3" />
      </section>
    );
  }

  // DEFAULT: 'center'
  return (
    <section className="relative flex h-[calc(100dvh-var(--topbar-h))] min-h-[500px] w-full flex-col items-center justify-center overflow-hidden bg-[#060607] px-6 text-center">
      {coverImage}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(6,6,7,0.34)_0%,rgba(6,6,7,0.52)_65%,rgba(6,6,7,0.72)_100%)]"
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-w-4xl flex-col items-center">
        <h1 className="font-display text-3xl uppercase leading-[1.04] tracking-[0.06em] text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)] sm:text-5xl lg:text-6xl">
          {manifest.title}
        </h1>
        <p className="hud-label mt-3 text-[11px] tracking-[0.18em] text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]">
          {formattedDate}
        </p>
        {ctaButton}
      </div>

      {studioLabel ? (
        <p className="hud-label absolute bottom-5 z-10 text-[10px] tracking-[0.22em] text-white/85 drop-shadow-[0_1px_8px_rgba(0,0,0,0.7)] sm:bottom-6">
          {studioLabel}
        </p>
      ) : null}
    </section>
  );
}
