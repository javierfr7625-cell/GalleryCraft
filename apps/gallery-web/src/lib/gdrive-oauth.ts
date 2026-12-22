import { parseDriveFolderFiles } from './providers';
import type { GalleryPhoto } from './types';

export interface DriveFolderSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  isPublic?: boolean;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

const TOKEN_STORAGE_KEY = 'gallerycraft:gdrive-session';

interface SavedDriveSession {
  token: string;
  expiresAt: number;
}

export function loadSavedDriveSession(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDriveSession>;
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

export function saveDriveSession(token: string, expiresInSeconds = 3600): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: SavedDriveSession = {
      token,
      expiresAt: Date.now() + expiresInSeconds * 1000,
    };
    window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function clearDriveSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GisTokenClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
// Full `drive` scope allows checking folder visibility and making a selected folder public on explicit user click.
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';

let gisLoadPromise: Promise<void> | null = null;

export function getGoogleWebClientId(): string {
  const configured = import.meta.env.PUBLIC_GDRIVE_WEB_CLIENT_ID as string | undefined;
  return configured ? configured.trim() : '';
}

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In solo está disponible en el navegador.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }
  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('No se pudo cargar Google Identity Services.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('No se pudo cargar Google Identity Services. Revisa bloqueadores o conexión.'));
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

/**
 * Opens Google's official OAuth 2.0 popup for read-only Drive access.
 * No client_secret or API Key is required in the browser.
 */
export async function requestDriveAccessToken(clientId: string): Promise<string> {
  const cleanId = clientId.trim();
  if (!cleanId) {
    throw new Error('Falta PUBLIC_GDRIVE_WEB_CLIENT_ID en la configuración de la web.');
  }
  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services no se inicializó correctamente.');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: cleanId,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
          return;
        }
        if (!response.access_token) {
          reject(new Error('Google no devolvió ningún token de acceso.'));
          return;
        }
        saveDriveSession(response.access_token, response.expires_in ?? 3600);
        resolve(response.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Se cerró la ventana de inicio de sesión de Google.'));
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export async function listDriveFoldersWithToken(accessToken: string, maxFolders = 200): Promise<DriveFolderSummary[]> {
  const query = "mimeType='application/vnd.google-apps.folder' and trashed=false";
  const fields = 'nextPageToken,files(id,name,modifiedTime,permissionIds,permissions(id,type,role))';
  const collected: DriveFolderSummary[] = [];
  let pageToken = '';

  while (collected.length < maxFolders) {
    const pageSize = Math.min(100, maxFolders - collected.length);
    const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=${encodeURIComponent(fields)}&orderBy=modifiedTime%20desc&pageSize=${pageSize}${tokenParam}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) {
      if (resp.status === 401) clearDriveSession();
      throw new Error(`Google Drive rechazó la lista de carpetas (${resp.status}).`);
    }
    const data = (await resp.json()) as {
      nextPageToken?: string;
      files?: Array<{
        id?: string;
        name?: string;
        modifiedTime?: string;
        permissionIds?: string[];
        permissions?: Array<{ id?: string; type?: string; role?: string }>;
      }>;
    };

    for (const f of data.files ?? []) {
      if (!f.id || !f.name) continue;
      const isPublic =
        (f.permissionIds ?? []).includes('anyoneWithLink') ||
        (f.permissions ?? []).some(
          (p) => p.type === 'anyone' || p.id === 'anyoneWithLink'
        );
      collected.push({
        id: f.id,
        name: f.name,
        modifiedTime: f.modifiedTime?.slice(0, 10),
        isPublic,
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return collected;
}

/**
 * Grants "Anyone with the link — Viewer" access to a specific Drive folder
 * ONLY after an explicit confirmation click from the photographer.
 */
export async function makeDriveFolderPublic(accessToken: string, folderId: string): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}/permissions`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'anyone',
      role: 'reader',
    }),
  });
  if (!resp.ok) {
    throw new Error(`No se pudo hacer pública la carpeta (${resp.status}). Revisa que seas propietario.`);
  }
}

export async function listDriveFolderImagesWithToken(accessToken: string, folderId: string, pageSize = 200): Promise<GalleryPhoto[]> {
  const query = `'${folderId}' in parents and trashed=false and mimeType contains 'image/'`;
  const fields = 'files(id,name,mimeType,imageMediaMetadata(width,height,rotation))';
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=${encodeURIComponent(fields)}&orderBy=name&pageSize=${pageSize}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    throw new Error(`Google Drive rechazó la lectura de fotos (${resp.status}).`);
  }
  const data: unknown = await resp.json();
  return parseDriveFolderFiles(data);
}

export type DriveFolderStatus = 'ok' | 'private' | 'deleted' | 'error';

/**
 * Checks whether a Drive folder still exists (not trashed/404) and is publicly readable (`anyone`).
 */
export async function checkDriveFolderStatus(accessToken: string, folderId: string): Promise<DriveFolderStatus> {
  const fields = 'id,trashed,permissionIds,permissions(id,type,role)';
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=${encodeURIComponent(fields)}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (resp.status === 404) return 'deleted';
  if (resp.status === 401) {
    clearDriveSession();
    return 'error';
  }
  if (!resp.ok) return 'error';
  const data = (await resp.json()) as {
    trashed?: boolean;
    permissionIds?: string[];
    permissions?: Array<{ id?: string; type?: string; role?: string }>;
  };
  if (data.trashed) return 'deleted';
  if (
    (data.permissionIds ?? []).includes('anyoneWithLink') ||
    (data.permissions ?? []).some((p) => p.type === 'anyone' || p.id === 'anyoneWithLink')
  ) {
    return 'ok';
  }

  // Fallback to live /permissions endpoint in case files.get omits permissions list
  const permResp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}/permissions?fields=permissions(id,type,role)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (permResp.ok) {
    const permData = (await permResp.json()) as {
      permissions?: Array<{ id?: string; type?: string; role?: string }>;
    };
    const isPublic = (permData.permissions ?? []).some((p) => p.type === 'anyone' || p.id === 'anyoneWithLink');
    if (isPublic) return 'ok';
  }
  return 'private';
}
