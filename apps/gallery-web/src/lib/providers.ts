import { validateManifest } from './schema';
import { decodeShortLink } from './shortlink';
import type { GalleryManifest, GalleryPhoto } from './types';

const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{16,80}$/;

export const GDRIVE_API_KEY_STORAGE = 'gallerycraft:gdrive-api-key';

export function getSavedDriveApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(GDRIVE_API_KEY_STORAGE)?.trim() ?? '';
  } catch {
    return '';
  }
}

export interface PublishGalleryResponse {
  slug: string;
  url: string;
}

export interface UnlockGalleryResponse {
  slug: string;
  url: string;
  manifest: GalleryManifest;
}

const SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{2,48}$/;

/**
 * Extracts a GalleryCraft short slug from a full `/g/<slug>` URL, `/?s=<slug>` URL,
 * `/g/<slug>` path, or raw slug string.
 */
export function extractGallerySlug(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (SLUG_RE.test(trimmed)) return trimmed;

  const pathMatch = trimmed.match(/\/g\/([a-zA-Z0-9][a-zA-Z0-9_-]{2,48})(?:[/?#]|$)/);
  if (pathMatch?.[1]) return pathMatch[1];

  try {
    const url = new URL(trimmed);
    const sParam = url.searchParams.get('s')?.trim();
    if (sParam && SLUG_RE.test(sParam)) return sParam;
  } catch {
    return null;
  }
  return null;
}

export interface FolderLookupResponse {
  exists: boolean;
  slug?: string;
  title?: string;
  hasPassword?: boolean;
}

/**
 * Checks whether a Google Drive folder already has a published gallery in Cloudflare D1.
 */
export async function findGalleryByDriveFolder(folderId: string): Promise<FolderLookupResponse> {
  try {
    const response = await fetch(`/api/galleries/by-folder?id=${encodeURIComponent(folderId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return { exists: false };
    return (await response.json()) as FolderLookupResponse;
  } catch {
    return { exists: false };
  }
}

/**
 * Publishes a validated gallery manifest to Cloudflare D1 (SQLite) protected by an edit password.
 */
export async function publishGallery(
  manifest: GalleryManifest,
  editPassword: string,
  customSlug?: string,
  driveFolderId?: string | null
): Promise<PublishGalleryResponse> {
  const response = await fetch('/api/galleries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      manifest,
      editPassword,
      slug: customSlug?.trim() || undefined,
      driveFolderId: driveFolderId || undefined,
    }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    if (response.status === 404) {
      throw new Error(
        'La API de Cloudflare D1 (/api/galleries) no está activa en este preview estático. Usa "wrangler pages dev ./dist" en local o despliega en Cloudflare Pages + D1.'
      );
    }
    throw new Error(body?.error || `Error ${response.status} al publicar la galería.`);
  }

  return (await response.json()) as PublishGalleryResponse;
}

/**
 * Unlocks an existing gallery for editing using the photographer's edit password.
 */
export async function unlockGallery(slug: string, editPassword: string): Promise<UnlockGalleryResponse> {
  const response = await fetch(`/api/galleries/${encodeURIComponent(slug)}/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ editPassword }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Error ${response.status} al desbloquear la galería.`);
  }

  const data = (await response.json()) as { slug: string; url: string; manifest: unknown };
  const validated = validateManifest(data.manifest);
  if (!validated.ok) {
    throw new Error(`El manifiesto guardado es inválido: ${validated.errors.join(' ')}`);
  }
  return {
    slug: data.slug,
    url: data.url,
    manifest: validated.data,
  };
}

/**
 * Saves changes to an existing gallery in Cloudflare D1 using its edit password.
 */
export async function updateGallery(
  slug: string,
  manifest: GalleryManifest,
  editPassword: string
): Promise<PublishGalleryResponse> {
  const response = await fetch(`/api/galleries/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ manifest, editPassword }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Error ${response.status} al guardar los cambios.`);
  }

  return (await response.json()) as PublishGalleryResponse;
}

/**
 * Deletes an existing gallery from Cloudflare D1 using its edit password.
 */
export async function deleteGallery(slug: string, editPassword: string): Promise<void> {
  const response = await fetch(`/api/galleries/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ editPassword }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Error ${response.status} al eliminar la galería.`);
  }
}

/**
 * Loads a published gallery manifest from Cloudflare D1 (SQLite) by short slug.
 * Clients opening a shared `/g/<slug>` or `/?s=<slug>` link need ZERO API Key.
 */
export async function fetchGalleryBySlug(slug: string, signal?: AbortSignal): Promise<LoadManifestResult> {
  const cleanSlug = slug.trim();
  const sourceUrl = `/api/galleries/${encodeURIComponent(cleanSlug)}`;
  const response = await fetch(sourceUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? `No se encontró ninguna galería con el enlace "/g/${cleanSlug}".`
        : `Error ${response.status} al cargar la galería.`
    );
  }

  const data: unknown = await response.json();
  const validated = validateManifest(data);
  if (!validated.ok) {
    throw new Error(`El manifiesto guardado es inválido: ${validated.errors.join(' ')}`);
  }

  return {
    manifest: validated.data,
    sourceUrl,
    kind: validated.data.provider === 'gdrive' ? 'gdrive' : 'url',
    compactToken: cleanSlug,
  };
}

/**
 * Returns true when the pasted text is a Google Drive folder URL (not a single file URL).
 */
export function isDriveFolderUrl(input: string): boolean {
  return /drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?)?folders\//i.test(input.trim());
}

interface DriveApiFile {
  id?: string;
  name?: string;
  mimeType?: string;
  thumbnailLink?: string;
  imageMediaMetadata?: {
    width?: number;
    height?: number;
    rotation?: number;
  };
}

/**
 * Parses a Google Drive API v3 files response into GalleryPhoto entries.
 * Respects EXIF rotation (90/270 swaps width & height) so vertical photos render vertically.
 * Always keeps grid thumbnails (`thumb_url`) separate from full-res downloads (`download_url`).
 */
export function parseDriveFolderFiles(payload: unknown): GalleryPhoto[] {
  if (!payload || typeof payload !== 'object') return [];
  const files = (payload as { files?: unknown }).files;
  if (!Array.isArray(files)) return [];

  const photos: GalleryPhoto[] = [];
  for (const item of files) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as DriveApiFile;
    if (!raw.id || !raw.name) continue;
    if (raw.mimeType && !raw.mimeType.startsWith('image/')) continue;

    const rawW = raw.imageMediaMetadata?.width && raw.imageMediaMetadata.width > 0 ? raw.imageMediaMetadata.width : 1600;
    const rawH = raw.imageMediaMetadata?.height && raw.imageMediaMetadata.height > 0 ? raw.imageMediaMetadata.height : 1067;
    const rotation = raw.imageMediaMetadata?.rotation ?? 0;
    // Drive reports raw sensor dimensions; swap when EXIF rotation is 90°/270° (or 1/3 enum values)
    const isRotated = rotation === 90 || rotation === 270 || rotation === 1 || rotation === 3;
    const width = isRotated ? rawH : rawW;
    const height = isRotated ? rawW : rawH;

    photos.push({
      id: raw.id,
      filename: raw.name,
      thumb_url: buildDriveThumbUrl(raw.id, 1000),
      download_url: buildDriveDownloadUrl(raw.id),
      width,
      height,
      alt: raw.name,
    });
  }
  return photos;
}

/**
 * Fetches all image files inside a public Google Drive folder using a user-supplied
 * Google Cloud API Key (never hardcoded in source).
 */
export async function fetchPublicDriveFolderPhotos(folderId: string, apiKey: string, signal?: AbortSignal): Promise<GalleryPhoto[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Necesitas una API Key de Google Drive para leer carpetas automáticamente desde el navegador.');
  }
  const query = `'${folderId}' in parents and trashed=false and mimeType contains 'image/'`;
  const fields = 'files(id,name,mimeType,thumbnailLink,imageMediaMetadata(width,height,rotation))';
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=${encodeURIComponent(fields)}&orderBy=name&pageSize=200&key=${encodeURIComponent(cleanKey)}`;

  const response = await fetch(url, { signal });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      response.status === 403 || response.status === 400
        ? 'Google Drive rechazó la petición. Comprueba que la API Key tenga habilitada "Google Drive API" y que la carpeta sea pública ("Cualquier persona con el enlace").'
        : `Error ${response.status} leyendo la carpeta de Drive${body ? `: ${body.slice(0, 140)}` : ''}`
    );
  }
  const data: unknown = await response.json();
  return parseDriveFolderFiles(data);
}

/**
 * Extracts a Google Drive file or folder ID from a pasted share URL or raw ID.
 */
export function extractDriveId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (DRIVE_FILE_ID_RE.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const idParam = url.searchParams.get('id');
    if (idParam && DRIVE_FILE_ID_RE.test(idParam)) {
      return idParam;
    }
    const fileMatch = url.pathname.match(/\/d\/([a-zA-Z0-9_-]{16,80})/);
    if (fileMatch?.[1]) {
      return fileMatch[1];
    }
    const folderMatch = url.pathname.match(/\/folders\/([a-zA-Z0-9_-]{16,80})/);
    if (folderMatch?.[1]) {
      return folderMatch[1];
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Builds the Google Drive thumbnail URL (rate-limit friendly direct CDN endpoint).
 */
export function buildDriveThumbUrl(fileId: string, sizePx = 1200): string {
  const clamped = Math.max(200, Math.min(2400, sizePx));
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w${clamped}`;
}

/**
 * Returns an ordered fallback list of crisp thumbnail URLs for Google Drive photos.
 * Automatically upgrades tiny Drive API `=s220` URLs to `preferredSize` so covers,
 * grids, and lightbox views always stay sharp while preserving fallback sizes if throttled.
 */
export function buildThumbFallbackChain(primaryUrl: string, photoId?: string, preferredSize = 1200): string[] {
  const driveId = photoId && DRIVE_FILE_ID_RE.test(photoId) ? photoId : extractDriveId(primaryUrl);
  const candidates: string[] = [];

  if (driveId) {
    const encoded = encodeURIComponent(driveId);
    const size = Math.max(640, Math.min(2400, preferredSize));
    candidates.push(
      `https://lh3.googleusercontent.com/d/${encoded}=w${size}`,
      `https://drive.google.com/thumbnail?id=${encoded}&sz=w${size}`,
      `https://lh3.googleusercontent.com/d/${encoded}=w1000`,
      `https://drive.google.com/thumbnail?id=${encoded}&sz=w1000`,
      `https://drive.google.com/thumbnail?id=${encoded}&sz=w640`
    );
  } else {
    candidates.push(primaryUrl);
  }

  return [...new Set(candidates)];
}

/**
 * Builds the Google Drive direct download URL (used only on explicit download).
 */
export function buildDriveDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

/**
 * Resolves a `?g=` compact token or legacy `?id=` query parameter into a fetchable manifest URL.
 */
export function resolveManifestUrl(sourceId: string): { url: string; kind: 'url' | 'gdrive' | 'gdrive_folder'; compactToken?: string } {
  const trimmed = sourceId.trim();
  const decoded = decodeShortLink(trimmed);
  if (decoded) {
    if (decoded.kind === 'gdrive_folder') {
      return {
        url: `https://drive.google.com/drive/folders/${encodeURIComponent(decoded.value)}`,
        kind: 'gdrive_folder',
        compactToken: trimmed,
      };
    }
    if (decoded.kind === 'gdrive_file') {
      return {
        url: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(decoded.value)}`,
        kind: 'gdrive',
        compactToken: trimmed,
      };
    }
    return {
      url: decoded.value,
      kind: 'url',
      compactToken: trimmed,
    };
  }

  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return { url: trimmed, kind: 'url' };
  }
  const driveId = extractDriveId(trimmed);
  if (driveId) {
    if (trimmed.includes('/folders/')) {
      return {
        url: `https://drive.google.com/drive/folders/${encodeURIComponent(driveId)}`,
        kind: 'gdrive_folder',
      };
    }
    return {
      url: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`,
      kind: 'gdrive',
    };
  }
  return { url: trimmed, kind: 'url' };
}

export interface LoadManifestResult {
  manifest: GalleryManifest;
  sourceUrl: string;
  kind: 'url' | 'gdrive';
  compactToken?: string;
}

export async function fetchManifest(sourceId: string, signal?: AbortSignal): Promise<LoadManifestResult> {
  const resolved = resolveManifestUrl(sourceId);
  const apiKey = getSavedDriveApiKey();

  if (resolved.kind === 'gdrive_folder') {
    const folderId = extractDriveId(resolved.url);
    if (!folderId) {
      throw new Error('ID de carpeta de Google Drive inválido.');
    }
    if (!apiKey) {
      throw new Error(
        'Este enlace apunta a una carpeta sin publicar todavía. Para abrirla sin API Key en cualquier dispositivo, pulsa "Publicar enlace corto" en Studio (Cloudflare D1) o comparte el archivo gallery.json.'
      );
    }

    // 1. Prefer a curated gallery.json inside the folder if present
    const manifestQuery = `'${folderId}' in parents and name='gallery.json' and trashed=false`;
    const findUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(manifestQuery)}&fields=files(id,name)&pageSize=1&key=${encodeURIComponent(apiKey)}`;
    const findResp = await fetch(findUrl, { signal });
    if (findResp.ok) {
      const findData = (await findResp.json()) as { files?: Array<{ id?: string }> };
      const manifestFileId = findData.files?.[0]?.id;
      if (manifestFileId) {
        const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(manifestFileId)}?alt=media&key=${encodeURIComponent(apiKey)}`;
        const mediaResp = await fetch(mediaUrl, { signal });
        if (mediaResp.ok) {
          const parsedJson: unknown = await mediaResp.json();
          const validated = validateManifest(parsedJson);
          if (validated.ok) {
            return {
              manifest: validated.data,
              sourceUrl: mediaUrl,
              kind: 'gdrive',
              compactToken: resolved.compactToken,
            };
          }
        }
      }
    }

    // 2. Otherwise read all image files directly from the public Drive folder
    const photos = await fetchPublicDriveFolderPhotos(folderId, apiKey, signal);
    if (photos.length === 0) {
      throw new Error('No se encontraron imágenes en esta carpeta de Google Drive. Comprueba que sea pública y contenga fotos.');
    }

    let folderTitle = 'Galería Google Drive';
    try {
      const metaResp = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=name&key=${encodeURIComponent(apiKey)}`,
        { signal }
      );
      if (metaResp.ok) {
        const meta = (await metaResp.json()) as { name?: string };
        if (meta.name && meta.name.trim().length > 0) folderTitle = meta.name.trim();
      }
    } catch {
      // Keep fallback title if folder metadata call fails
    }

    return {
      manifest: {
        version: '1.0',
        title: folderTitle,
        date: new Date().toISOString().slice(0, 10),
        provider: 'gdrive',
        cover_id: photos[0]!.id,
        description: 'Cargada en directo desde carpeta pública de Google Drive.',
        sections: [{ name: 'Galería', photos }],
      },
      sourceUrl: resolved.url,
      kind: 'gdrive',
      compactToken: resolved.compactToken,
    };
  }

  let fetchUrl = resolved.url;
  if (resolved.kind === 'gdrive' && apiKey) {
    const fileId = extractDriveId(resolved.url);
    if (fileId) {
      fetchUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&key=${encodeURIComponent(apiKey)}`;
    }
  }

  const response = await fetch(fetchUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while loading gallery manifest from ${fetchUrl}`);
  }

  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(
      resolved.kind === 'gdrive'
        ? 'Google Drive returned non-JSON content. Verify the file is gallery.json and shared as "Anyone with the link" (viewer).'
        : 'Manifest URL did not return valid JSON.'
    );
  }

  const validated = validateManifest(parsed);
  if (!validated.ok) {
    throw new Error(`Invalid gallery.json v1.0 manifest: ${validated.errors.join(' ')}`);
  }

  return {
    manifest: validated.data,
    sourceUrl: fetchUrl,
    kind: resolved.kind,
    compactToken: resolved.compactToken,
  };
}
