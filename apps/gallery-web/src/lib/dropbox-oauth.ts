import { buildDropboxDownloadUrl, buildDropboxRawUrl } from './providers';
import type { GalleryPhoto } from './types';

export interface DropboxFolderSummary {
  id: string;
  name: string;
  pathLower: string;
  pathDisplay: string;
}

const TOKEN_STORAGE_KEY = 'gallerycraft:dropbox-session';
const PKCE_STORAGE_KEY = 'gallerycraft:dropbox-pkce';
const IMAGE_EXTENSIONS_RE = /\.(jpe?g|png|webp|avif|gif)$/i;

interface SavedDropboxSession {
  token: string;
  expiresAt: number;
}

interface PendingPkceState {
  verifier: string;
  state: string;
  redirectUri: string;
}

export function getDropboxAppKey(): string {
  const configured = import.meta.env.PUBLIC_DROPBOX_APP_KEY as string | undefined;
  return configured ? configured.trim() : '';
}

export function loadSavedDropboxSession(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDropboxSession>;
    if (typeof parsed.token !== 'string' || typeof parsed.expiresAt !== 'number') return null;
    if (parsed.expiresAt <= Date.now() + 60_000) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

export function saveDropboxSession(token: string, expiresInSeconds = 14_400): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: SavedDropboxSession = {
      token,
      expiresAt: Date.now() + expiresInSeconds * 1000,
    };
    window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function clearDropboxSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function generatePkcePair(): Promise<{ verifier: string; challenge: string; state: string }> {
  const randomBytes = new Uint8Array(32);
  window.crypto.getRandomValues(randomBytes);
  const verifier = toBase64Url(randomBytes);
  const stateBytes = new Uint8Array(16);
  window.crypto.getRandomValues(stateBytes);
  const state = toBase64Url(stateBytes);
  const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = toBase64Url(new Uint8Array(digest));
  return { verifier, challenge, state };
}

export async function startDropboxWebOAuth(appKey: string): Promise<void> {
  const { verifier, challenge, state } = await generatePkcePair();
  const redirectUri = `${window.location.origin}/studio`;
  const pending: PendingPkceState = { verifier, state, redirectUri };
  window.sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(pending));

  const params = new URLSearchParams({
    client_id: appKey,
    response_type: 'code',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    redirect_uri: redirectUri,
    state,
    token_access_type: 'online',
  });
  window.location.assign(`https://www.dropbox.com/oauth2/authorize?${params.toString()}`);
}

export async function completeDropboxWebOAuthIfPresent(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const rawPending = window.sessionStorage.getItem(PKCE_STORAGE_KEY);
  if (!code || !state || !rawPending) return null;

  let pending: PendingPkceState;
  try {
    pending = JSON.parse(rawPending) as PendingPkceState;
  } catch {
    return null;
  }
  if (pending.state !== state) return null;
  window.sessionStorage.removeItem(PKCE_STORAGE_KEY);

  const appKey = getDropboxAppKey();
  if (!appKey) return null;

  const body = new URLSearchParams({
    code,
    grant_type: 'authorization_code',
    client_id: appKey,
    redirect_uri: pending.redirectUri,
    code_verifier: pending.verifier,
  });

  const resp = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete('code');
  cleanUrl.searchParams.delete('state');
  window.history.replaceState({}, '', cleanUrl.toString());

  if (!resp.ok) {
    throw new Error(`Dropbox OAuth failed (${resp.status}).`);
  }

  const data = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Dropbox did not return an access token.');
  }
  saveDropboxSession(data.access_token, data.expires_in ?? 14_400);
  return data.access_token;
}

export async function listDropboxFoldersWithToken(accessToken: string): Promise<DropboxFolderSummary[]> {
  const resp = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      path: '',
      recursive: true,
      limit: 500,
    }),
  });
  if (!resp.ok) {
    if (resp.status === 401) clearDropboxSession();
    throw new Error(`Dropbox rejected folder list (${resp.status}).`);
  }
  const data = (await resp.json()) as {
    entries?: Array<{ '.tag'?: string; id?: string; name?: string; path_lower?: string; path_display?: string }>;
  };

  return (data.entries ?? [])
    .filter((e) => e['.tag'] === 'folder' && e.name && e.path_lower)
    .map((e) => ({
      id: e.id || e.path_lower!,
      name: e.name!,
      pathLower: e.path_lower!,
      pathDisplay: e.path_display || e.path_lower!,
    }));
}

async function resolveDropboxShareLink(accessToken: string, path: string): Promise<string | null> {
  const createResp = await fetch('https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ path }),
  });
  if (createResp.ok) {
    const d = (await createResp.json()) as { url?: string };
    return d.url ?? null;
  }
  if (createResp.status === 409) {
    const listResp = await fetch('https://api.dropboxapi.com/2/sharing/list_shared_links', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ path, direct_only: true }),
    });
    if (listResp.ok) {
      const d = (await listResp.json()) as { links?: Array<{ url?: string }> };
      return d.links?.[0]?.url ?? null;
    }
  }
  return null;
}

export async function listDropboxFolderImagesWithToken(
  accessToken: string,
  folderPath: string
): Promise<GalleryPhoto[]> {
  const resp = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      path: folderPath,
      include_media_info: true,
      limit: 200,
    }),
  });
  if (!resp.ok) {
    throw new Error(`Dropbox rejected reading folder (${resp.status}).`);
  }
  const data = (await resp.json()) as {
    entries?: Array<{
      '.tag'?: string;
      id?: string;
      name?: string;
      path_lower?: string;
      media_info?: {
        metadata?: {
          dimensions?: { width?: number; height?: number };
        };
      };
    }>;
  };

  const imageEntries = (data.entries ?? []).filter(
    (e) => e['.tag'] === 'file' && typeof e.name === 'string' && IMAGE_EXTENSIONS_RE.test(e.name)
  );

  const photos: GalleryPhoto[] = new Array(imageEntries.length);
  let cursor = 0;
  const concurrency = Math.min(5, imageEntries.length);

  const worker = async () => {
    while (cursor < imageEntries.length) {
      const idx = cursor;
      cursor += 1;
      const entry = imageEntries[idx]!;
      const name = entry.name!;
      const targetPath = entry.path_lower || entry.id || `${folderPath}/${name}`;
      const sharedUrl = await resolveDropboxShareLink(accessToken, targetPath);
      if (!sharedUrl) continue;
      const dims = entry.media_info?.metadata?.dimensions;
      photos[idx] = {
        id: entry.id || `${idx}_${name}`,
        filename: name,
        thumb_url: buildDropboxRawUrl(sharedUrl),
        download_url: buildDropboxDownloadUrl(sharedUrl),
        width: dims?.width && dims.width > 0 ? dims.width : 1600,
        height: dims?.height && dims.height > 0 ? dims.height : 1200,
        alt: name,
      };
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return photos.filter(Boolean);
}
