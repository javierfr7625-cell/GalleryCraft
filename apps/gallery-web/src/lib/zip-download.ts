import { zipSync } from 'fflate';
import { extractDriveId } from './providers';
import type { FlattenedPhoto } from './types';

export interface ZipProgress {
  completed: number;
  total: number;
}

export interface ZipResult {
  downloaded: number;
  failed: number;
}

function buildFetchCandidates(photo: FlattenedPhoto): string[] {
  const candidates: string[] = [];
  const rawId =
    extractDriveId(photo.download_url) ??
    extractDriveId(photo.thumb_url) ??
    (/^[a-zA-Z0-9_-]{15,}$/.test(photo.id) ? photo.id : null);

  if (rawId) {
    // `lh3.googleusercontent.com/d/<id>=s0` serves full-resolution image bytes with open CORS.
    candidates.push(`https://lh3.googleusercontent.com/d/${rawId}=s0`);
    candidates.push(`https://lh3.googleusercontent.com/d/${rawId}=w2400`);
    candidates.push(`https://drive.google.com/thumbnail?id=${rawId}&sz=w2400`);
  }

  if (photo.download_url && !photo.download_url.includes('drive.google.com/uc?')) {
    candidates.push(photo.download_url);
  }
  if (photo.thumb_url && !candidates.includes(photo.thumb_url)) {
    candidates.push(photo.thumb_url);
  }

  return candidates;
}

async function fetchPhotoBytes(photo: FlattenedPhoto): Promise<Uint8Array | null> {
  const candidates = buildFetchCandidates(photo);
  for (const url of candidates) {
    try {
      const resp = await fetch(url, {
        mode: 'cors',
        referrerPolicy: 'no-referrer',
      });
      if (!resp.ok) continue;
      const buf = await resp.arrayBuffer();
      if (buf.byteLength > 0) {
        return new Uint8Array(buf);
      }
    } catch {
      // Try next CDN candidate
    }
  }
  return null;
}

function ensureUniqueFilename(name: string, used: Set<string>): string {
  const clean = (name || 'photo.jpg').replace(/[\\/:*?"<>|]/g, '_');
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  const dotIdx = clean.lastIndexOf('.');
  const base = dotIdx > 0 ? clean.slice(0, dotIdx) : clean;
  const ext = dotIdx > 0 ? clean.slice(dotIdx) : '.jpg';
  let n = 2;
  while (used.has(`${base} (${n})${ext}`)) {
    n += 1;
  }
  const unique = `${base} (${n})${ext}`;
  used.add(unique);
  return unique;
}

function sanitizeZipName(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'gallery'}.zip`;
}

/**
 * Fetches all provided gallery photos in bounded parallel batches, packs them
 * into an uncompressed `.zip` archive in-browser via `fflate`, and triggers download.
 */
export async function downloadPhotosAsZip(
  photos: FlattenedPhoto[],
  galleryTitle: string,
  onProgress?: (progress: ZipProgress) => void
): Promise<ZipResult> {
  const total = photos.length;
  if (total === 0) return { downloaded: 0, failed: 0 };

  const entries: Record<string, Uint8Array> = {};
  const usedNames = new Set<string>();
  let completed = 0;
  let downloaded = 0;
  let failed = 0;
  let cursor = 0;
  const concurrency = Math.min(4, total);

  const worker = async () => {
    while (cursor < total) {
      const idx = cursor;
      cursor += 1;
      const photo = photos[idx];
      const bytes = await fetchPhotoBytes(photo);
      if (bytes) {
        const fileName = ensureUniqueFilename(photo.filename, usedNames);
        entries[fileName] = bytes;
        downloaded += 1;
      } else {
        failed += 1;
      }
      completed += 1;
      onProgress?.({ completed, total });
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (downloaded === 0) {
    throw new Error('Could not fetch images from source.');
  }

  const zipped = zipSync(entries, { level: 0 });
  const blob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeZipName(galleryTitle);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return { downloaded, failed };
}
