import React from 'react';
import { HERO_LAYOUT_OPTIONS } from '../lib/hero';
import { useLang } from '../lib/i18n';
import type { HeroLayout } from '../lib/types';
import { DriveImage } from './DriveImage';

interface HeroLayoutPickerProps {
  value: HeroLayout;
  coverUrl?: string;
  coverId?: string;
  onChange: (next: HeroLayout) => void;
}

function PreviewThumb({
  layout,
  coverUrl,
  coverId,
}: {
  layout: HeroLayout;
  coverUrl?: string;
  coverId?: string;
}) {
  const bg = coverUrl ? (
    <DriveImage
      src={coverUrl}
      photoId={coverId}
      alt=""
      loading="lazy"
      preferredSize={640}
      className="h-full w-full object-cover"
    />
  ) : (
    <div className="h-full w-full bg-gradient-to-br from-[#27313d] via-[#171b22] to-[#0a0c10]" />
  );

  if (layout === 'split') {
    return (
      <div className="grid h-full w-full grid-cols-2 bg-[var(--panel)]">
        <div className="flex flex-col items-start justify-center gap-1 px-2.5">
          <span className="hud-label text-[8px] font-semibold tracking-[0.12em] text-[var(--ink-strong)]">
            TÍTULO
          </span>
          <span className="h-[1px] w-6 bg-[var(--line-strong)]" />
        </div>
        <div className="overflow-hidden">{bg}</div>
      </div>
    );
  }

  if (layout === 'classic') {
    return (
      <div className="flex h-full w-full flex-col bg-[var(--panel)] p-1.5">
        <div className="min-h-0 flex-1 overflow-hidden">{bg}</div>
        <div className="flex flex-col items-center justify-center py-1.5">
          <span className="hud-label text-[8px] font-semibold tracking-[0.12em] text-[var(--ink-strong)]">
            TÍTULO
          </span>
        </div>
      </div>
    );
  }

  if (layout === 'left') {
    return (
      <div className="relative h-full w-full overflow-hidden">
        {bg}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <div className="absolute bottom-2 left-2.5 flex flex-col items-start gap-0.5">
          <span className="hud-label text-[8px] font-semibold tracking-[0.12em] text-white">TÍTULO</span>
          <span className="h-[1px] w-7 bg-white/75" />
        </div>
      </div>
    );
  }

  if (layout === 'frame') {
    return (
      <div className="relative h-full w-full overflow-hidden">
        {bg}
        <div className="absolute inset-0 bg-black/40" />
        <div className="absolute inset-1.5 flex items-center justify-center border border-white/80">
          <span className="hud-label text-[8px] font-semibold tracking-[0.12em] text-white">TÍTULO</span>
        </div>
      </div>
    );
  }

  if (layout === 'editorial') {
    return (
      <div className="relative h-full w-full overflow-hidden">
        {bg}
        <div className="absolute inset-0 bg-black/45" />
        <div className="absolute inset-x-2.5 top-2 border-t border-white/80" />
        <div className="absolute inset-y-0 left-2.5 flex items-center">
          <span className="hud-label text-[8px] font-semibold tracking-[0.12em] text-white">TÍTULO</span>
        </div>
        <div className="absolute inset-x-2.5 bottom-2 border-b border-white/80" />
      </div>
    );
  }

  // center (default)
  return (
    <div className="relative h-full w-full overflow-hidden">
      {bg}
      <div className="absolute inset-0 bg-black/45" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
        <span className="hud-label text-[8px] font-semibold tracking-[0.14em] text-white">TITLE</span>
        <span className="rounded-[1px] border border-white/75 px-1.5 py-[1px] font-mono-ui text-[5px] uppercase tracking-[0.14em] text-white">
          Gallery
        </span>
      </div>
    </div>
  );
}

export function HeroLayoutPicker({ value, coverUrl, coverId, onChange }: HeroLayoutPickerProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';
  return (
    <div role="radiogroup" aria-label={isEs ? 'Diseño de portada' : 'Cover layout'} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {HERO_LAYOUT_OPTIONS.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.id)}
            title={isEs ? option.descriptionEs : option.description}
            className={`group flex cursor-pointer flex-col items-center gap-2 rounded-[3px] border p-1.5 text-center transition-colors ${
              selected
                ? 'border-[var(--accent)] bg-[var(--wash-selected)]'
                : 'border-[var(--line)] bg-[var(--sunken)]/50 hover:border-[var(--line-strong)]'
            }`}
          >
            <div className="aspect-[16/10] w-full overflow-hidden border border-[var(--line)] bg-[var(--sunken)]">
              <PreviewThumb layout={option.id} coverUrl={coverUrl} coverId={coverId} />
            </div>
            <span
              className={`hud-label pb-0.5 text-[10px] ${
                selected ? 'text-[var(--accent-ink)]' : 'text-[var(--muted)] group-hover:text-[var(--ink-strong)]'
              }`}
            >
              {isEs ? option.labelEs : option.label}
              {option.id === 'center' ? (isEs ? ' · Por defecto' : ' · Default') : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}
