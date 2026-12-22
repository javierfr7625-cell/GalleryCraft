import { encodeShortLink } from './shortlink';
import type { FlattenedPhoto, GalleryManifest } from './types';

/**
 * Builds a shareable gallery link.
 * Uses compact, obfuscated `?g=<token>` by default when the input is a valid
 * Drive ID/URL or http(s) URL; falls back to `?id=` for local relative paths.
 */
export function buildGalleryShareUrl(baseUrl: string, sourceId: string, useCompactToken = true): string {
  const url = new URL(baseUrl);
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  const trimmed = sourceId.trim();
  if (trimmed.length > 0) {
    if (useCompactToken) {
      try {
        const token = encodeShortLink(trimmed);
        url.searchParams.set('g', token);
        return url.toString();
      } catch {
        // Relative paths (e.g. /sample-gallery.json) stay readable via ?id=
      }
    }
    url.searchParams.set('id', trimmed);
  }
  return url.toString();
}

export function buildWhatsAppGalleryMessage(manifest: GalleryManifest, shareUrl: string): string {
  const lines = [
    `*${manifest.title}*`,
    `Fecha: ${manifest.date}`,
    '',
    'Aquí tienes tu galería lista para ver, elegir favoritas y descargar en calidad original:',
    shareUrl,
  ];
  return lines.join('\n');
}

export function buildWhatsAppFavoritesMessage(manifest: GalleryManifest, selected: FlattenedPhoto[]): string {
  const filenames = selected.map((photo, index) => `${index + 1}. ${photo.filename} (${photo.sectionName})`);
  const lines = [
    `*Selección de favoritas — ${manifest.title}*`,
    `Fecha: ${manifest.date} · Total: ${selected.length} ${selected.length === 1 ? 'foto' : 'fotos'}`,
    '',
    ...filenames,
  ];
  return lines.join('\n');
}

export function buildWhatsAppLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildMailtoFavoritesLink(manifest: GalleryManifest, selected: FlattenedPhoto[]): string {
  const subject = `Selección de favoritas — ${manifest.title} (${selected.length})`;
  const body = buildWhatsAppFavoritesMessage(manifest, selected).replaceAll('*', '');
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
