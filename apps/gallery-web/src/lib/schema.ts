import { ALLOWED_HERO_LAYOUTS } from './hero';
import type { FlattenedPhoto, GalleryManifest, GalleryPhoto, GallerySection, HeroLayout, StorageProvider } from './types';

const ALLOWED_PROVIDERS: ReadonlySet<StorageProvider> = new Set([
  'gdrive',
  'r2',
  's3',
  'onedrive',
  'dropbox',
  'pcloud',
  'webdav',
  'static',
  'demo',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isSafeUrl(value: string): boolean {
  if (value.startsWith('/') || value.startsWith('./') || value.startsWith('../')) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'data:';
  } catch {
    return false;
  }
}

export type ManifestValidation =
  | { ok: true; data: GalleryManifest }
  | { ok: false; errors: string[] };

export function validateManifest(input: unknown): ManifestValidation {
  const errors: string[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['Manifest must be a JSON object.'] };
  }

  const raw = input as Record<string, unknown>;

  if (raw.version !== '1.0') {
    errors.push('Field "version" must be "1.0".');
  }
  if (!isNonEmptyString(raw.title)) {
    errors.push('Field "title" must be a non-empty string.');
  }
  if (!isNonEmptyString(raw.date) || !ISO_DATE_RE.test(raw.date)) {
    errors.push('Field "date" must match YYYY-MM-DD.');
  }
  if (!isNonEmptyString(raw.provider) || !ALLOWED_PROVIDERS.has(raw.provider as StorageProvider)) {
    errors.push('Field "provider" must be one of: gdrive, r2, s3, onedrive, dropbox, pcloud, webdav, static, demo.');
  }
  if (!isNonEmptyString(raw.cover_id)) {
    errors.push('Field "cover_id" must be a non-empty string.');
  }
  let heroLayout: HeroLayout | undefined;
  if (raw.hero_layout !== undefined && raw.hero_layout !== null) {
    if (typeof raw.hero_layout === 'string' && ALLOWED_HERO_LAYOUTS.has(raw.hero_layout as HeroLayout)) {
      heroLayout = raw.hero_layout as HeroLayout;
    } else {
      errors.push('Field "hero_layout" must be one of: center, left, split, frame, editorial, classic.');
    }
  }

  const sections: GallerySection[] = [];
  if (!Array.isArray(raw.sections) || raw.sections.length === 0) {
    errors.push('Field "sections" must be a non-empty array.');
  } else {
    raw.sections.forEach((sec, sIdx) => {
      if (!sec || typeof sec !== 'object' || Array.isArray(sec)) {
        errors.push(`sections[${sIdx}] must be an object.`);
        return;
      }
      const secObj = sec as Record<string, unknown>;
      if (!isNonEmptyString(secObj.name)) {
        errors.push(`sections[${sIdx}].name must be a non-empty string.`);
      }
      if (!Array.isArray(secObj.photos)) {
        errors.push(`sections[${sIdx}].photos must be an array.`);
        return;
      }

      const photos: GalleryPhoto[] = [];
      secObj.photos.forEach((photo, pIdx) => {
        if (!photo || typeof photo !== 'object' || Array.isArray(photo)) {
          errors.push(`sections[${sIdx}].photos[${pIdx}] must be an object.`);
          return;
        }
        const pObj = photo as Record<string, unknown>;
        const prefix = `sections[${sIdx}].photos[${pIdx}]`;

        if (!isNonEmptyString(pObj.id)) errors.push(`${prefix}.id must be a non-empty string.`);
        if (!isNonEmptyString(pObj.filename)) errors.push(`${prefix}.filename must be a non-empty string.`);
        if (!isNonEmptyString(pObj.thumb_url) || !isSafeUrl(pObj.thumb_url)) {
          errors.push(`${prefix}.thumb_url must be a valid http(s), relative, or data URL.`);
        }
        if (!isNonEmptyString(pObj.download_url) || !isSafeUrl(pObj.download_url)) {
          errors.push(`${prefix}.download_url must be a valid http(s), relative, or data URL.`);
        }
        if (!isPositiveInteger(pObj.width)) errors.push(`${prefix}.width must be a positive integer.`);
        if (!isPositiveInteger(pObj.height)) errors.push(`${prefix}.height must be a positive integer.`);

        if (
          isNonEmptyString(pObj.id) &&
          isNonEmptyString(pObj.filename) &&
          isNonEmptyString(pObj.thumb_url) &&
          isNonEmptyString(pObj.download_url) &&
          isPositiveInteger(pObj.width) &&
          isPositiveInteger(pObj.height)
        ) {
          photos.push({
            id: pObj.id.trim(),
            filename: pObj.filename.trim(),
            thumb_url: pObj.thumb_url.trim(),
            download_url: pObj.download_url.trim(),
            width: pObj.width,
            height: pObj.height,
            alt: isNonEmptyString(pObj.alt) ? pObj.alt.trim() : undefined,
          });
        }
      });

      if (isNonEmptyString(secObj.name)) {
        sections.push({
          name: secObj.name.trim(),
          photos,
        });
      }
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      version: '1.0',
      title: (raw.title as string).trim(),
      date: (raw.date as string).trim(),
      provider: raw.provider as StorageProvider,
      cover_id: (raw.cover_id as string).trim(),
      hero_layout: heroLayout,
      photographer: isNonEmptyString(raw.photographer) ? raw.photographer.trim() : undefined,
      description: isNonEmptyString(raw.description) ? raw.description.trim() : undefined,
      sections,
    },
  };
}

export function flattenPhotos(manifest: GalleryManifest): FlattenedPhoto[] {
  const result: FlattenedPhoto[] = [];
  let globalIndex = 0;
  manifest.sections.forEach((section, sectionIndex) => {
    section.photos.forEach((photo) => {
      result.push({
        ...photo,
        sectionName: section.name,
        sectionIndex,
        globalIndex,
      });
      globalIndex += 1;
    });
  });
  return result;
}

export function findCoverPhoto(manifest: GalleryManifest): GalleryPhoto | null {
  const all = flattenPhotos(manifest);
  return all.find((photo) => photo.id === manifest.cover_id) ?? all[0] ?? null;
}

export function galleryKey(manifest: GalleryManifest, sourceId?: string | null): string {
  const base = sourceId && sourceId.trim().length > 0 ? sourceId.trim() : `${manifest.provider}:${manifest.title}:${manifest.date}`;
  return `gallerycraft:favs:${base}`;
}
