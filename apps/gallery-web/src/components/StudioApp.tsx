import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FolderOpen,
  Images,
  KeyRound,
  Lock,
  MessageCircle,
  Pencil,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  checkDriveFolderStatus,
  clearDriveSession,
  getGoogleWebClientId,
  listDriveFolderImagesWithToken,
  listDriveFoldersWithToken,
  loadSavedDriveSession,
  makeDriveFolderPublic,
  requestDriveAccessToken,
  saveDriveSession,
  type DriveFolderSummary,
} from '../lib/gdrive-oauth';
import {
  clearDropboxSession,
  completeDropboxWebOAuthIfPresent,
  getDropboxAppKey,
  listDropboxFolderImagesWithToken,
  listDropboxFoldersWithToken,
  loadSavedDropboxSession,
  saveDropboxSession,
  startDropboxWebOAuth,
  type DropboxFolderSummary,
} from '../lib/dropbox-oauth';
import {
  buildDriveDownloadUrl,
  buildDriveThumbUrl,
  buildDropboxDownloadUrl,
  buildDropboxRawUrl,
  deleteGallery,
  extractDriveId,
  extractGallerySlug,
  extractPcloudCode,
  fetchDropboxFolderWithToken,
  fetchGalleryBySlug,
  fetchNextcloudSharedPhotos,
  fetchOneDriveSharedPhotos,
  fetchPcloudSharedPhotos,
  fetchPublicDriveFolderPhotos,
  fetchR2BucketPhotos,
  findGalleryByDriveFolder,
  GDRIVE_API_KEY_STORAGE,
  isDriveFolderUrl,
  publishGallery,
  unlockGallery,
  updateGallery,
} from '../lib/providers';
import {
  loadRecentGalleries,
  removeRecentGallery,
  saveRecentGalleries,
  upsertRecentGallery,
  type RecentGalleryEntry,
} from '../lib/recent';
import { DEFAULT_HERO_LAYOUT, HERO_LAYOUT_OPTIONS, resolveHeroLayout } from '../lib/hero';
import { useLang } from '../lib/i18n';
import { buildWhatsAppGalleryMessage, buildWhatsAppLink } from '../lib/share';
import type { GalleryManifest, GalleryPhoto, HeroLayout } from '../lib/types';
import { DriveImage } from './DriveImage';
import { GalleryHero } from './GalleryHero';
import { GalleryTile } from './GalleryTile';
import { HeroLayoutPicker } from './HeroLayoutPicker';
import { SourcePicker, type SourceId } from './SourcePicker';
import { TopBar } from './TopBar';
import { UnlockDialog } from './UnlockDialog';

type StudioTab = 'media' | 'design' | 'publish';
type GalleryHealthStatus = 'checking' | 'ok' | 'private' | 'deleted' | 'unreachable';

const PUBLIC_WEB_ORIGIN = 'https://gallerycraft.pages.dev';

function toPublicGalleryUrl(url: string, desktop: boolean): string {
  if (!desktop) return url;
  return url.replace(/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i, PUBLIC_WEB_ORIGIN);
}

function checkImageReachable(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => resolve(false), 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function StudioApp() {
  const [lang] = useLang();
  const isEs = lang === 'es';
  const [title, setTitle] = useState('My Gallery');
  const [date, setDate] = useState(todayIso);
  const [photographer, setPhotographer] = useState('');
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [coverId, setCoverId] = useState('');
  const [heroLayout, setHeroLayout] = useState<HeroLayout>(DEFAULT_HERO_LAYOUT);

  const [source, setSource] = useState<SourceId>('dropbox');
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveFolders, setDriveFolders] = useState<DriveFolderSummary[]>([]);
  const [folderFilter, setFolderFilter] = useState('');
  const [selectedFolderIsPublic, setSelectedFolderIsPublic] = useState<boolean | null>(null);
  const [makingPublic, setMakingPublic] = useState(false);
  const [driveConnecting, setDriveConnecting] = useState(false);

  const [driveInput, setDriveInput] = useState('');
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);
  const [driveApiKey, setDriveApiKey] = useState('');
  const [externalUrlInput, setExternalUrlInput] = useState('');
  const [dropboxTokenInput, setDropboxTokenInput] = useState('');
  const [dropboxToken, setDropboxToken] = useState<string | null>(null);
  const [dropboxFolders, setDropboxFolders] = useState<DropboxFolderSummary[]>([]);
  const [dropboxConnecting, setDropboxConnecting] = useState(false);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [driveHint, setDriveHint] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);

  // Create / Edit state
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editPassword, setEditPassword] = useState('');
  const [clientLockEnabled, setClientLockEnabled] = useState(false);
  const [clientPassword, setClientPassword] = useState('');
  const [hasExistingClientLock, setHasExistingClientLock] = useState(false);
  const [customSlug, setCustomSlug] = useState('');
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Unlock existing gallery panel
  const [showUnlock, setShowUnlock] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  // Popup modal when selecting an already-published Google Drive folder
  const [existingDialog, setExistingDialog] = useState<{
    slug: string;
    title?: string;
    folderId: string;
  } | null>(null);
  const [existingDialogError, setExistingDialogError] = useState<string | null>(null);
  const [existingDialogLoading, setExistingDialogLoading] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [desktopView, setDesktopView] = useState<'home' | 'editor'>('editor');
  const [vaultPasswords, setVaultPasswords] = useState<Record<string, string>>({});
  const [recentGalleries, setRecentGalleries] = useState<RecentGalleryEntry[]>([]);
  const [coverUrlMap, setCoverUrlMap] = useState<Record<string, string>>({});
  const [healthMap, setHealthMap] = useState<Record<string, GalleryHealthStatus>>({});
  const [checkingLinks, setCheckingLinks] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>('media');
  const [toast, setToast] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<{
    currentVersion: string;
    latestVersion?: string;
    updateAvailable: boolean;
    releaseUrl?: string;
    installerUrl?: string | null;
    portableUrl?: string | null;
  } | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);

  useEffect(() => {
    const desktop = window.location.search.includes('desktop=1');
    setIsDesktop(desktop);
    if (desktop) {
      setDesktopView('home');
    }

    try {
      const saved = window.localStorage.getItem(GDRIVE_API_KEY_STORAGE);
      if (saved) setDriveApiKey(saved);
    } catch {
      // ignore storage errors
    }

    if (desktop) {
      fetch('/local/update/check')
        .then((res) => (res.ok ? res.json() : null))
        .then((info) => {
          if (info && typeof info.updateAvailable === 'boolean') {
            setUpdateInfo(info);
          }
        })
        .catch(() => {
          // Ignore offline update check failures
        });

      fetch('/local/vault')
        .then((res) => (res.ok ? res.json() : []))
        .then((rows: Array<RecentGalleryEntry & { editPassword?: string }>) => {
          if (Array.isArray(rows) && rows.length > 0) {
            setRecentGalleries(rows);
            const pwds: Record<string, string> = {};
            for (const row of rows) {
              if (row.editPassword) pwds[row.slug] = row.editPassword;
            }
            setVaultPasswords(pwds);
            saveRecentGalleries(rows);
          } else {
            setRecentGalleries(loadRecentGalleries());
          }
        })
        .catch(() => {
          setRecentGalleries(loadRecentGalleries());
        });
    } else {
      setRecentGalleries(loadRecentGalleries());
    }

    const savedToken = loadSavedDriveSession();
    if (savedToken) {
      setDriveToken(savedToken);
      listDriveFoldersWithToken(savedToken)
        .then((folders) => {
          setDriveFolders(folders);
        })
        .catch(() => {
          clearDriveSession();
          setDriveToken(null);
        });
    }

    completeDropboxWebOAuthIfPresent()
      .then(async (newToken) => {
        let activeDbxToken = newToken || loadSavedDropboxSession();
        if (!activeDbxToken && desktop) {
          const resp = await fetch('/local/oauth/dropbox/refresh', { method: 'POST' }).catch(() => null);
          if (resp?.ok) {
            const data = (await resp.json().catch(() => null)) as { accessToken?: string; expiresIn?: number } | null;
            if (data?.accessToken) {
              saveDropboxSession(data.accessToken, data.expiresIn ?? 14_400);
              activeDbxToken = data.accessToken;
            }
          }
        }
        if (!activeDbxToken) return;
        setDropboxToken(activeDbxToken);
        if (newToken) {
          setSource('dropbox');
          setDesktopView('editor');
          setActiveTab('media');
        }
        return listDropboxFoldersWithToken(activeDbxToken).then((folders) => {
          setDropboxFolders(folders);
          if (newToken) {
            notify(isEs ? 'Dropbox conectado' : 'Dropbox connected');
          }
        });
      })
      .catch((err) => {
        setDriveHint({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Dropbox OAuth error.',
        });
      });
  }, []);

  // Hydrate missing coverUrl thumbnails for Desktop Home cards from D1 once
  useEffect(() => {
    if (!isDesktop || recentGalleries.length === 0) return;
    const missing = recentGalleries.filter((g) => !g.coverUrl && !coverUrlMap[g.slug]);
    if (missing.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const item of missing) {
        if (cancelled) return;
        try {
          const { manifest: remote } = await fetchGalleryBySlug(item.slug);
          const all = remote.sections?.flatMap((s) => s.photos) ?? [];
          const cover = all.find((p) => p.id === remote.cover_id) ?? all[0];
          if (cover?.thumb_url && !cancelled) {
            setCoverUrlMap((prev) => ({ ...prev, [item.slug]: cover.thumb_url }));
            fetch('/local/vault', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...item,
                coverUrl: cover.thumb_url,
              }),
            }).catch(() => {});
          }
        } catch {
          // ignore offline/missing galleries
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isDesktop, recentGalleries, coverUrlMap]);

  const recordRecent = (
    slug: string,
    url: string,
    nextTitle: string,
    nextDate: string,
    photoCount: number,
    savedPassword?: string,
    folderId?: string | null,
    coverThumbUrl?: string | null
  ) => {
    const nowIso = new Date().toISOString();
    const resolvedCover =
      coverThumbUrl ||
      photos.find((p) => p.id === (coverId || photos[0]?.id))?.thumb_url ||
      photos[0]?.thumb_url ||
      coverUrlMap[slug];
    if (resolvedCover) {
      setCoverUrlMap((prev) => ({ ...prev, [slug]: resolvedCover }));
    }
    setRecentGalleries((prev) => {
      const updated = upsertRecentGallery(prev, {
        slug,
        title: nextTitle,
        date: nextDate,
        url,
        photoCount,
        driveFolderId: folderId ?? driveFolderId ?? undefined,
        coverUrl: resolvedCover,
        updatedAt: nowIso,
      });
      saveRecentGalleries(updated);
      return updated;
    });

    if (savedPassword) {
      setVaultPasswords((prev) => ({ ...prev, [slug]: savedPassword }));
    }

    if (isDesktop) {
      fetch('/local/vault', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          title: nextTitle,
          date: nextDate,
          url,
          photoCount,
          driveFolderId: folderId ?? driveFolderId ?? undefined,
          coverUrl: resolvedCover,
          editPassword: savedPassword ?? vaultPasswords[slug],
          updatedAt: nowIso,
        }),
      }).catch(() => {});
    }
  };

  const forgetRecent = (slug: string) => {
    setRecentGalleries((prev) => {
      const updated = removeRecentGallery(prev, slug);
      saveRecentGalleries(updated);
      return updated;
    });
    if (isDesktop) {
      fetch(`/local/vault?slug=${encodeURIComponent(slug)}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const handleCheckGalleryLinks = async () => {
    if (recentGalleries.length === 0 || checkingLinks) return;
    setCheckingLinks(true);
    let removedDb = 0;
    let brokenCount = 0;

    try {
      for (const item of recentGalleries) {
        setHealthMap((prev) => ({ ...prev, [item.slug]: 'checking' }));
        try {
          const { manifest: manifestData } = await fetchGalleryBySlug(item.slug);
          const folderId = item.driveFolderId;

          if (driveToken && folderId && !folderId.includes(':')) {
            const status = await checkDriveFolderStatus(driveToken, folderId);
            if (status === 'deleted' || status === 'private') {
              brokenCount += 1;
              setHealthMap((prev) => ({ ...prev, [item.slug]: status }));
            } else {
              setHealthMap((prev) => ({ ...prev, [item.slug]: 'ok' }));
            }
          } else {
            const firstPhoto = manifestData.sections?.[0]?.photos?.[0];
            const cover =
              manifestData.sections?.flatMap((s) => s.photos).find((p) => p.id === manifestData.cover_id) ??
              firstPhoto;
            if (cover?.thumb_url) {
              const ok = await checkImageReachable(cover.thumb_url);
              if (!ok) brokenCount += 1;
              setHealthMap((prev) => ({ ...prev, [item.slug]: ok ? 'ok' : 'unreachable' }));
            } else {
              setHealthMap((prev) => ({ ...prev, [item.slug]: 'unreachable' }));
              brokenCount += 1;
            }
          }
        } catch {
          // 404 in D1 -> already deleted remotely, remove dead entry from local vault
          forgetRecent(item.slug);
          removedDb += 1;
        }
      }

      notify(
        isEs
          ? `Comprobación lista${removedDb > 0 ? ` · ${removedDb} ya borradas` : ''}${brokenCount > 0 ? ` · ${brokenCount} con error` : ''}`
          : `Check complete${removedDb > 0 ? ` · ${removedDb} missing removed` : ''}${brokenCount > 0 ? ` · ${brokenCount} broken` : ''}`
      );
    } finally {
      setCheckingLinks(false);
    }
  };

  const handleDeleteFromHome = async (item: RecentGalleryEntry) => {
    const pw = vaultPasswords[item.slug];
    if (pw) {
      setBusy(true);
      try {
        await deleteGallery(item.slug, pw);
      } catch {
        // Ignore if already absent in D1; still clean local vault
      } finally {
        setBusy(false);
      }
    }
    forgetRecent(item.slug);
    notify(isEs ? `Galería /g/${item.slug} eliminada` : `Deleted /g/${item.slug}`);
  };

  const handleCleanBrokenFromHome = async () => {
    const broken = recentGalleries.filter((item) => {
      const st = healthMap[item.slug];
      return (st === 'deleted' || st === 'unreachable') && Boolean(vaultPasswords[item.slug]);
    });
    if (broken.length === 0) return;
    setBusy(true);
    try {
      for (const item of broken) {
        const pw = vaultPasswords[item.slug];
        if (pw) {
          try {
            await deleteGallery(item.slug, pw);
          } catch {
            // ignore if already gone
          }
        }
        forgetRecent(item.slug);
      }
      notify(isEs ? `${broken.length} galerías rotas eliminadas` : `${broken.length} broken galleries deleted`);
    } finally {
      setBusy(false);
    }
  };

  const handleMakePublicFromHome = async (item: RecentGalleryEntry) => {
    if (!driveToken || !item.driveFolderId) return;
    setBusy(true);
    try {
      await makeDriveFolderPublic(driveToken, item.driveFolderId);
      setHealthMap((prev) => ({ ...prev, [item.slug]: 'ok' }));
      setDriveFolders((prev) => prev.map((f) => (f.id === item.driveFolderId ? { ...f, isPublic: true } : f)));
      if (driveFolderId === item.driveFolderId) setSelectedFolderIsPublic(true);
      notify(isEs ? 'Carpeta puesta en pública' : 'Folder set to public');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update folder permissions');
    } finally {
      setBusy(false);
    }
  };

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  const manifest: GalleryManifest = useMemo(
    () => ({
      version: '1.0',
      title: title.trim() || 'Mi Galería',
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayIso(),
      provider: source,
      cover_id: coverId || photos[0]?.id || 'COVER',
      hero_layout: heroLayout,
      photographer: photographer.trim() || undefined,
      sections: [
        {
          name: 'Galería',
          photos,
        },
      ],
    }),
    [title, date, coverId, heroLayout, photographer, photos]
  );

  const handleSaveApiKey = (value: string) => {
    setDriveApiKey(value);
    try {
      if (value.trim()) window.localStorage.setItem(GDRIVE_API_KEY_STORAGE, value.trim());
      else window.localStorage.removeItem(GDRIVE_API_KEY_STORAGE);
    } catch {
      // ignore storage errors
    }
  };

  const handleUnlock = async (event: React.FormEvent) => {
    event.preventDefault();
    setUnlockError(null);
    const slug = extractGallerySlug(unlockInput);
    if (!slug) {
      setUnlockError('Pega el enlace de tu galería (ej. https://gallerycraft.pages.dev/g/mi-boda) o el alias.');
      return;
    }
    if (unlockPassword.length < 4) {
      setUnlockError('Introduce la contraseña de edición (mínimo 4 caracteres).');
      return;
    }

    setUnlocking(true);
    try {
      const unlocked = await unlockGallery(slug, unlockPassword);
      const loadedPhotos = unlocked.manifest.sections.flatMap((sec) => sec.photos);
      setTitle(unlocked.manifest.title);
      setDate(unlocked.manifest.date);
      setPhotographer(unlocked.manifest.photographer ?? '');
      setPhotos(loadedPhotos);
      setCoverId(unlocked.manifest.cover_id);
      setHeroLayout(resolveHeroLayout(unlocked.manifest.hero_layout));
      setEditingSlug(unlocked.slug);
      setEditPassword(unlockPassword);
      setHasExistingClientLock(Boolean(unlocked.hasClientPassword));
      setClientLockEnabled(Boolean(unlocked.hasClientPassword));
      setClientPassword('');
      setPublishedUrl(unlocked.url);
      setShowUnlock(false);
      setPublishError(null);
      setConfirmDelete(false);
      recordRecent(unlocked.slug, unlocked.url, unlocked.manifest.title, unlocked.manifest.date, loadedPhotos.length, unlockPassword);
      notify(`Galería "/g/${unlocked.slug}" abierta para editar`);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'No se pudo desbloquear la galería.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleQuickEdit = async (slug: string, folderIdHint?: string) => {
    const savedPwd = vaultPasswords[slug];
    if (!savedPwd) {
      setShowUnlock(true);
      setUnlockInput(slug);
      setUnlockPassword('');
      setUnlockError(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setBusy(true);
    try {
      const unlocked = await unlockGallery(slug, savedPwd);
      const loadedPhotos = unlocked.manifest.sections.flatMap((sec) => sec.photos);
      setTitle(unlocked.manifest.title);
      setDate(unlocked.manifest.date);
      setPhotographer(unlocked.manifest.photographer ?? '');
      setPhotos(loadedPhotos);
      setCoverId(unlocked.manifest.cover_id);
      setHeroLayout(resolveHeroLayout(unlocked.manifest.hero_layout));
      if (folderIdHint) setDriveFolderId(folderIdHint);
      setEditingSlug(unlocked.slug);
      setEditPassword(savedPwd);
      setHasExistingClientLock(Boolean(unlocked.hasClientPassword));
      setClientLockEnabled(Boolean(unlocked.hasClientPassword));
      setClientPassword('');
      setPublishedUrl(unlocked.url);
      setShowUnlock(false);
      setPublishError(null);
      setConfirmDelete(false);
      setDesktopView('editor');
      setActiveTab('media');
      recordRecent(unlocked.slug, unlocked.url, unlocked.manifest.title, unlocked.manifest.date, loadedPhotos.length, savedPwd, folderIdHint);
      notify(isEs ? `Edición rápida: /g/${unlocked.slug}` : `Quick Edit: /g/${unlocked.slug}`);
    } catch {
      setShowUnlock(true);
      setUnlockInput(slug);
      setUnlockPassword('');
      setUnlockError(isEs ? 'La contraseña guardada cambió. Introdúcela de nuevo.' : 'Saved password changed. Please enter it again.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockExistingFolder = async (password: string) => {
    if (!existingDialog) return;
    if (password.length < 4) {
      setExistingDialogError('Introduce la contraseña de edición (mínimo 4 caracteres).');
      return;
    }

    setExistingDialogError(null);
    setExistingDialogLoading(true);
    try {
      const unlocked = await unlockGallery(existingDialog.slug, password);
      const loadedPhotos = unlocked.manifest.sections.flatMap((sec) => sec.photos);
      setTitle(unlocked.manifest.title);
      setDate(unlocked.manifest.date);
      setPhotographer(unlocked.manifest.photographer ?? '');
      setPhotos(loadedPhotos);
      setCoverId(unlocked.manifest.cover_id);
      setHeroLayout(resolveHeroLayout(unlocked.manifest.hero_layout));
      setDriveFolderId(existingDialog.folderId);
      setEditingSlug(unlocked.slug);
      setEditPassword(password);
      setHasExistingClientLock(Boolean(unlocked.hasClientPassword));
      setClientLockEnabled(Boolean(unlocked.hasClientPassword));
      setClientPassword('');
      setPublishedUrl(unlocked.url);
      setExistingDialog(null);
      setShowUnlock(false);
      setDesktopView('editor');
      setPublishError(null);
      setConfirmDelete(false);
      recordRecent(unlocked.slug, unlocked.url, unlocked.manifest.title, unlocked.manifest.date, loadedPhotos.length, password, existingDialog.folderId);
      notify(`Galería "/g/${unlocked.slug}" abierta para editar`);
    } catch (err) {
      setExistingDialogError(err instanceof Error ? err.message : 'Contraseña incorrecta.');
    } finally {
      setExistingDialogLoading(false);
    }
  };

  const handleStartNewGallery = () => {
    setTitle(isEs ? 'Mi Galería' : 'My Gallery');
    setDate(todayIso());
    setPhotographer('');
    setPhotos([]);
    setCoverId('');
    setHeroLayout(DEFAULT_HERO_LAYOUT);
    setEditingSlug(null);
    setEditPassword('');
    setCustomSlug('');
    setDriveFolderId(null);
    setPublishedUrl(null);
    setPublishError(null);
    setConfirmDelete(false);
    setActiveTab('media');
    setDesktopView('editor');
  };

  const handleExitEdit = () => {
    setEditingSlug(null);
    setEditPassword('');
    setDriveFolderId(null);
    setConfirmDelete(false);
    setPublishError(null);
    if (isDesktop) {
      setDesktopView('home');
    }
  };

  const handlePublishOrSave = async () => {
    setPublishError(null);
    if (photos.length === 0) {
      setPublishError('Añade al menos una foto de Google Drive antes de publicar.');
      return;
    }
    if (editPassword.length < 4) {
      setPublishError('Asigna una contraseña de edición (mínimo 4 caracteres) para poder editarla después.');
      return;
    }
    if (clientLockEnabled && !hasExistingClientLock && clientPassword.trim().length < 4) {
      setPublishError(
        isEs
          ? 'Activa el candado introduciendo un PIN para clientes de al menos 4 caracteres, o desactiva la opción.'
          : 'Enter a client PIN (min. 4 chars) or disable the lock option.'
      );
      return;
    }
    if (clientLockEnabled && clientPassword.trim().length > 0 && clientPassword.trim().length < 4) {
      setPublishError(
        isEs
          ? 'El nuevo PIN para clientes debe tener al menos 4 caracteres.'
          : 'The new client PIN must be at least 4 characters.'
      );
      return;
    }

    setPublishing(true);
    try {
      if (editingSlug) {
        const result = await updateGallery(editingSlug, manifest, editPassword, driveFolderId, {
          clientPassword: clientLockEnabled ? clientPassword.trim() : undefined,
          removeClientPassword: !clientLockEnabled && hasExistingClientLock,
        });
        setPublishedUrl(result.url);
        setHasExistingClientLock(clientLockEnabled);
        setClientPassword('');
        recordRecent(result.slug, result.url, manifest.title, manifest.date, photos.length, editPassword, driveFolderId);
        notify(`Cambios guardados en /g/${result.slug}`);
      } else {
        const result = await publishGallery(
          manifest,
          editPassword,
          customSlug,
          driveFolderId,
          clientLockEnabled ? clientPassword.trim() : undefined
        );
        setEditingSlug(result.slug);
        setPublishedUrl(result.url);
        setHasExistingClientLock(clientLockEnabled);
        setClientPassword('');
        recordRecent(result.slug, result.url, manifest.title, manifest.date, photos.length, editPassword, driveFolderId);
        notify(`Publicada: /g/${result.slug}`);
      }
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'No se pudo guardar la galería.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async () => {
    if (!editingSlug) return;
    setPublishing(true);
    setPublishError(null);
    try {
      await deleteGallery(editingSlug, editPassword);
      forgetRecent(editingSlug);
      setTitle('Mi Galería');
      setDate(todayIso());
      setPhotographer('');
      setPhotos([]);
      setCoverId('');
      setHeroLayout(DEFAULT_HERO_LAYOUT);
      setEditingSlug(null);
      setEditPassword('');
      setClientLockEnabled(false);
      setClientPassword('');
      setHasExistingClientLock(false);
      setDriveFolderId(null);
      setPublishedUrl(null);
      setConfirmDelete(false);
      notify('Galería eliminada');
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'No se pudo eliminar la galería.');
    } finally {
      setPublishing(false);
    }
  };

  const handleConnectGoogleDrive = async () => {
    setDriveConnecting(true);
    setDriveHint({
      kind: 'info',
      text: isDesktop
        ? isEs
          ? 'Abriendo Google en tu navegador...'
          : 'Opening Google sign-in in your browser...'
        : isEs
          ? 'Abriendo inicio de sesión de Google Drive...'
          : 'Opening Google Drive sign-in...',
    });

    try {
      let token: string;
      if (isDesktop) {
        const resp = await fetch('/local/oauth/start', { method: 'POST' });
        const data = (await resp.json().catch(() => null)) as {
          accessToken?: string;
          expiresIn?: number;
          error?: string;
        } | null;
        if (!resp.ok || !data?.accessToken) {
          throw new Error(data?.error || 'Could not sign in with Google Drive.');
        }
        token = data.accessToken;
        saveDriveSession(token, data.expiresIn ?? 3500);
      } else {
        const clientId = getGoogleWebClientId();
        if (!clientId) {
          setDriveHint({
            kind: 'warn',
            text: 'Falta PUBLIC_GDRIVE_WEB_CLIENT_ID en la configuración de la web. Puedes usar "Pegar enlace de carpeta" mientras tanto.',
          });
          return;
        }
        token = await requestDriveAccessToken(clientId);
      }

      setDriveToken(token);
      const folders = await listDriveFoldersWithToken(token);
      setDriveFolders(folders);
      if (isDesktop && desktopView === 'home') {
        setDesktopView('editor');
        setActiveTab('media');
      }
      setDriveHint({
        kind: 'info',
        text: isEs
          ? `${folders.length} carpetas cargadas. Haz clic en una para importar sus fotos.`
          : `${folders.length} folders loaded. Click one to import its photos.`,
      });
      notify(isEs ? 'Google Drive conectado' : 'Google Drive connected');
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not connect Google Drive.',
      });
    } finally {
      setDriveConnecting(false);
    }
  };

  const handleSelectDriveFolder = async (folder: DriveFolderSummary) => {
    if (!driveToken) return;
    setDriveHint(null);
    if (!editingSlug) {
      const existing = await findGalleryByDriveFolder(folder.id);
      if (existing.exists && existing.slug) {
        if (isDesktop && vaultPasswords[existing.slug]) {
          await handleQuickEdit(existing.slug, folder.id);
          return;
        }
        setExistingDialogError(null);
        setExistingDialog({
          slug: existing.slug,
          title: existing.title,
          folderId: folder.id,
        });
        return;
      }
    }
    setBusy(true);
    setDriveHint({ kind: 'info', text: `Leyendo fotos de "${folder.name}"...` });
    try {
      const fetched = await listDriveFolderImagesWithToken(driveToken, folder.id);
      setSelectedFolderIsPublic(folder.isPublic ?? null);
      if (fetched.length === 0) {
        setDriveHint({ kind: 'warn', text: 'No se encontraron imágenes en esta carpeta.' });
      } else {
        setDriveFolderId(folder.id);
        setTitle(folder.name);
        setPhotos(fetched);
        setCoverId(fetched[0]?.id ?? '');
        setDriveHint({ kind: 'info', text: `${fetched.length} fotos cargadas desde "${folder.name}".` });
        notify(`${fetched.length} fotos cargadas`);
      }
    } catch (err) {
      setDriveHint({ kind: 'error', text: err instanceof Error ? err.message : 'Error leyendo la carpeta.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMakeSelectedFolderPublic = async () => {
    if (!driveToken || !driveFolderId) return;
    setMakingPublic(true);
    try {
      await makeDriveFolderPublic(driveToken, driveFolderId);
      setSelectedFolderIsPublic(true);
      setDriveFolders((prev) => prev.map((f) => (f.id === driveFolderId ? { ...f, isPublic: true } : f)));
      notify('Carpeta puesta en público (Lector)');
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No se pudo cambiar la visibilidad de la carpeta.',
      });
    } finally {
      setMakingPublic(false);
    }
  };

  const handleImportOneDrive = async (event: React.FormEvent) => {
    event.preventDefault();
    const raw = externalUrlInput.trim();
    if (!raw) return;
    const folderKey = `onedrive:${raw}`;
    if (!editingSlug) {
      const existing = await findGalleryByDriveFolder(folderKey);
      if (existing.exists && existing.slug) {
        if (isDesktop && vaultPasswords[existing.slug]) {
          await handleQuickEdit(existing.slug, folderKey);
          return;
        }
        setExistingDialogError(null);
        setExistingDialog({ slug: existing.slug, title: existing.title, folderId: folderKey });
        return;
      }
    }
    setBusy(true);
    setDriveHint(null);
    try {
      const { title: folderTitle, photos: imported } = await fetchOneDriveSharedPhotos(raw);
      if (imported.length === 0) {
        setDriveHint({
          kind: 'warn',
          text: isEs
            ? 'No se encontraron imágenes en esta carpeta compartida de OneDrive.'
            : 'No images found in this shared OneDrive folder.',
        });
      } else {
        setDriveFolderId(folderKey);
        if (folderTitle) setTitle(folderTitle);
        setPhotos(imported);
        setCoverId(imported[0]?.id ?? '');
        setDriveHint({
          kind: 'info',
          text: isEs ? `${imported.length} fotos importadas desde OneDrive.` : `${imported.length} photos imported from OneDrive.`,
        });
        notify(isEs ? `${imported.length} fotos cargadas` : `${imported.length} photos loaded`);
      }
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not import OneDrive folder.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConnectDropbox = async () => {
    setDropboxConnecting(true);

    if (dropboxToken) {
      setDriveHint({
        kind: 'info',
        text: isEs ? 'Actualizando carpetas de Dropbox...' : 'Refreshing Dropbox folders...',
      });
      try {
        const folders = await listDropboxFoldersWithToken(dropboxToken);
        setDropboxFolders(folders);
        setDriveHint({
          kind: 'info',
          text: isEs
            ? `${folders.length} carpetas de Dropbox actualizadas.`
            : `${folders.length} Dropbox folders refreshed.`,
        });
        notify(isEs ? 'Carpetas actualizadas' : 'Folders refreshed');
        return;
      } catch {
        clearDropboxSession();
        setDropboxToken(null);
      } finally {
        setDropboxConnecting(false);
      }
      setDropboxConnecting(true);
    }

    setDriveHint({
      kind: 'info',
      text: isDesktop
        ? isEs
          ? 'Abriendo Dropbox en tu navegador...'
          : 'Opening Dropbox sign-in in your browser...'
        : isEs
          ? 'Redirigiendo a Dropbox...'
          : 'Redirecting to Dropbox...',
    });

    try {
      let token: string;
      if (isDesktop) {
        const resp = await fetch('/local/oauth/dropbox/start', { method: 'POST' });
        const data = (await resp.json().catch(() => null)) as {
          accessToken?: string;
          expiresIn?: number;
          error?: string;
        } | null;
        if (!resp.ok || !data?.accessToken) {
          throw new Error(data?.error || 'Could not sign in with Dropbox.');
        }
        token = data.accessToken;
        saveDropboxSession(token, data.expiresIn ?? 14_400);
      } else {
        const appKey = getDropboxAppKey();
        if (!appKey) {
          throw new Error('Missing PUBLIC_DROPBOX_APP_KEY in web configuration.');
        }
        await startDropboxWebOAuth(appKey);
        return;
      }

      setDropboxToken(token);
      const folders = await listDropboxFoldersWithToken(token);
      setDropboxFolders(folders);
      setDriveHint({
        kind: 'info',
        text: isEs
          ? `${folders.length} carpetas de Dropbox cargadas. Haz clic en una para importar sus fotos.`
          : `${folders.length} Dropbox folders loaded. Click one to import its photos.`,
      });
      notify(isEs ? 'Dropbox conectado' : 'Dropbox connected');
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not connect Dropbox.',
      });
    } finally {
      setDropboxConnecting(false);
    }
  };

  const handleSelectDropboxFolder = async (folder: DropboxFolderSummary) => {
    if (!dropboxToken) return;
    const folderKey = `dropbox:${folder.id || folder.pathLower}`;
    setDriveHint(null);
    if (!editingSlug) {
      const existing = await findGalleryByDriveFolder(folderKey);
      if (existing.exists && existing.slug) {
        if (isDesktop && vaultPasswords[existing.slug]) {
          await handleQuickEdit(existing.slug, folderKey);
          return;
        }
        setExistingDialogError(null);
        setExistingDialog({
          slug: existing.slug,
          title: existing.title,
          folderId: folderKey,
        });
        return;
      }
    }

    setBusy(true);
    setDriveHint({
      kind: 'info',
      text: isEs ? `Leyendo fotos de "${folder.name}"...` : `Reading photos from "${folder.name}"...`,
    });
    try {
      const imported = await listDropboxFolderImagesWithToken(dropboxToken, folder.pathLower);
      if (imported.length === 0) {
        setDriveHint({
          kind: 'warn',
          text: isEs ? 'No se encontraron imágenes en esta carpeta de Dropbox.' : 'No images found in this Dropbox folder.',
        });
      } else {
        setDriveFolderId(folderKey);
        setTitle(folder.name);
        setPhotos(imported);
        setCoverId(imported[0]?.id ?? '');
        setDriveHint({
          kind: 'info',
          text: isEs ? `${imported.length} fotos cargadas desde "${folder.name}".` : `${imported.length} photos loaded from "${folder.name}".`,
        });
        notify(isEs ? `${imported.length} fotos cargadas` : `${imported.length} photos loaded`);
      }
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Error reading Dropbox folder.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportDropbox = async (event: React.FormEvent) => {
    event.preventDefault();
    const raw = externalUrlInput.trim();
    if (!raw) return;
    setBusy(true);
    setDriveHint(null);
    try {
      const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /^https?:\/\//i.test(l));

      let imported: GalleryPhoto[] = [];
      if (lines.length === 1 && dropboxTokenInput.trim()) {
        imported = await fetchDropboxFolderWithToken(lines[0]!, dropboxTokenInput.trim());
      } else {
        imported = lines.map((line, idx) => {
          const cleanName = line.split('?')[0]?.split('/').pop() || `dropbox-${idx + 1}.jpg`;
          return {
            id: `dbx_${idx + 1}_${cleanName}`,
            filename: decodeURIComponent(cleanName),
            thumb_url: buildDropboxRawUrl(line),
            download_url: buildDropboxDownloadUrl(line),
            width: 1600,
            height: 1200,
            alt: decodeURIComponent(cleanName),
          };
        });
      }

      if (imported.length === 0) {
        setDriveHint({
          kind: 'warn',
          text: isEs
            ? 'Pega enlaces directos de archivos de Dropbox (uno por línea) o un enlace de carpeta con token.'
            : 'Paste direct Dropbox file links (one per line) or a shared folder link with an access token.',
        });
      } else {
        setDriveFolderId(null);
        setPhotos(imported);
        setCoverId(imported[0]?.id ?? '');
        setDriveHint({
          kind: 'info',
          text: isEs ? `${imported.length} fotos importadas desde Dropbox.` : `${imported.length} photos imported from Dropbox.`,
        });
        notify(isEs ? `${imported.length} fotos cargadas` : `${imported.length} photos loaded`);
      }
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not import Dropbox photos.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportR2 = async (event: React.FormEvent) => {
    event.preventDefault();
    const raw = externalUrlInput.trim();
    if (!raw) return;
    setBusy(true);
    setDriveHint(null);
    try {
      const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /^https?:\/\//i.test(l));

      let imported: GalleryPhoto[] = [];
      if (lines.length === 1 && !/\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(lines[0]!)) {
        imported = await fetchR2BucketPhotos(lines[0]!);
      } else {
        imported = lines.map((line, idx) => {
          const cleanName = line.split('?')[0]?.split('/').pop() || `r2-${idx + 1}.jpg`;
          return {
            id: `r2_${idx + 1}_${cleanName}`,
            filename: decodeURIComponent(cleanName),
            thumb_url: line,
            download_url: line,
            width: 1600,
            height: 1200,
            alt: decodeURIComponent(cleanName),
          };
        });
      }

      if (imported.length === 0) {
        setDriveHint({
          kind: 'warn',
          text: isEs
            ? 'No se encontraron imágenes en el bucket R2/S3.'
            : 'No images found in this R2/S3 bucket.',
        });
      } else {
        setDriveFolderId(null);
        setPhotos(imported);
        setCoverId(imported[0]?.id ?? '');
        setDriveHint({
          kind: 'info',
          text: isEs ? `${imported.length} fotos importadas desde R2 / S3.` : `${imported.length} photos imported from R2 / S3.`,
        });
        notify(isEs ? `${imported.length} fotos cargadas` : `${imported.length} photos loaded`);
      }
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not import R2/S3 bucket.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportPcloud = async (event: React.FormEvent) => {
    event.preventDefault();
    const raw = externalUrlInput.trim();
    if (!raw) return;
    const code = extractPcloudCode(raw);
    const folderKey = code ? `pcloud:${code}` : null;
    if (folderKey && !editingSlug) {
      const existing = await findGalleryByDriveFolder(folderKey);
      if (existing.exists && existing.slug) {
        if (isDesktop && vaultPasswords[existing.slug]) {
          await handleQuickEdit(existing.slug, folderKey);
          return;
        }
        setExistingDialogError(null);
        setExistingDialog({ slug: existing.slug, title: existing.title, folderId: folderKey });
        return;
      }
    }
    setBusy(true);
    setDriveHint(null);
    try {
      const { title: folderTitle, photos: imported } = await fetchPcloudSharedPhotos(raw);
      if (imported.length === 0) {
        setDriveHint({
          kind: 'warn',
          text: isEs ? 'No se encontraron imágenes en este enlace de pCloud.' : 'No images found in this pCloud link.',
        });
      } else {
        setDriveFolderId(folderKey);
        if (folderTitle) setTitle(folderTitle);
        setPhotos(imported);
        setCoverId(imported[0]?.id ?? '');
        setDriveHint({
          kind: 'info',
          text: isEs ? `${imported.length} fotos importadas desde pCloud.` : `${imported.length} photos imported from pCloud.`,
        });
        notify(isEs ? `${imported.length} fotos cargadas` : `${imported.length} photos loaded`);
      }
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not import pCloud folder.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportWebdav = async (event: React.FormEvent) => {
    event.preventDefault();
    const raw = externalUrlInput.trim();
    if (!raw) return;
    const folderKey = `webdav:${raw}`;
    if (!editingSlug) {
      const existing = await findGalleryByDriveFolder(folderKey);
      if (existing.exists && existing.slug) {
        if (isDesktop && vaultPasswords[existing.slug]) {
          await handleQuickEdit(existing.slug, folderKey);
          return;
        }
        setExistingDialogError(null);
        setExistingDialog({ slug: existing.slug, title: existing.title, folderId: folderKey });
        return;
      }
    }
    setBusy(true);
    setDriveHint(null);
    try {
      const imported = await fetchNextcloudSharedPhotos(raw);
      if (imported.length === 0) {
        setDriveHint({
          kind: 'warn',
          text: isEs ? 'No se encontraron imágenes en este enlace de NAS / Nextcloud.' : 'No images found in this NAS / Nextcloud link.',
        });
      } else {
        setDriveFolderId(folderKey);
        setPhotos(imported);
        setCoverId(imported[0]?.id ?? '');
        setDriveHint({
          kind: 'info',
          text: isEs ? `${imported.length} fotos importadas desde NAS / Nextcloud.` : `${imported.length} photos imported from NAS / Nextcloud.`,
        });
        notify(isEs ? `${imported.length} fotos cargadas` : `${imported.length} photos loaded`);
      }
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not import NAS / Nextcloud folder.',
      });
    } finally {
      setBusy(false);
    }
  };

  const filteredDriveFolders = useMemo(() => {
    const q = folderFilter.trim().toLowerCase();
    if (!q) return driveFolders;
    return driveFolders.filter((f) => f.name.toLowerCase().includes(q));
  }, [driveFolders, folderFilter]);

  const handleDriveAdd = async (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    const raw = driveInput.trim();
    if (!raw) {
      setDriveHint({ kind: 'warn', text: 'Pega un enlace de carpeta o de foto de Google Drive.' });
      return;
    }

    const id = extractDriveId(raw);
    if (!id) {
      setDriveHint({
        kind: 'error',
        text: 'No reconozco ese enlace de Google Drive. Copia el enlace compartido desde Google Drive.',
      });
      return;
    }

    if (isDriveFolderUrl(raw)) {
      // Check if this Drive folder already has a published gallery in D1
      if (!editingSlug) {
        const existing = await findGalleryByDriveFolder(id);
        if (existing.exists && existing.slug) {
          setExistingDialogError(null);
          setExistingDialog({
            slug: existing.slug,
            title: existing.title,
            folderId: id,
          });
          return;
        }
      }

      if (!driveApiKey.trim()) {
        setShowKeyBox(true);
        setDriveHint({
          kind: 'warn',
          text: 'Para leer automáticamente todas las fotos de una carpeta pública de Google Drive desde el navegador, pega tu API Key de Google Drive abajo y pulsa Cargar de nuevo.',
        });
        return;
      }

      setBusy(true);
      setDriveHint({ kind: 'info', text: 'Leyendo carpeta de Google Drive...' });
      try {
        const fetched = await fetchPublicDriveFolderPhotos(id, driveApiKey);
        if (fetched.length === 0) {
          setDriveHint({
            kind: 'warn',
            text: 'No se encontraron imágenes en esa carpeta. Comprueba que sea pública ("Cualquier persona con el enlace") y contenga fotos.',
          });
        } else {
          setDriveFolderId(id);
          setPhotos((prev) => [...prev, ...fetched]);
          setCoverId((prev) => prev || fetched[0]?.id || '');
          setDriveHint({
            kind: 'info',
            text: `${fetched.length} fotos cargadas desde Google Drive.`,
          });
          notify(`${fetched.length} fotos cargadas`);
        }
      } catch (err) {
        setDriveHint({
          kind: 'error',
          text: err instanceof Error ? err.message : 'No se pudo leer la carpeta de Google Drive.',
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    const photo: GalleryPhoto = {
      id,
      filename: `DRIVE_${id.slice(0, 8)}.jpg`,
      thumb_url: buildDriveThumbUrl(id, 1000),
      download_url: buildDriveDownloadUrl(id),
      width: 1600,
      height: 1067,
      alt: `Foto ${id.slice(0, 8)}`,
    };
    setPhotos((prev) => [...prev, photo]);
    setCoverId((prev) => prev || photo.id);
    setDriveInput('');
    setDriveHint({
      kind: 'info',
      text: 'Foto añadida desde Google Drive. Asegúrate de que esté compartida como "Cualquier persona con el enlace".',
    });
    notify('Foto añadida');
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    setPhotos((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      if (item) next.splice(target, 0, item);
      return next;
    });
  };

  const handleRefreshPhotos = async () => {
    if (!driveFolderId) {
      setDriveHint({
        kind: 'warn',
        text: 'Selecciona primero tu carpeta de Google Drive arriba para poder sincronizar sus fotos.',
      });
      return;
    }

    setBusy(true);
    setDriveHint({ kind: 'info', text: 'Actualizando fotos desde Google Drive...' });
    try {
      let fetched: GalleryPhoto[];
      if (driveToken) {
        fetched = await listDriveFolderImagesWithToken(driveToken, driveFolderId);
      } else if (driveApiKey.trim()) {
        fetched = await fetchPublicDriveFolderPhotos(driveFolderId, driveApiKey);
      } else {
        setDriveHint({
          kind: 'warn',
          text: 'Conecta tu cuenta de Google Drive (o introduce tu API Key manual) para actualizar las fotos desde la carpeta.',
        });
        return;
      }

      setPhotos(fetched);
      setCoverId((prev) => (prev && fetched.some((p) => p.id === prev) ? prev : fetched[0]?.id ?? ''));
      setDriveHint({
        kind: 'info',
        text:
          fetched.length === 0
            ? 'La carpeta de Google Drive ya no contiene imágenes.'
            : `Fotos actualizadas desde Drive (${fetched.length}).`,
      });
      notify(`Sincronizado con Drive (${fetched.length} fotos)`);
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No se pudo actualizar las fotos desde Google Drive.',
      });
    } finally {
      setBusy(false);
    }
  };

  const copyShareUrl = async () => {
    if (!publishedUrl) return;
    try {
      await navigator.clipboard.writeText(publishedUrl);
      notify(isEs ? 'Enlace corto copiado' : 'Short link copied');
    } catch {
      notify(isEs ? 'No se pudo copiar automáticamente' : 'Could not copy automatically');
    }
  };

  const activeHeroOpt = HERO_LAYOUT_OPTIONS.find((opt) => opt.id === heroLayout);
  const activeHeroLabel = activeHeroOpt ? (isEs ? activeHeroOpt.labelEs : activeHeroOpt.label) : isEs ? 'Centro' : 'Center';

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <TopBar activeRoute="studio" providerBadge={editingSlug ? (isEs ? 'EDITANDO' : 'EDITING') : undefined} />

      {isDesktop && updateInfo?.updateAvailable ? (
        <div
          role="status"
          className="border-b border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 sm:px-6"
        >
          <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--ink-strong)]">
              {isEs
                ? `Nueva versión disponible: v${updateInfo.latestVersion} (tienes v${updateInfo.currentVersion}).`
                : `New version available: v${updateInfo.latestVersion} (current v${updateInfo.currentVersion}).`}
            </p>
            <div className="flex items-center gap-2">
              {updateInfo.installerUrl ? (
                <button
                  type="button"
                  disabled={installingUpdate}
                  onClick={async () => {
                    setInstallingUpdate(true);
                    try {
                      const resp = await fetch('/local/update/install', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url: updateInfo.installerUrl }),
                      });
                      if (!resp.ok) {
                        const data = (await resp.json().catch(() => null)) as { error?: string } | null;
                        notify(data?.error || (isEs ? 'No se pudo iniciar la actualización.' : 'Could not start update.'));
                        setInstallingUpdate(false);
                      } else {
                        notify(isEs ? 'Descargando e instalando actualización…' : 'Downloading and installing update…');
                      }
                    } catch {
                      notify(isEs ? 'No se pudo iniciar la actualización.' : 'Could not start update.');
                      setInstallingUpdate(false);
                    }
                  }}
                  className="hud-label cursor-pointer rounded-[3px] border border-[var(--accent)] bg-[var(--accent)] px-3 py-1.5 text-[10px] text-white hover:opacity-90 disabled:opacity-50"
                >
                  {installingUpdate
                    ? isEs
                      ? 'Instalando…'
                      : 'Installing…'
                    : isEs
                      ? 'Actualizar ahora'
                      : 'Update now'}
                </button>
              ) : null}
              <a
                href={updateInfo.releaseUrl || 'https://github.com/javierfr7625-cell/GalleryCraft/releases/latest'}
                target="_blank"
                rel="noopener noreferrer"
                className="hud-label rounded-[3px] border border-[var(--line-strong)] bg-[var(--panel)] px-3 py-1.5 text-[10px] text-[var(--ink-strong)] hover:bg-[var(--panel-2)]"
              >
                {isEs ? 'Ver release' : 'View release'}
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {isDesktop && desktopView === 'home' ? (
        <main className="mx-auto max-w-[1160px] space-y-6 px-4 py-8 sm:px-6 sm:py-10">
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-6">
            <div>
              <p className="hud-label text-[var(--accent-ink)]">
                {isEs ? 'MENÚ PRINCIPAL · DESKTOP' : 'DESKTOP HOME · LOCAL VAULT'}
              </p>
              <h1 className="font-display mt-1.5 text-3xl text-[var(--ink-strong)] sm:text-4xl">
                {isEs ? 'Tus galerías' : 'Your galleries'}
              </h1>
              <p className="mt-1.5 text-sm text-[var(--muted)]">
                {isEs
                  ? 'Edita en 1 clic con tus contraseñas guardadas o crea una galería nueva desde tu nube.'
                  : '1-click Quick Edit with your saved passwords, or create a new gallery from your cloud.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recentGalleries.length > 0 ? (
                <button
                  type="button"
                  disabled={checkingLinks || busy}
                  onClick={() => void handleCheckGalleryLinks()}
                  className="hud-label flex h-[38px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3.5 text-[10px] text-[var(--ink)] hover:border-[var(--line-strong)] disabled:opacity-50"
                >
                  <RefreshCw size={12} className={checkingLinks ? 'animate-spin' : ''} aria-hidden="true" />
                  {checkingLinks
                    ? isEs
                      ? 'Comprobando...'
                      : 'Checking...'
                    : isEs
                      ? 'Comprobar enlaces'
                      : 'Check links'}
                </button>
              ) : null}

              {recentGalleries.some(
                (g) => (healthMap[g.slug] === 'deleted' || healthMap[g.slug] === 'unreachable') && vaultPasswords[g.slug]
              ) ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCleanBrokenFromHome()}
                  className="hud-label flex h-[38px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--danger)]/60 bg-[var(--danger)]/15 px-3.5 text-[10px] text-[var(--danger)] hover:bg-[var(--danger)]/25 disabled:opacity-50"
                >
                  <Trash2 size={12} aria-hidden="true" />
                  {isEs ? 'Limpiar rotas' : 'Clean broken'}
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setShowUnlock((v) => !v);
                  setUnlockError(null);
                }}
                className={`hud-label flex h-[38px] cursor-pointer items-center gap-1.5 rounded-[3px] border px-3.5 text-[10px] transition-colors ${
                  showUnlock
                    ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--accent-ink)]'
                    : 'border-[var(--line-strong)] bg-[var(--controls)] text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]'
                }`}
              >
                <Pencil size={12} />
                {isEs ? 'Importar existente' : 'Import existing'}
              </button>

              <button
                type="button"
                onClick={handleStartNewGallery}
                className="hud-label flex h-[38px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[10px] text-[var(--invert-fg)] hover:opacity-90"
              >
                + {isEs ? 'Nueva galería' : 'New gallery'}
              </button>
            </div>
          </header>

          {driveHint ? (
            <div
              className={`rounded-[3px] border px-4 py-2.5 text-xs ${
                driveHint.kind === 'error'
                  ? 'border-[var(--danger)]/50 bg-[var(--danger)]/10 text-[var(--danger)]'
                  : driveHint.kind === 'warn'
                    ? 'border-[var(--warn)]/40 bg-[var(--warn)]/10 text-[var(--warn)]'
                    : 'border-[var(--accent)]/40 bg-[var(--wash-selected)] text-[var(--ink-strong)]'
              }`}
            >
              {driveHint.text}
            </div>
          ) : null}

          {showUnlock ? (
            <section className="border border-[var(--accent)]/50 bg-[var(--panel)] p-5 sm:p-6">
              <div className="mb-3 flex items-center gap-2">
                <Lock size={15} className="text-[var(--accent-ink)]" aria-hidden="true" />
                <h2 className="font-display text-lg text-[var(--ink-strong)]">
                  {isEs ? 'Importar o desbloquear galería' : 'Import or unlock existing gallery'}
                </h2>
              </div>
              <p className="mb-4 text-xs text-[var(--muted)]">
                {isEs
                  ? 'Pega el enlace y la contraseña una sola vez: quedará guardada en tu PC para edición rápida.'
                  : 'Paste the gallery link and password once — it will be saved on your PC for 1-click Quick Edit.'}
              </p>

              <form onSubmit={(e) => void handleUnlock(e)} autoComplete="off" className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <input
                  type="text"
                  name="gallery-lookup-slug"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  value={unlockInput}
                  onChange={(e) => setUnlockInput(e.target.value)}
                  placeholder={isEs ? 'https://gallerycraft.pages.dev/g/mi-boda o alias' : 'https://gallerycraft.pages.dev/g/my-wedding or slug'}
                  className="rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-5"
                />
                <input
                  type="text"
                  name="gallery-lookup-pin"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder={isEs ? 'Contraseña de edición' : 'Edit password'}
                  className="gc-masked-input rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-4"
                />
                <button
                  type="submit"
                  disabled={unlocking}
                  className="hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] disabled:opacity-50 sm:col-span-3"
                >
                  {unlocking ? (isEs ? 'Abriendo...' : 'Opening...') : isEs ? 'Guardar y editar' : 'Save & open'}
                </button>
              </form>

              {unlockError ? (
                <p role="alert" className="mt-3 border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                  {unlockError}
                </p>
              ) : null}
            </section>
          ) : null}

          {recentGalleries.length === 0 ? (
            <section className="border border-[var(--line)] bg-[var(--panel)] p-10 text-center">
              <p className="hud-label text-[var(--accent-ink)]">
                {isEs ? 'Sin galerías guardadas todavía' : 'No saved galleries yet'}
              </p>
              <h2 className="font-display mt-2 text-2xl text-[var(--ink-strong)]">
                {isEs ? 'Crea tu primera galería desde Drive' : 'Create your first gallery from Drive'}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted)]">
                {isEs
                  ? 'Conecta tu cuenta de Google Drive, elige una carpeta y comparte un enlace corto sin cuentas para tus clientes.'
                  : 'Connect your Google Drive account, pick a folder, and share a short link with zero client logins.'}
              </p>
              <button
                type="button"
                onClick={handleStartNewGallery}
                className="hud-label mt-6 inline-flex h-[40px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-6 text-[10px] text-[var(--invert-fg)] hover:opacity-90"
              >
                {isEs ? 'Crear galería' : 'Create gallery'}
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </section>
          ) : (
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recentGalleries.map((item) => {
                const hasSavedPassword = Boolean(vaultPasswords[item.slug]);
                const health = healthMap[item.slug];
                const coverSrc = item.coverUrl || coverUrlMap[item.slug];
                return (
                  <article
                    key={item.slug}
                    className={`flex flex-col justify-between overflow-hidden border bg-[var(--panel)] transition-colors ${
                      health === 'deleted' || health === 'unreachable'
                        ? 'border-[var(--danger)]/60'
                        : health === 'private'
                          ? 'border-[var(--warn)]/60'
                          : 'border-[var(--line)] hover:border-[var(--line-strong)]'
                    }`}
                  >
                    <div>
                      <div className="aspect-[16/9] w-full overflow-hidden border-b border-[var(--line)] bg-[var(--sunken)]">
                        {coverSrc ? (
                          <DriveImage
                            src={coverSrc}
                            alt={item.title}
                            preferredSize={800}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Images size={22} className="text-[var(--faint)]" aria-hidden="true" />
                          </div>
                        )}
                      </div>

                      <div className="p-5 pb-4">
                        <div className="flex items-start justify-between gap-2">
                        <h2 className="truncate font-display text-lg text-[var(--ink-strong)]">{item.title}</h2>
                        <div className="flex shrink-0 items-center gap-1">
                          {health === 'deleted' ? (
                            <span className="hud-label rounded-[3px] border border-[var(--danger)]/50 bg-[var(--danger)]/15 px-1.5 py-0.5 text-[9px] text-[var(--danger)]">
                              {isEs ? 'ELIMINADA' : 'DELETED'}
                            </span>
                          ) : health === 'private' ? (
                            <span className="hud-label rounded-[3px] border border-[var(--warn)]/50 bg-[var(--warn)]/15 px-1.5 py-0.5 text-[9px] text-[var(--warn)]">
                              {isEs ? 'PRIVADA' : 'PRIVATE'}
                            </span>
                          ) : health === 'unreachable' ? (
                            <span className="hud-label rounded-[3px] border border-[var(--danger)]/50 bg-[var(--danger)]/15 px-1.5 py-0.5 text-[9px] text-[var(--danger)]">
                              {isEs ? 'ROTA' : 'BROKEN'}
                            </span>
                          ) : health === 'ok' ? (
                            <span className="hud-label rounded-[3px] border border-[var(--ok)]/40 bg-[var(--ok)]/10 px-1.5 py-0.5 text-[9px] text-[var(--ok)]">
                              OK
                            </span>
                          ) : null}
                          {hasSavedPassword ? (
                            <span className="hud-label rounded-[3px] border border-[var(--accent)]/40 bg-[var(--wash-selected)] px-1.5 py-0.5 text-[9px] text-[var(--accent-ink)]">
                              {isEs ? 'CLAVE GUARDADA' : 'SAVED KEY'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <p className="hud-label mt-1.5 truncate text-[10px] text-[var(--faint)]">
                        /g/{item.slug} · {item.photoCount} {isEs ? 'fotos' : 'photos'} · {item.date}
                      </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] px-5 py-3">
                      {health === 'private' && driveToken && item.driveFolderId ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleMakePublicFromHome(item)}
                          className="hud-label flex h-[32px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--warn)] bg-[var(--warn)]/20 px-3 text-[10px] text-[var(--warn)] hover:bg-[var(--warn)]/30 disabled:opacity-50"
                        >
                          {isEs ? 'Hacer pública' : 'Make public'}
                        </button>
                      ) : (health === 'deleted' || health === 'unreachable') && hasSavedPassword ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteFromHome(item)}
                          className="hud-label flex h-[32px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--danger)]/60 bg-[var(--danger)]/15 px-3 text-[10px] text-[var(--danger)] hover:bg-[var(--danger)]/25 disabled:opacity-50"
                        >
                          <Trash2 size={11} aria-hidden="true" />
                          {isEs ? 'Eliminar' : 'Delete'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickEdit(item.slug)}
                          className="hud-label flex h-[32px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--accent)] bg-[var(--accent)] px-3 text-[10px] text-white hover:opacity-95 disabled:opacity-50"
                        >
                          <Pencil size={11} aria-hidden="true" />
                          {hasSavedPassword
                            ? isEs
                              ? 'Edición rápida'
                              : 'Quick Edit'
                            : isEs
                              ? 'Editar'
                              : 'Edit'}
                        </button>
                      )}

                      <a
                        href={toPublicGalleryUrl(item.url, isDesktop)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hud-label flex h-[32px] items-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2.5 text-[10px] text-[var(--ink)] no-underline hover:border-[var(--line-strong)]"
                      >
                        {isEs ? 'Ver' : 'Open'}
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard
                            .writeText(toPublicGalleryUrl(item.url, isDesktop))
                            .then(() => notify(isEs ? 'Enlace copiado' : 'Link copied'))
                            .catch(() => {});
                        }}
                        aria-label={isEs ? 'Copiar enlace' : 'Copy link'}
                        title={isEs ? 'Copiar enlace' : 'Copy link'}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
                      >
                        <Copy size={12} aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => forgetRecent(item.slug)}
                        aria-label={`${isEs ? 'Quitar' : 'Remove'} ${item.title}`}
                        title={isEs ? 'Quitar de la lista (no borra la galería)' : 'Remove from list (keeps gallery online)'}
                        className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[3px] border border-transparent text-[var(--faint)] hover:text-[var(--danger)]"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </main>
      ) : (
        <>

      {/* Mobile sticky section switcher */}
      <nav
        aria-label={isEs ? 'Secciones de Studio' : 'Studio sections'}
        role="tablist"
        className="sticky top-[56px] z-20 flex items-center border-b border-[var(--line)] bg-[var(--panel)]/95 backdrop-blur-md lg:hidden"
      >
        {(
          [
            { id: 'media', label: `${isEs ? 'Fotos' : 'Photos'} (${photos.length})`, icon: Images },
            { id: 'design', label: isEs ? 'Diseño' : 'Design', icon: SlidersHorizontal },
            { id: 'publish', label: editingSlug ? (isEs ? 'Guardar' : 'Save') : isEs ? 'Publicar' : 'Publish', icon: Send },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveTab(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`hud-label flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 py-3 text-[10px] transition-colors ${
                isActive
                  ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                  : 'border-transparent text-[var(--muted)] hover:text-[var(--ink-strong)]'
              }`}
            >
              <Icon size={13} aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      <div className="mx-auto flex w-full max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop sticky left sidebar */}
        <aside className="hidden w-[256px] shrink-0 border-r border-[var(--line)] bg-[var(--panel)] lg:sticky lg:top-[56px] lg:flex lg:h-[calc(100dvh-56px)] lg:flex-col lg:justify-between">
          <div className="flex flex-col">
            {isDesktop ? (
              <div className="border-b border-[var(--line)] px-3 py-3">
                <button
                  type="button"
                  onClick={() => setDesktopView('home')}
                  className="hud-label flex h-[32px] w-full cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[10px] text-[var(--ink)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
                >
                  <ArrowLeft size={12} aria-hidden="true" />
                  {isEs ? 'Menú principal' : 'Home / Galleries'}
                </button>
              </div>
            ) : null}

            <div className="border-b border-[var(--line)] px-5 py-5">
              <p className="hud-label text-[10px] text-[var(--accent-ink)]">
                {editingSlug ? `${isEs ? 'Editando' : 'Editing'} /g/${editingSlug}` : 'Studio'}
              </p>
              <p className="font-display mt-1 truncate text-lg text-[var(--ink-strong)]">
                {title.trim() || (isEs ? 'Mi Galería' : 'My Gallery')}
              </p>
              <p className="hud-label mt-1 text-[10px] text-[var(--faint)]">
                {photos.length} {isEs ? (photos.length === 1 ? 'foto' : 'fotos') : photos.length === 1 ? 'photo' : 'photos'} · {isEs ? 'Portada' : 'Cover'} {activeHeroLabel}
              </p>
            </div>

            <nav aria-label={isEs ? 'Ajustes de la galería' : 'Gallery settings'} role="tablist" className="flex flex-col p-3 gap-1">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'media'}
                onClick={() => setActiveTab('media')}
                className={`flex cursor-pointer items-center justify-between rounded-[3px] border px-3 py-2.5 text-left transition-colors ${
                  activeTab === 'media'
                    ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                    : 'border-transparent text-[var(--muted)] hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]'
                }`}
              >
                <span className="flex items-center gap-2.5 text-xs font-medium">
                  <Images size={15} className={activeTab === 'media' ? 'text-[var(--accent-ink)]' : ''} aria-hidden="true" />
                  {isEs ? 'Fotos y fuente' : 'Photos & source'}
                </span>
                <span className="hud-label text-[10px] text-[var(--faint)]">{photos.length}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'design'}
                onClick={() => setActiveTab('design')}
                className={`flex cursor-pointer items-center justify-between rounded-[3px] border px-3 py-2.5 text-left transition-colors ${
                  activeTab === 'design'
                    ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                    : 'border-transparent text-[var(--muted)] hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]'
                }`}
              >
                <span className="flex items-center gap-2.5 text-xs font-medium">
                  <SlidersHorizontal size={15} className={activeTab === 'design' ? 'text-[var(--accent-ink)]' : ''} aria-hidden="true" />
                  {isEs ? 'Títulos y portada' : 'Titles & cover'}
                </span>
                <span className="hud-label text-[9px] text-[var(--faint)]">{activeHeroLabel}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'publish'}
                onClick={() => setActiveTab('publish')}
                className={`flex cursor-pointer items-center justify-between rounded-[3px] border px-3 py-2.5 text-left transition-colors ${
                  activeTab === 'publish'
                    ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                    : 'border-transparent text-[var(--muted)] hover:bg-[var(--wash-hover)] hover:text-[var(--ink-strong)]'
                }`}
              >
                <span className="flex items-center gap-2.5 text-xs font-medium">
                  <Send size={15} className={activeTab === 'publish' ? 'text-[var(--accent-ink)]' : ''} aria-hidden="true" />
                  {editingSlug ? (isEs ? 'Guardar cambios' : 'Save changes') : isEs ? 'Publicar' : 'Publish'}
                </span>
                {publishedUrl ? (
                  <span className="h-2 w-2 rounded-full bg-[var(--accent)]" title={isEs ? 'Publicada' : 'Published'} aria-label={isEs ? 'Publicada' : 'Published'} />
                ) : null}
              </button>
            </nav>
          </div>

          <div className="space-y-2 border-t border-[var(--line)] p-4">
            <button
              type="button"
              disabled={photos.length === 0}
              onClick={() => setShowPreview(true)}
              className="hud-label flex h-[36px] w-full cursor-pointer items-center justify-center gap-2 rounded-[3px] border border-[var(--accent)]/60 bg-[var(--wash-selected)] px-4 text-[10px] text-[var(--accent-ink)] hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Eye size={13} aria-hidden="true" />
              {isEs ? 'Vista previa' : 'Live preview'}
            </button>

            {activeTab !== 'publish' ? (
              <button
                type="button"
                onClick={() => setActiveTab('publish')}
                className="hud-label flex h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] hover:opacity-90"
              >
                {editingSlug ? (isEs ? 'Ir a guardar' : 'Go to save') : isEs ? 'Ir a publicar' : 'Go to publish'}
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            ) : null}

            {!editingSlug ? (
              <button
                type="button"
                onClick={() => {
                  setShowUnlock((v) => !v);
                  setUnlockError(null);
                }}
                className={`hud-label flex h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border px-3 text-[10px] transition-colors ${
                  showUnlock
                    ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--accent-ink)]'
                    : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]'
                }`}
              >
                <Pencil size={12} />
                {isEs ? '¿Ya tienes una galería?' : 'Edit existing gallery?'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleExitEdit}
                className="hud-label flex h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[10px] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
              >
                <X size={12} />
                {isEs ? 'Salir de edición' : 'Exit editing'}
              </button>
            )}
          </div>
        </aside>

        <main className="min-w-0 flex-1 space-y-6 px-4 py-6 sm:px-8 sm:py-8">
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
            <div>
              <p className="hud-label text-[var(--accent-ink)]">
                {activeTab === 'media'
                  ? isEs
                    ? '01 · Fotos y fuente'
                    : '01 · Photos & source'
                  : activeTab === 'design'
                    ? isEs
                      ? '02 · Títulos y portada'
                      : '02 · Titles & cover'
                    : editingSlug
                      ? `03 · ${isEs ? 'Editando' : 'Editing'} /g/${editingSlug}`
                      : isEs
                        ? '03 · Publicar y compartir'
                        : '03 · Publish & share'}
              </p>
              <h1 className="font-display mt-1 text-2xl text-[var(--ink-strong)] sm:text-3xl">
                {activeTab === 'media'
                  ? editingSlug
                    ? `${isEs ? 'Fotos de' : 'Photos in'} /g/${editingSlug}`
                    : isEs
                      ? 'Conecta tu carpeta de fotos'
                      : 'Connect your photo folder'
                  : activeTab === 'design'
                    ? isEs
                      ? 'Títulos y diseño de portada'
                      : 'Titles & cover layout'
                    : editingSlug
                      ? isEs
                        ? 'Guardar cambios'
                        : 'Save changes'
                      : isEs
                        ? 'Publica tu galería'
                        : 'Publish your gallery'}
              </h1>
            </div>

            <div className="flex items-center gap-2 lg:hidden">
              {!editingSlug ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowUnlock((v) => !v);
                    setUnlockError(null);
                  }}
                  className={`hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border px-3 text-[10px] transition-colors ${
                    showUnlock
                      ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--accent-ink)]'
                      : 'border-[var(--line-strong)] bg-[var(--controls)] text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]'
                  }`}
                >
                  <Pencil size={12} />
                  {isEs ? '¿Ya tienes una?' : 'Edit existing?'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleExitEdit}
                  className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[10px] text-[var(--muted)]"
                >
                  <X size={12} />
                  {isEs ? 'Salir' : 'Exit'}
                </button>
              )}
            </div>
          </header>

        {/* Unlock existing gallery panel */}
        {showUnlock && !editingSlug ? (
          <section className="border border-[var(--accent)]/50 bg-[var(--panel)] p-5 sm:p-6">
            <div className="mb-3 flex items-center gap-2">
              <Lock size={15} className="text-[var(--accent-ink)]" aria-hidden="true" />
              <h2 className="font-display text-lg text-[var(--ink-strong)]">
                {isEs ? 'Editar galería existente' : 'Edit existing gallery'}
              </h2>
            </div>
            <p className="mb-4 text-xs text-[var(--muted)]">
              {isEs
                ? 'Pega el enlace de tu galería y la contraseña que elegiste al crearla.'
                : 'Paste your gallery link and the edit password you set when creating it.'}
            </p>

            <form onSubmit={(e) => void handleUnlock(e)} autoComplete="off" className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                name="gallery-unlock-slug"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                value={unlockInput}
                onChange={(e) => setUnlockInput(e.target.value)}
                placeholder={isEs ? 'https://gallerycraft.pages.dev/g/mi-boda o alias' : 'https://gallerycraft.pages.dev/g/my-wedding or slug'}
                className="rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-5"
              />
              <input
                type="text"
                name="gallery-unlock-pin"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder={isEs ? 'Contraseña de edición' : 'Edit password'}
                className="gc-masked-input rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-4"
              />
              <button
                type="submit"
                disabled={unlocking}
                className="hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] disabled:opacity-50 sm:col-span-3"
              >
                {unlocking ? (isEs ? 'Abriendo...' : 'Opening...') : isEs ? 'Abrir para editar' : 'Open to edit'}
              </button>
            </form>

            {unlockError ? (
              <p role="alert" className="mt-3 border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {unlockError}
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Recent Galleries (web only — Desktop has its own Home dashboard) */}
        {!isDesktop && activeTab === 'media' && recentGalleries.length > 0 && !editingSlug ? (
          <section className="border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="hud-label text-[var(--ink-strong)]">
                {isDesktop
                  ? isEs
                    ? 'Mis galerías (Desktop)'
                    : 'My Desktop Galleries'
                  : isEs
                    ? 'Galerías recientes'
                    : 'Recent galleries'}{' '}
                ({recentGalleries.length})
              </span>
              <span className="hud-label text-[10px] text-[var(--faint)]">
                {isDesktop
                  ? isEs
                    ? 'Guardadas en tu PC · Edición rápida en 1 clic'
                    : 'Saved on this PC · 1-click Quick Edit'
                  : isEs
                    ? 'Guardadas solo en este navegador'
                    : 'Stored locally in this browser'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recentGalleries.map((item) => {
                const hasSavedPassword = Boolean(vaultPasswords[item.slug]);
                return (
                  <div
                    key={item.slug}
                    className="flex items-center justify-between gap-3 border border-[var(--line)] bg-[var(--sunken)]/60 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--ink-strong)]">{item.title}</p>
                      <p className="hud-label mt-0.5 truncate text-[10px] text-[var(--faint)]">
                        /g/{item.slug} · {item.photoCount} {isEs ? 'fotos' : 'photos'} · {item.date}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${isEs ? 'Ver' : 'View'} ${item.title}`}
                        className="hud-label flex h-[28px] items-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2 text-[10px] text-[var(--ink)] no-underline hover:border-[var(--line-strong)]"
                      >
                        {isEs ? 'Ver' : 'View'}
                      </a>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleQuickEdit(item.slug)}
                        className="hud-label h-[28px] cursor-pointer rounded-[3px] border border-[var(--accent)]/50 bg-[var(--wash-selected)] px-2 text-[10px] text-[var(--accent-ink)] hover:border-[var(--accent)] disabled:opacity-50"
                      >
                        {hasSavedPassword
                          ? isEs
                            ? 'Edición rápida'
                            : 'Quick Edit'
                          : isEs
                            ? 'Editar'
                            : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => forgetRecent(item.slug)}
                        aria-label={`${isEs ? 'Quitar' : 'Remove'} ${item.title}`}
                        title={isEs ? 'Quitar de recientes (no borra la galería)' : 'Remove from recents (keeps gallery online)'}
                        className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[3px] border border-transparent text-[var(--faint)] hover:text-[var(--danger)]"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* STEP 1 — Source Picker & Google Drive */}
        {activeTab === 'media' ? (
        <section className="border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="hud-label flex h-6 w-6 items-center justify-center rounded-[3px] bg-[var(--accent)] text-white">
                1
              </span>
              <h2 className="font-display text-lg text-[var(--ink-strong)]">
                {isEs ? 'Elige tu fuente de fotos' : 'Choose your photo source'}
              </h2>
            </div>

            {source === 'gdrive' ? (
              <button
                type="button"
                onClick={() => setShowKeyBox((v) => !v)}
                className="hud-label flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2.5 text-[10px] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
              >
                <KeyRound size={12} />
                {driveApiKey ? (isEs ? 'API Key activa' : 'API Key active') : isEs ? 'API Key manual' : 'Manual API Key'}
              </button>
            ) : null}
          </div>

          <SourcePicker
            selected={source}
            onSelect={(next) => {
              setSource(next);
              setDriveHint(null);
            }}
          />

          {source === 'gdrive' ? (
            <>
          <div className="mt-5 border border-[var(--badge-warn)]/40 bg-[var(--badge-warn-bg)] px-4 py-3 text-xs leading-relaxed text-[var(--badge-warn)]">
            {isEs ? (
              <>
                <strong>Inicio de sesión con Google pendiente de verificación:</strong> al conectar puede salir la pantalla de aviso de Google (pulsa <em>Configuración avanzada → Ir a GalleryCraft</em> para continuar), o pega el enlace de tu carpeta abajo.
              </>
            ) : (
              <>
                <strong>Google OAuth pending verification:</strong> when signing in, Google may show an unverified-app notice (click <em>Advanced → Go to GalleryCraft</em> to continue), or paste your public folder link below.
              </>
            )}
          </div>

          {/* Google Drive 1-Click OAuth Connect */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[var(--ink-strong)]">
                {driveToken
                  ? isEs
                    ? 'Google Drive conectado'
                    : 'Google Drive connected'
                  : isEs
                    ? 'Conecta tu cuenta de Google Drive'
                    : 'Connect your Google Drive account'}
              </p>
              <p className="text-xs text-[var(--muted)]">
                {driveToken
                  ? isEs
                    ? `${driveFolders.length} carpetas disponibles. Elige una para cargar sus fotos en alta resolución.`
                    : `${driveFolders.length} folders available. Pick one to import high-resolution photos.`
                  : isEs
                    ? 'Sin API Key: inicia sesión con Google y elige tu carpeta directamente.'
                    : 'No API Key needed: sign in with Google and pick your folder directly.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {driveToken ? (
                <button
                  type="button"
                  onClick={() => {
                    clearDriveSession();
                    setDriveToken(null);
                    setDriveFolders([]);
                    setSelectedFolderIsPublic(null);
                    notify(isEs ? 'Sesión de Google Drive cerrada' : 'Signed out of Google Drive');
                  }}
                  className="hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3.5 text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
                >
                  {isEs ? 'Desconectar' : 'Disconnect'}
                </button>
              ) : null}
              <button
                type="button"
                disabled={driveConnecting || busy}
                onClick={() => void handleConnectGoogleDrive()}
                className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
              >
                {driveConnecting
                  ? isEs
                    ? 'Conectando...'
                    : 'Connecting...'
                  : driveToken
                    ? isEs
                      ? 'Actualizar carpetas'
                      : 'Refresh folders'
                    : isEs
                      ? 'Conectar con Google Drive'
                      : 'Connect Google Drive'}
              </button>
            </div>
          </div>

          {/* Connected Drive Folders List */}
          {driveFolders.length > 0 ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="hud-label text-[10px] text-[var(--muted)]">
                  {isEs ? 'TUS CARPETAS DE GOOGLE DRIVE' : 'YOUR GOOGLE DRIVE FOLDERS'} ({filteredDriveFolders.length}/{driveFolders.length})
                </p>
                <input
                  type="search"
                  value={folderFilter}
                  onChange={(e) => setFolderFilter(e.target.value)}
                  placeholder={isEs ? 'Buscar carpeta...' : 'Search folders...'}
                  className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-2.5 py-1.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:w-[220px]"
                />
              </div>

              <div className="grid max-h-[260px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredDriveFolders.map((folder) => {
                  const selected = driveFolderId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSelectDriveFolder(folder)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-[3px] border px-3 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--ink-strong)]'
                          : 'border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FolderOpen size={14} className="shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
                        <span className="truncate text-xs font-medium">{folder.name}</span>
                      </span>
                      <span
                        className={`hud-label shrink-0 rounded-[3px] border px-1.5 py-0.5 text-[9px] ${
                          folder.isPublic
                            ? 'border-[var(--accent)]/40 text-[var(--accent-ink)]'
                            : 'border-[var(--badge-warn)]/40 text-[var(--badge-warn)]'
                        }`}
                      >
                        {folder.isPublic ? (isEs ? 'PÚBLICA' : 'PUBLIC') : isEs ? 'PRIVADA' : 'PRIVATE'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedFolderIsPublic === false && driveFolderId ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--badge-warn)]/50 bg-[var(--badge-warn-bg)] px-3.5 py-3">
                  <p className="text-xs text-[var(--badge-warn)]">
                    {isEs ? (
                      <>
                        <strong>Esta carpeta es privada.</strong> Tus clientes no podrán ver las fotos hasta hacerla pública (Lector).
                      </>
                    ) : (
                      <>
                        <strong>This folder is private.</strong> Clients cannot view photos until you make it public (Viewer).
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={makingPublic}
                    onClick={() => void handleMakeSelectedFolderPublic()}
                    className="hud-label h-[32px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-3.5 text-[10px] text-[var(--invert-fg)] disabled:opacity-50"
                  >
                    {makingPublic ? (isEs ? 'Cambiando...' : 'Updating...') : isEs ? 'Hacer pública ahora' : 'Make public now'}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <details className="mt-4 border-t border-[var(--line)] pt-4">
            <summary className="hud-label cursor-pointer list-none text-[10px] text-[var(--muted)] hover:text-[var(--ink-strong)]">
              {isEs
                ? '¿Prefieres pegar el enlace de una carpeta o foto manualmente?'
                : 'Prefer to paste a folder or photo link manually?'}
            </summary>
            <form onSubmit={handleDriveAdd} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <FolderOpen
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={driveInput}
                  onChange={(e) => {
                    setDriveInput(e.target.value);
                    if (driveHint) setDriveHint(null);
                  }}
                  placeholder={isEs ? 'https://drive.google.com/drive/folders/... o enlace de foto' : 'https://drive.google.com/drive/folders/... or photo link'}
                  className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] py-2.5 pl-9 pr-3 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-5 text-[var(--ink-strong)] hover:bg-[var(--wash-hover)] disabled:opacity-50"
              >
                {busy ? (isEs ? 'Cargando...' : 'Loading...') : isEs ? 'Cargar enlace' : 'Load link'}
              </button>
            </form>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
              {isEs
                ? 'Nota: si pegas un enlace manualmente, la carpeta debe estar en "Cualquier persona con el enlace" (Lector). Si conectas tu cuenta arriba, GalleryCraft lo detecta y lo cambia en 1 clic.'
                : 'Note: when pasting a link manually, set the folder to "Anyone with the link" (Viewer). When signed in above, GalleryCraft detects private folders and switches them in 1 click.'}
            </p>
          </details>
            </>
          ) : source === 'onedrive' ? (
            <form onSubmit={(e) => void handleImportOneDrive(e)} className="mt-5 space-y-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
              <div>
                <p className="text-sm font-medium text-[var(--ink-strong)]">
                  {isEs ? 'Importar carpeta compartida de OneDrive' : 'Import shared OneDrive folder'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {isEs
                    ? 'Pega el enlace público de tu carpeta de OneDrive (1drv.ms/f/... o onedrive.live.com/...).'
                    : 'Paste your public OneDrive folder share link (1drv.ms/f/... or onedrive.live.com/...).'}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={externalUrlInput}
                  onChange={(e) => setExternalUrlInput(e.target.value)}
                  placeholder="https://1drv.ms/f/s!..."
                  className="min-w-0 flex-1 rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? (isEs ? 'Importando...' : 'Importing...') : isEs ? 'Importar OneDrive' : 'Import OneDrive'}
                </button>
              </div>
            </form>
          ) : source === 'dropbox' ? (
            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-[var(--ink-strong)]">
                    {dropboxToken
                      ? isEs
                        ? 'Dropbox conectado'
                        : 'Dropbox connected'
                      : isEs
                        ? 'Conecta tu cuenta de Dropbox'
                        : 'Connect your Dropbox account'}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {dropboxToken
                      ? isEs
                        ? `${dropboxFolders.length} carpetas disponibles. Haz clic en una para importar sus fotos.`
                        : `${dropboxFolders.length} folders available. Click one to import its photos.`
                      : isEs
                        ? 'Inicia sesión con Dropbox y elige cualquier carpeta directamente.'
                        : 'Sign in with Dropbox and pick any photo folder directly.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {dropboxToken ? (
                    <button
                      type="button"
                      onClick={() => {
                        clearDropboxSession();
                        setDropboxToken(null);
                        setDropboxFolders([]);
                        if (isDesktop) {
                          fetch('/local/oauth/dropbox/session', { method: 'DELETE' }).catch(() => {});
                        }
                        notify(isEs ? 'Sesión de Dropbox cerrada' : 'Signed out of Dropbox');
                      }}
                      className="hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3.5 text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
                    >
                      {isEs ? 'Desconectar' : 'Disconnect'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={dropboxConnecting || busy}
                    onClick={() => void handleConnectDropbox()}
                    className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
                  >
                    {dropboxConnecting
                      ? isEs
                        ? 'Conectando...'
                        : 'Connecting...'
                      : dropboxToken
                        ? isEs
                          ? 'Actualizar carpetas'
                          : 'Refresh folders'
                        : isEs
                          ? 'Conectar con Dropbox'
                          : 'Connect Dropbox'}
                  </button>
                </div>
              </div>

              {dropboxFolders.length > 0 ? (
                <div className="grid max-h-[240px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {dropboxFolders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSelectDropboxFolder(folder)}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 py-2.5 text-left text-[var(--ink)] transition-colors hover:border-[var(--line-strong)]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FolderOpen size={14} className="shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
                        <span className="truncate text-xs font-medium">{folder.pathDisplay}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              <details className="border-t border-[var(--line)] pt-3">
                <summary className="hud-label cursor-pointer list-none text-[10px] text-[var(--muted)] hover:text-[var(--ink-strong)]">
                  {isEs ? '¿Prefieres pegar enlaces directos de Dropbox?' : 'Prefer to paste direct Dropbox links?'}
                </summary>
                <form onSubmit={(e) => void handleImportDropbox(e)} className="mt-3 space-y-2.5">
                  <textarea
                    rows={3}
                    value={externalUrlInput}
                    onChange={(e) => setExternalUrlInput(e.target.value)}
                    placeholder="https://www.dropbox.com/scl/fi/.../photo.jpg?rlkey=...&dl=0"
                    className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                  />
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="password"
                      value={dropboxTokenInput}
                      onChange={(e) => setDropboxTokenInput(e.target.value)}
                      placeholder={isEs ? 'Token manual (opcional)' : 'Manual token (optional)'}
                      className="min-w-0 flex-1 rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="hud-label h-[38px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)] hover:bg-[var(--wash-hover)] disabled:opacity-50"
                    >
                      {isEs ? 'Cargar enlaces' : 'Load links'}
                    </button>
                  </div>
                </form>
              </details>
            </div>
          ) : source === 'pcloud' ? (
            <form onSubmit={(e) => void handleImportPcloud(e)} className="mt-5 space-y-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
              <div>
                <p className="text-sm font-medium text-[var(--ink-strong)]">
                  {isEs ? 'Importar carpeta compartida de pCloud' : 'Import shared pCloud folder'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {isEs
                    ? 'Pega el enlace público de tu carpeta de pCloud (u.pcloud.link o e.pcloud.link). No requiere API Key.'
                    : 'Paste your public pCloud folder link (u.pcloud.link or e.pcloud.link). Zero API Key required.'}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={externalUrlInput}
                  onChange={(e) => setExternalUrlInput(e.target.value)}
                  placeholder="https://e.pcloud.link/publink/show?code=..."
                  className="min-w-0 flex-1 rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? (isEs ? 'Importando...' : 'Importing...') : isEs ? 'Importar pCloud' : 'Import pCloud'}
                </button>
              </div>
            </form>
          ) : source === 'webdav' ? (
            <form onSubmit={(e) => void handleImportWebdav(e)} className="mt-5 space-y-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
              <div>
                <p className="text-sm font-medium text-[var(--ink-strong)]">
                  {isEs ? 'Importar carpeta pública de NAS / Nextcloud' : 'Import public NAS / Nextcloud folder'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {isEs
                    ? 'Pega solo el enlace compartido público de tu Nextcloud / ownCloud (ej. https://tu-nas.com/s/...).'
                    : 'Paste only your public Nextcloud / ownCloud share link (e.g. https://your-nas.com/s/...).'}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={externalUrlInput}
                  onChange={(e) => setExternalUrlInput(e.target.value)}
                  placeholder="https://cloud.yourdomain.com/s/AbCdEf123"
                  className="min-w-0 flex-1 rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? (isEs ? 'Importando...' : 'Importing...') : isEs ? 'Importar NAS' : 'Import NAS'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleImportR2(e)} className="mt-5 space-y-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
              <div>
                <p className="text-sm font-medium text-[var(--ink-strong)]">
                  {isEs ? 'Más: Cloudflare R2 / AWS S3 / Backblaze B2 / Wasabi' : 'More: Cloudflare R2 / AWS S3 / Backblaze B2 / Wasabi'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {isEs
                    ? 'Pega la URL pública de cualquier bucket compatible con S3 (con listado XML) o URLs directas de imágenes (una por línea).'
                    : 'Paste the public URL of any S3-compatible bucket (with XML listing) or direct image URLs (one per line).'}
                </p>
              </div>
              <textarea
                rows={3}
                value={externalUrlInput}
                onChange={(e) => setExternalUrlInput(e.target.value)}
                placeholder="https://pub-yourbucket.r2.dev"
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
              />
              <button
                type="submit"
                disabled={busy}
                className="hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
              >
                {busy ? (isEs ? 'Importando...' : 'Importing...') : isEs ? 'Importar R2 / S3' : 'Import R2 / S3'}
              </button>
            </form>
          )}

          {source === 'gdrive' && showKeyBox ? (
            <div className="mt-4 space-y-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
              <label className="block">
                <span className="hud-label mb-1 block text-[10px] text-[var(--accent-ink)]">
                  Google Drive API Key (necesaria solo para listar carpetas enteras · se guarda en tu navegador)
                </span>
                <input
                  type="password"
                  value={driveApiKey}
                  onChange={(e) => handleSaveApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-ui text-xs text-[var(--ink-strong)]"
                />
              </label>

              <div className="space-y-2 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
                <p className="rounded-[3px] border border-[var(--accent)]/35 bg-[var(--wash-selected)] px-3 py-2 text-xs text-[var(--ink-strong)]">
                  {isEs ? (
                    <>
                      <strong>Nota:</strong> si inicias sesión arriba con <strong>Conectar con Google Drive</strong>, <strong>no hace falta hacer nada de esto</strong>. Solo es necesario si pegas enlaces manualmente sin iniciar sesión.
                    </>
                  ) : (
                    <>
                      <strong>Note:</strong> if you sign in above with <strong>Connect Google Drive</strong>, <strong>you can skip all of this</strong>. It is only needed when pasting folder links manually without signing in.
                    </>
                  )}
                </p>
                <p className="hud-label text-[10px] text-[var(--ink)]">
                  {isEs ? 'Cómo conseguir tu API Key gratis (1 minuto):' : 'How to get a free API Key (1 minute):'}
                </p>
                <ol className="list-decimal space-y-1 pl-4 leading-relaxed">
                  <li>
                    Abre{' '}
                    <a
                      href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent-ink)] underline underline-offset-2 hover:text-[var(--ink-strong)]"
                    >
                      Google Drive API en Google Cloud
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>{' '}
                    y pulsa <strong>Habilitar</strong>.
                  </li>
                  <li>
                    Ve a{' '}
                    <a
                      href="https://console.cloud.google.com/apis/credentials"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--accent-ink)] underline underline-offset-2 hover:text-[var(--ink-strong)]"
                    >
                      Credenciales de Google Cloud
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>
                    , pulsa arriba <strong>+ Crear credenciales → Clave de API</strong> <em>(no uses &quot;Datos de los usuarios&quot;, eso es para OAuth en Desktop)</em>.
                  </li>
                  <li>Copia la clave (empieza por <code>AIzaSy...</code>) y pégala arriba.</li>
                </ol>
              </div>
            </div>
          ) : null}

          {driveHint ? (
            <p
              role="status"
              className={`mt-4 border px-3 py-2.5 text-xs leading-snug ${
                driveHint.kind === 'error'
                  ? 'border-[var(--danger)]/40 bg-[var(--danger)]/10 text-[var(--danger)]'
                  : driveHint.kind === 'warn'
                    ? 'border-[var(--badge-warn)]/40 bg-[var(--badge-warn-bg)] text-[var(--badge-warn)]'
                    : 'border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent-ink)]'
              }`}
            >
              {driveHint.text}
            </p>
          ) : null}

          {photos.length > 0 ? (
            <div className="mt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="hud-label block text-[var(--muted)]">
                    {photos.length}{' '}
                    {isEs
                      ? photos.length === 1
                        ? 'FOTO CARGADA'
                        : 'FOTOS CARGADAS'
                      : photos.length === 1
                        ? 'PHOTO LOADED'
                        : 'PHOTOS LOADED'}{' '}
                    · {isEs ? 'PULSA ★ PARA PORTADA' : 'CLICK ★ FOR COVER'}
                  </span>
                  <p className="text-[11px] text-[var(--faint)]">
                    {isEs ? (
                      <>
                        Para añadir o quitar fotos, hazlo en Google Drive y pulsa <strong>Actualizar fotos</strong>.
                      </>
                    ) : (
                      <>
                        To add or remove photos, edit your Google Drive folder and click <strong>Refresh photos</strong>.
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRefreshPhotos()}
                  className="hud-label flex h-[32px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-3 text-[10px] text-[var(--ink-strong)] hover:bg-[var(--wash-hover)] disabled:opacity-50"
                >
                  <RefreshCw size={12} className={busy ? 'animate-spin' : ''} aria-hidden="true" />
                  {busy ? (isEs ? 'Actualizando...' : 'Refreshing...') : isEs ? 'Actualizar fotos' : 'Refresh photos'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {photos.map((photo, idx) => {
                  const isCover = (coverId || photos[0]?.id) === photo.id;
                  return (
                    <div
                      key={photo.id}
                      className={`overflow-hidden border bg-[var(--sunken)] ${
                        isCover ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--line)]'
                      }`}
                    >
                      <div className="relative aspect-square overflow-hidden bg-[var(--sunken)]">
                        <DriveImage
                          src={photo.thumb_url}
                          photoId={photo.id}
                          alt={photo.filename}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        {isCover ? (
                          <span className="hud-label absolute left-1.5 top-1.5 rounded-[3px] bg-[var(--accent)] px-1.5 py-0.5 text-[10px] text-white">
                            {isEs ? 'Portada' : 'Cover'}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center justify-between gap-1 border-t border-[var(--line)] bg-[var(--panel)] px-2 py-1.5">
                        <button
                          type="button"
                          onClick={() => setCoverId(photo.id)}
                          aria-label={`${isEs ? 'Usar' : 'Use'} ${photo.filename} ${isEs ? 'como portada' : 'as cover'}`}
                          title={isEs ? 'Usar como portada' : 'Set as cover'}
                          className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border ${
                            isCover
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                              : 'border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:text-[var(--ink-strong)]'
                          }`}
                        >
                          <Star size={11} fill={isCover ? 'currentColor' : 'none'} />
                        </button>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, -1)}
                            disabled={idx === 0}
                            aria-label={isEs ? 'Mover antes' : 'Move earlier'}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] disabled:opacity-30"
                          >
                            <ArrowLeft size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, 1)}
                            disabled={idx === photos.length - 1}
                            aria-label={isEs ? 'Mover después' : 'Move later'}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] disabled:opacity-30"
                          >
                            <ArrowRight size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] pt-4">
            <button
              type="button"
              onClick={() => {
                setActiveTab('design');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hud-label flex h-[38px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90"
            >
              {isEs ? 'Siguiente: Títulos y portada' : 'Next: Titles & cover'}
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </section>
        ) : null}

        {/* STEP 2 — Title & Date */}
        {activeTab === 'design' ? (
        <section className="border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="hud-label flex h-6 w-6 items-center justify-center rounded-[3px] bg-[var(--accent)] text-white">
              2
            </span>
            <h2 className="font-display text-lg text-[var(--ink-strong)]">
              {isEs ? 'Ponle título y portada' : 'Title & cover layout'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="hud-label mb-1 block text-[var(--muted)]">
                {isEs ? 'Nombre de la galería' : 'Gallery title'}
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isEs ? 'Ej. Boda Valeria & Mateo' : 'e.g. Valeria & Mateo Wedding'}
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-sm text-[var(--ink-strong)]"
              />
            </label>
            <label className="block">
              <span className="hud-label mb-1 block text-[var(--muted)]">{isEs ? 'Fecha' : 'Date'}</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)]"
              />
            </label>
            <label className="block sm:col-span-3">
              <span className="hud-label mb-1 block text-[var(--muted)]">
                {isEs ? 'Fotógrafo o estudio (opcional)' : 'Photographer or studio (optional)'}
              </span>
              <input
                type="text"
                value={photographer}
                onChange={(e) => setPhotographer(e.target.value)}
                placeholder={isEs ? 'Ej. Estudio Norte' : 'e.g. North Studio'}
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-sm text-[var(--ink-strong)]"
              />
            </label>
          </div>

          <div className="mt-5 border-t border-[var(--line)] pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="hud-label text-[var(--ink-strong)]">
                {isEs ? 'Diseño de portada' : 'Cover layout'}
              </span>
              <span className="hud-label text-[10px] text-[var(--faint)]">
                {isEs ? 'Usa la foto marcada con ★' : 'Uses the ★ cover photo'}
              </span>
            </div>
            <HeroLayoutPicker
              value={heroLayout}
              coverUrl={(photos.find((p) => p.id === coverId) ?? photos[0])?.thumb_url}
              coverId={(photos.find((p) => p.id === coverId) ?? photos[0])?.id}
              onChange={setHeroLayout}
            />
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
            <button
              type="button"
              onClick={() => {
                setActiveTab('media');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hud-label flex h-[36px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-4 text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
            >
              <ArrowLeft size={13} aria-hidden="true" />
              {isEs ? 'Fotos' : 'Photos'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('publish');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hud-label flex h-[38px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90"
            >
              {isEs ? 'Siguiente: Publicar' : 'Next: Publish'}
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </section>
        ) : null}

        {/* STEP 3 — Publish / Save with Password */}
        {activeTab === 'publish' ? (
        <section className="border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="hud-label flex h-6 w-6 items-center justify-center rounded-[3px] bg-[var(--accent)] text-white">
              3
            </span>
            <h2 className="font-display text-lg text-[var(--ink-strong)]">
              {editingSlug ? (isEs ? 'Guardar cambios' : 'Save changes') : isEs ? 'Publica y comparte' : 'Publish & share'}
            </h2>
          </div>

          <p className="mb-4 text-xs leading-relaxed text-[var(--muted)]">
            {editingSlug ? (
              isEs ? (
                <>
                  Estás editando <strong>/g/{editingSlug}</strong>. El enlace de tus clientes no cambia.
                </>
              ) : (
                <>
                  You are editing <strong>/g/{editingSlug}</strong>. Your client link stays the same.
                </>
              )
            ) : isEs ? (
              <>
                Asigna una <strong>contraseña de edición</strong> (guardada cifrada con hash PBKDF2-SHA256) para poder editar o borrar tu galería desde cualquier sitio. Tus clientes siguen abriéndola <strong>sin contraseña y sin API Key</strong>.
              </>
            ) : (
              <>
                Set an <strong>edit password</strong> (hashed with PBKDF2-SHA256) so you can edit or delete your gallery from anywhere. Your clients still open it <strong>without any password or API Key</strong>.
              </>
            )}
          </p>

          <div className="space-y-4">
            {/* Optional Client Access Lock (distinct from photographer edit password) */}
            <div className="space-y-3 rounded-[3px] border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Lock size={15} className="mt-0.5 shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-medium text-[var(--ink-strong)]">
                      {isEs
                        ? 'Candado con PIN para clientes (opcional)'
                        : 'Client PIN lock (optional)'}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--muted)]">
                      {isEs ? (
                        <>
                          Pon un <strong>PIN</strong> para que tus clientes tengan que escribirlo al abrir el enlace.{' '}
                          <strong>No es lo mismo que tu contraseña de edición</strong> (la de abajo es solo para ti, para editar o borrar la galería).
                        </>
                      ) : (
                        <>
                          Set a <strong>PIN</strong> that clients must enter to view the gallery.{' '}
                          <strong>This is different from your edit password</strong> (the one below is only for you to edit or delete the gallery).
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <label className="hud-label inline-flex shrink-0 cursor-pointer items-center gap-2 text-[10px] text-[var(--ink-strong)]">
                  <input
                    type="checkbox"
                    checked={clientLockEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setClientLockEnabled(next);
                      if (!next) setClientPassword('');
                    }}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span>
                    {clientLockEnabled
                      ? isEs
                        ? 'Activado'
                        : 'Enabled'
                      : isEs
                        ? 'Desactivado'
                        : 'Off'}
                  </span>
                </label>
              </div>

              {clientLockEnabled ? (
                <input
                  type="text"
                  name="gallery-client-password"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  value={clientPassword}
                  onChange={(e) => setClientPassword(e.target.value)}
                  placeholder={
                    hasExistingClientLock
                      ? isEs
                        ? 'Ya tiene PIN (escribe uno nuevo para cambiarlo)'
                        : 'PIN active (enter a new one to change it)'
                      : isEs
                        ? 'PIN para tus clientes (mín. 4 caracteres)'
                        : 'PIN for your clients (min. 4 chars)'
                  }
                  className="gc-masked-input w-full rounded-[3px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                />
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              {!editingSlug ? (
                <input
                  type="text"
                  name="gallery-custom-slug"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value)}
                  placeholder={isEs ? 'Alias opcional (ej. boda-valeria)' : 'Optional slug (e.g. valeria-wedding)'}
                  className="rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-4"
                />
              ) : null}

              <div className={editingSlug ? 'sm:col-span-8' : 'sm:col-span-5'}>
                <input
                  type="text"
                  name="gallery-edit-pin"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder={isEs ? 'Contraseña de edición (mín. 4 caracteres)' : 'Edit password (min. 4 chars)'}
                  className="gc-masked-input w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                />
              </div>

              <button
                type="button"
                onClick={() => void handlePublishOrSave()}
                disabled={publishing || photos.length === 0}
                className={`hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-45 ${
                  editingSlug ? 'sm:col-span-4' : 'sm:col-span-3'
                }`}
              >
                {publishing
                  ? isEs
                    ? 'Guardando...'
                    : 'Saving...'
                  : editingSlug
                    ? isEs
                      ? 'Guardar cambios'
                      : 'Save changes'
                    : isEs
                      ? 'Publicar'
                      : 'Publish'}
              </button>
            </div>

            {publishError ? (
              <p
                role="alert"
                className="border border-[var(--badge-warn)]/40 bg-[var(--badge-warn-bg)] px-3 py-2.5 text-xs leading-snug text-[var(--badge-warn)]"
              >
                {publishError}
              </p>
            ) : null}

            {publishedUrl ? (
              <div className="space-y-3 border border-[var(--accent)]/40 bg-[var(--sunken)] p-4">
                <p className="hud-label text-[10px] text-[var(--accent-ink)]">
                  {isEs
                    ? 'Enlace público para tu cliente (sin API Key ni contraseña)'
                    : 'Public client link (no API Key or password required)'}
                </p>
                <p className="break-all font-mono-ui text-sm text-[var(--ink-strong)]">
                  {toPublicGalleryUrl(publishedUrl, isDesktop)}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={toPublicGalleryUrl(publishedUrl, isDesktop)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hud-label flex h-[36px] items-center gap-2 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)] no-underline hover:bg-[var(--wash-hover)]"
                  >
                    <ExternalLink size={14} />
                    {isEs ? 'Abrir galería' : 'Open gallery'}
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        .writeText(toPublicGalleryUrl(publishedUrl, isDesktop))
                        .then(() => notify(isEs ? 'Enlace copiado' : 'Link copied'))
                        .catch(() => {});
                    }}
                    className="hud-label flex h-[36px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]"
                  >
                    <Copy size={14} />
                    {isEs ? 'Copiar enlace' : 'Copy link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = buildWhatsAppGalleryMessage(manifest, toPublicGalleryUrl(publishedUrl, isDesktop));
                      window.open(buildWhatsAppLink(msg), '_blank', 'noopener,noreferrer');
                    }}
                    className="hud-label flex h-[36px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-white hover:opacity-95"
                  >
                    <MessageCircle size={14} />
                    {isEs ? 'Enviar por WhatsApp' : 'Share on WhatsApp'}
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
              {editingSlug ? (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[var(--danger)]">
                      {isEs ? `¿Seguro que quieres borrar /g/${editingSlug}?` : `Delete /g/${editingSlug} permanently?`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={publishing}
                      className="hud-label h-[32px] cursor-pointer rounded-[3px] border border-[var(--danger)] bg-[var(--danger-fill)] px-3 text-white"
                    >
                      {isEs ? 'Confirmar borrar' : 'Confirm delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="hud-label h-[32px] cursor-pointer rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)]"
                    >
                      {isEs ? 'Cancelar' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--danger)]/40 bg-transparent px-3 text-[var(--danger)] hover:bg-[var(--danger)]/10"
                  >
                    <Trash2 size={13} />
                    {isEs ? 'Eliminar galería' : 'Delete gallery'}
                  </button>
                )
              ) : (
                <span className="text-xs text-[var(--faint)]">
                  {isEs
                    ? 'Guarda tu contraseña — es la llave para editar o borrar esta galería.'
                    : 'Save your password — it is the key to edit or delete this gallery later.'}
                </span>
              )}
            </div>
          </div>
        </section>
        ) : null}
      </main>
      </div>
        </>
      )}

      {showPreview ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEs ? 'Vista previa de la galería' : 'Live gallery preview'}
          className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)] text-[var(--ink)]"
        >
          <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--panel)]/95 px-4 py-3 backdrop-blur-md sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="hud-label rounded-[3px] border border-[var(--accent)]/50 bg-[var(--wash-selected)] px-2 py-0.5 text-[9px] text-[var(--accent-ink)]">
                {isEs ? 'VISTA PREVIA' : 'LIVE PREVIEW'}
              </span>
              <span className="truncate text-sm font-medium text-[var(--ink-strong)]">{manifest.title}</span>
              <span className="hud-label hidden text-[10px] text-[var(--faint)] sm:inline">
                {photos.length} {isEs ? 'fotos' : 'photos'} · {resolveHeroLayout(heroLayout)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="hud-label flex h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[10px] text-[var(--invert-fg)] hover:opacity-90"
            >
              <X size={13} aria-hidden="true" />
              {isEs ? 'Volver al editor' : 'Back to editor'}
            </button>
          </div>

          <GalleryHero
            manifest={manifest}
            coverPhoto={photos.find((p) => p.id === (coverId || photos[0]?.id)) ?? photos[0] ?? null}
            photoCount={photos.length}
            onViewGallery={() => {
              document.getElementById('studio-preview-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />

          <section id="studio-preview-grid" className="w-full px-1 py-1.5 pb-16 sm:px-1.5">
            <div className="columns-2 gap-1 sm:gap-1.5 lg:columns-4">
              {photos.map((photo) => (
                <GalleryTile
                  key={photo.id}
                  photo={photo}
                  isFavorite={false}
                  variant="masonry"
                  onOpen={() => {}}
                  onToggleFavorite={() => {}}
                  onDownload={() => {}}
                />
              ))}
            </div>
          </section>
        </div>
      ) : null}

      <UnlockDialog
        open={existingDialog !== null}
        slug={existingDialog?.slug ?? ''}
        title={existingDialog?.title}
        loading={existingDialogLoading}
        error={existingDialogError}
        onSubmit={(pwd) => void handleUnlockExistingFolder(pwd)}
        onClose={() => {
          setExistingDialog(null);
          setExistingDialogError(null);
        }}
      />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 border border-[var(--line-strong)] bg-[var(--panel)] px-4 py-2.5 shadow-[var(--shadow-overlay)]"
        >
          <Check size={14} className="text-[var(--accent-ink)]" aria-hidden="true" />
          <span className="hud-label text-[var(--ink-strong)]">{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
