import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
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
  clearDriveSession,
  getGoogleWebClientId,
  listDriveFolderImagesWithToken,
  listDriveFoldersWithToken,
  loadSavedDriveSession,
  makeDriveFolderPublic,
  requestDriveAccessToken,
  type DriveFolderSummary,
} from '../lib/gdrive-oauth';
import {
  buildDriveDownloadUrl,
  buildDriveThumbUrl,
  deleteGallery,
  extractDriveId,
  extractGallerySlug,
  fetchPublicDriveFolderPhotos,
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
import { buildWhatsAppGalleryMessage, buildWhatsAppLink } from '../lib/share';
import type { GalleryManifest, GalleryPhoto, HeroLayout } from '../lib/types';
import { DriveImage } from './DriveImage';
import { HeroLayoutPicker } from './HeroLayoutPicker';
import { SourcePicker, type SourceId } from './SourcePicker';
import { TopBar } from './TopBar';
import { UnlockDialog } from './UnlockDialog';

type StudioTab = 'media' | 'design' | 'publish';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function StudioApp() {
  const [title, setTitle] = useState('Mi Galería');
  const [date, setDate] = useState(todayIso);
  const [photographer, setPhotographer] = useState('');
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [coverId, setCoverId] = useState('');
  const [heroLayout, setHeroLayout] = useState<HeroLayout>(DEFAULT_HERO_LAYOUT);

  const [source, setSource] = useState<SourceId>('gdrive');
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveFolders, setDriveFolders] = useState<DriveFolderSummary[]>([]);
  const [folderFilter, setFolderFilter] = useState('');
  const [selectedFolderIsPublic, setSelectedFolderIsPublic] = useState<boolean | null>(null);
  const [makingPublic, setMakingPublic] = useState(false);
  const [driveConnecting, setDriveConnecting] = useState(false);

  const [driveInput, setDriveInput] = useState('');
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);
  const [driveApiKey, setDriveApiKey] = useState('');
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [driveHint, setDriveHint] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);

  // Create / Edit state
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editPassword, setEditPassword] = useState('');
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
  const [recentGalleries, setRecentGalleries] = useState<RecentGalleryEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>('media');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(GDRIVE_API_KEY_STORAGE);
      if (saved) setDriveApiKey(saved);
    } catch {
      // ignore storage errors
    }
    setRecentGalleries(loadRecentGalleries());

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
  }, []);

  const recordRecent = (slug: string, url: string, nextTitle: string, nextDate: string, photoCount: number) => {
    setRecentGalleries((prev) => {
      const updated = upsertRecentGallery(prev, {
        slug,
        title: nextTitle,
        date: nextDate,
        url,
        photoCount,
        updatedAt: new Date().toISOString(),
      });
      saveRecentGalleries(updated);
      return updated;
    });
  };

  const forgetRecent = (slug: string) => {
    setRecentGalleries((prev) => {
      const updated = removeRecentGallery(prev, slug);
      saveRecentGalleries(updated);
      return updated;
    });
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
      provider: 'gdrive',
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
      setPublishedUrl(unlocked.url);
      setShowUnlock(false);
      setPublishError(null);
      setConfirmDelete(false);
      recordRecent(unlocked.slug, unlocked.url, unlocked.manifest.title, unlocked.manifest.date, loadedPhotos.length);
      notify(`Galería "/g/${unlocked.slug}" abierta para editar`);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'No se pudo desbloquear la galería.');
    } finally {
      setUnlocking(false);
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
      setPublishedUrl(unlocked.url);
      setExistingDialog(null);
      setShowUnlock(false);
      setPublishError(null);
      setConfirmDelete(false);
      recordRecent(unlocked.slug, unlocked.url, unlocked.manifest.title, unlocked.manifest.date, loadedPhotos.length);
      notify(`Galería "/g/${unlocked.slug}" abierta para editar`);
    } catch (err) {
      setExistingDialogError(err instanceof Error ? err.message : 'Contraseña incorrecta.');
    } finally {
      setExistingDialogLoading(false);
    }
  };

  const handleExitEdit = () => {
    setEditingSlug(null);
    setEditPassword('');
    setDriveFolderId(null);
    setConfirmDelete(false);
    setPublishError(null);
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

    setPublishing(true);
    try {
      if (editingSlug) {
        const result = await updateGallery(editingSlug, manifest, editPassword);
        setPublishedUrl(result.url);
        recordRecent(result.slug, result.url, manifest.title, manifest.date, photos.length);
        notify(`Cambios guardados en /g/${result.slug}`);
      } else {
        const result = await publishGallery(manifest, editPassword, customSlug, driveFolderId);
        setEditingSlug(result.slug);
        setPublishedUrl(result.url);
        recordRecent(result.slug, result.url, manifest.title, manifest.date, photos.length);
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
    const clientId = getGoogleWebClientId();
    if (!clientId) {
      setDriveHint({
        kind: 'warn',
        text: 'Falta PUBLIC_GDRIVE_WEB_CLIENT_ID en la configuración de la web. Puedes usar "Pegar enlace de carpeta" mientras tanto.',
      });
      return;
    }
    setDriveConnecting(true);
    setDriveHint({ kind: 'info', text: 'Abriendo inicio de sesión de Google Drive...' });
    try {
      const token = await requestDriveAccessToken(clientId);
      setDriveToken(token);
      const folders = await listDriveFoldersWithToken(token);
      setDriveFolders(folders);
      setDriveHint({
        kind: 'info',
        text: `${folders.length} carpetas cargadas. Haz clic en una para importar sus fotos.`,
      });
      notify('Google Drive conectado');
    } catch (err) {
      setDriveHint({
        kind: 'error',
        text: err instanceof Error ? err.message : 'No se pudo conectar con Google Drive.',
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
      notify('Enlace corto copiado');
    } catch {
      notify('No se pudo copiar automáticamente');
    }
  };

  const activeHeroLabel = HERO_LAYOUT_OPTIONS.find((opt) => opt.id === heroLayout)?.label ?? 'Centro';

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <TopBar activeRoute="studio" providerBadge={editingSlug ? 'EDITANDO' : 'DRIVE'} />

      {/* Mobile sticky section switcher */}
      <nav
        aria-label="Secciones de Studio"
        role="tablist"
        className="sticky top-[56px] z-20 flex items-center border-b border-[var(--line)] bg-[var(--panel)]/95 backdrop-blur-md lg:hidden"
      >
        {(
          [
            { id: 'media', label: `Fotos (${photos.length})`, icon: Images },
            { id: 'design', label: 'Diseño', icon: SlidersHorizontal },
            { id: 'publish', label: editingSlug ? 'Guardar' : 'Publicar', icon: Send },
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
            <div className="border-b border-[var(--line)] px-5 py-5">
              <p className="hud-label text-[10px] text-[var(--accent-ink)]">
                {editingSlug ? `Editando /g/${editingSlug}` : 'Studio'}
              </p>
              <p className="font-display mt-1 truncate text-lg text-[var(--ink-strong)]">
                {title.trim() || 'Mi Galería'}
              </p>
              <p className="hud-label mt-1 text-[10px] text-[var(--faint)]">
                {photos.length} {photos.length === 1 ? 'foto' : 'fotos'} · Portada {activeHeroLabel}
              </p>
            </div>

            <nav aria-label="Ajustes de la galería" role="tablist" className="flex flex-col p-3 gap-1">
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
                  Fotos y fuente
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
                  Títulos y portada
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
                  {editingSlug ? 'Guardar cambios' : 'Publicar'}
                </span>
                {publishedUrl ? (
                  <span className="h-2 w-2 rounded-full bg-[var(--accent)]" title="Publicada" aria-label="Publicada" />
                ) : null}
              </button>
            </nav>
          </div>

          <div className="space-y-2 border-t border-[var(--line)] p-4">
            {activeTab !== 'publish' ? (
              <button
                type="button"
                onClick={() => setActiveTab('publish')}
                className="hud-label flex h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] hover:opacity-90"
              >
                {editingSlug ? 'Ir a guardar' : 'Ir a publicar'}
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
                ¿Ya tienes una galería?
              </button>
            ) : (
              <button
                type="button"
                onClick={handleExitEdit}
                className="hud-label flex h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[10px] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
              >
                <X size={12} />
                Salir de edición
              </button>
            )}
          </div>
        </aside>

        <main className="min-w-0 flex-1 space-y-6 px-4 py-6 sm:px-8 sm:py-8">
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
            <div>
              <p className="hud-label text-[var(--accent-ink)]">
                {activeTab === 'media'
                  ? '01 · Fotos y fuente'
                  : activeTab === 'design'
                    ? '02 · Títulos y portada'
                    : editingSlug
                      ? `03 · Editando /g/${editingSlug}`
                      : '03 · Publicar y compartir'}
              </p>
              <h1 className="font-display mt-1 text-2xl text-[var(--ink-strong)] sm:text-3xl">
                {activeTab === 'media'
                  ? editingSlug
                    ? `Fotos de /g/${editingSlug}`
                    : 'Conecta tu carpeta de fotos'
                  : activeTab === 'design'
                    ? 'Títulos y diseño de portada'
                    : editingSlug
                      ? 'Guardar cambios'
                      : 'Publica tu galería'}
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
                  ¿Ya tienes una?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleExitEdit}
                  className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[10px] text-[var(--muted)]"
                >
                  <X size={12} />
                  Salir
                </button>
              )}
            </div>
          </header>

        {/* Unlock existing gallery panel */}
        {showUnlock && !editingSlug ? (
          <section className="border border-[var(--accent)]/50 bg-[var(--panel)] p-5 sm:p-6">
            <div className="mb-3 flex items-center gap-2">
              <Lock size={15} className="text-[var(--accent-ink)]" aria-hidden="true" />
              <h2 className="font-display text-lg text-[var(--ink-strong)]">Editar galería existente</h2>
            </div>
            <p className="mb-4 text-xs text-[var(--muted)]">
              Pega el enlace de tu galería y la contraseña que elegiste al crearla.
            </p>

            <form onSubmit={(e) => void handleUnlock(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                value={unlockInput}
                onChange={(e) => setUnlockInput(e.target.value)}
                placeholder="https://gallerycraft.pages.dev/g/mi-boda o alias"
                className="rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-5"
              />
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder="Contraseña de edición"
                className="rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-4"
              />
              <button
                type="submit"
                disabled={unlocking}
                className="hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-4 text-[var(--invert-fg)] disabled:opacity-50 sm:col-span-3"
              >
                {unlocking ? 'Abriendo...' : 'Abrir para editar'}
              </button>
            </form>

            {unlockError ? (
              <p role="alert" className="mt-3 border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {unlockError}
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Recent Galleries (stored locally in this browser — never stores passwords) */}
        {activeTab === 'media' && recentGalleries.length > 0 && !editingSlug ? (
          <section className="border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="hud-label text-[var(--ink-strong)]">
                Galerías recientes ({recentGalleries.length})
              </span>
              <span className="hud-label text-[10px] text-[var(--faint)]">
                Guardadas solo en este navegador
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recentGalleries.map((item) => (
                <div
                  key={item.slug}
                  className="flex items-center justify-between gap-3 border border-[var(--line)] bg-[var(--sunken)]/60 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--ink-strong)]">{item.title}</p>
                    <p className="hud-label mt-0.5 truncate text-[10px] text-[var(--faint)]">
                      /g/{item.slug} · {item.photoCount} fotos · {item.date}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Ver ${item.title}`}
                      className="hud-label flex h-[28px] items-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2 text-[10px] text-[var(--ink)] no-underline hover:border-[var(--line-strong)]"
                    >
                      Ver
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUnlock(true);
                        setUnlockInput(item.slug);
                        setUnlockPassword('');
                        setUnlockError(null);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="hud-label h-[28px] cursor-pointer rounded-[3px] border border-[var(--accent)]/50 bg-[var(--wash-selected)] px-2 text-[10px] text-[var(--accent-ink)] hover:border-[var(--accent)]"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => forgetRecent(item.slug)}
                      aria-label={`Quitar ${item.title} de recientes`}
                      title="Quitar de recientes (no borra la galería)"
                      className="flex h-[28px] w-[28px] cursor-pointer items-center justify-center rounded-[3px] border border-transparent text-[var(--faint)] hover:text-[var(--danger)]"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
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
              <h2 className="font-display text-lg text-[var(--ink-strong)]">Elige tu fuente de fotos</h2>
            </div>

            <button
              type="button"
              onClick={() => setShowKeyBox((v) => !v)}
              className="hud-label flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2.5 text-[10px] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
            >
              <KeyRound size={12} />
              {driveApiKey ? 'API Key activa' : 'API Key manual'}
            </button>
          </div>

          <SourcePicker selected={source} onSelect={setSource} />

          {/* Google Drive 1-Click OAuth Connect */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-[var(--line)] bg-[var(--sunken)]/70 p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[var(--ink-strong)]">
                {driveToken ? 'Google Drive conectado' : 'Conecta tu cuenta de Google Drive'}
              </p>
              <p className="text-xs text-[var(--muted)]">
                {driveToken
                  ? `${driveFolders.length} carpetas disponibles. Elige una para cargar sus fotos en alta resolución.`
                  : 'Sin API Key: inicia sesión con Google y elige tu carpeta directamente.'}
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
                    notify('Sesión de Google Drive cerrada');
                  }}
                  className="hud-label h-[40px] cursor-pointer rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3.5 text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
                >
                  Desconectar
                </button>
              ) : null}
              <button
                type="button"
                disabled={driveConnecting || busy}
                onClick={() => void handleConnectGoogleDrive()}
                className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90 disabled:opacity-50"
              >
                {driveConnecting ? 'Conectando...' : driveToken ? 'Actualizar carpetas' : 'Conectar con Google Drive'}
              </button>
            </div>
          </div>

          {/* Connected Drive Folders List */}
          {driveFolders.length > 0 ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="hud-label text-[10px] text-[var(--muted)]">
                  TUS CARPETAS DE GOOGLE DRIVE ({filteredDriveFolders.length}/{driveFolders.length})
                </p>
                <input
                  type="search"
                  value={folderFilter}
                  onChange={(e) => setFolderFilter(e.target.value)}
                  placeholder="Buscar carpeta..."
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
                        {folder.isPublic ? 'PÚBLICA' : 'PRIVADA'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedFolderIsPublic === false && driveFolderId ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--badge-warn)]/50 bg-[var(--badge-warn-bg)] px-3.5 py-3">
                  <p className="text-xs text-[var(--badge-warn)]">
                    <strong>Esta carpeta es privada.</strong> Tus clientes no podrán ver las fotos hasta hacerla pública (Lector).
                  </p>
                  <button
                    type="button"
                    disabled={makingPublic}
                    onClick={() => void handleMakeSelectedFolderPublic()}
                    className="hud-label h-[32px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-3.5 text-[10px] text-[var(--invert-fg)] disabled:opacity-50"
                  >
                    {makingPublic ? 'Cambiando...' : 'Hacer pública ahora'}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <details className="mt-4 border-t border-[var(--line)] pt-4">
            <summary className="hud-label cursor-pointer list-none text-[10px] text-[var(--muted)] hover:text-[var(--ink-strong)]">
              ¿Prefieres pegar el enlace de una carpeta o foto manualmente?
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
                  placeholder="https://drive.google.com/drive/folders/... o enlace de foto"
                  className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] py-2.5 pl-9 pr-3 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-5 text-[var(--ink-strong)] hover:bg-[var(--wash-hover)] disabled:opacity-50"
              >
                {busy ? 'Cargando...' : 'Cargar enlace'}
              </button>
            </form>
          </details>

          <p className="mt-3 border border-[var(--badge-warn)]/35 bg-[var(--badge-warn-bg)] px-3 py-2 text-xs leading-relaxed text-[var(--badge-warn)]">
            <strong>Importante:</strong> pon la carpeta de Google Drive en público —{' '}
            <em>Compartir → Acceso general → &quot;Cualquier persona con el enlace&quot; (Lector)</em>. Si está privada, tus clientes no podrán ver ni descargar las fotos.
          </p>

          {showKeyBox ? (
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
                <p className="hud-label text-[10px] text-[var(--ink)]">Cómo conseguir tu API Key gratis (1 minuto):</p>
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
                    {photos.length} {photos.length === 1 ? 'FOTO CARGADA' : 'FOTOS CARGADAS'} · PULSA ★ PARA PORTADA
                  </span>
                  <p className="text-[11px] text-[var(--faint)]">
                    Para añadir o quitar fotos, hazlo en Google Drive y pulsa <strong>Actualizar fotos</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRefreshPhotos()}
                  className="hud-label flex h-[32px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-3 text-[10px] text-[var(--ink-strong)] hover:bg-[var(--wash-hover)] disabled:opacity-50"
                >
                  <RefreshCw size={12} className={busy ? 'animate-spin' : ''} aria-hidden="true" />
                  {busy ? 'Actualizando...' : 'Actualizar fotos'}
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
                            Portada
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center justify-between gap-1 border-t border-[var(--line)] bg-[var(--panel)] px-2 py-1.5">
                        <button
                          type="button"
                          onClick={() => setCoverId(photo.id)}
                          aria-label={`Usar ${photo.filename} como portada`}
                          title="Usar como portada"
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
                            aria-label="Mover antes"
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--ink)] disabled:opacity-30"
                          >
                            <ArrowLeft size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, 1)}
                            disabled={idx === photos.length - 1}
                            aria-label="Mover después"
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
              Siguiente: Títulos y portada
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
            <h2 className="font-display text-lg text-[var(--ink-strong)]">Ponle título y portada</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="hud-label mb-1 block text-[var(--muted)]">Nombre de la galería</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Boda Valeria & Mateo"
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-sm text-[var(--ink-strong)]"
              />
            </label>
            <label className="block">
              <span className="hud-label mb-1 block text-[var(--muted)]">Fecha</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)]"
              />
            </label>
            <label className="block sm:col-span-3">
              <span className="hud-label mb-1 block text-[var(--muted)]">Fotógrafo o estudio (opcional)</span>
              <input
                type="text"
                value={photographer}
                onChange={(e) => setPhotographer(e.target.value)}
                placeholder="Ej. Estudio Norte"
                className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-sm text-[var(--ink-strong)]"
              />
            </label>
          </div>

          <div className="mt-5 border-t border-[var(--line)] pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="hud-label text-[var(--ink-strong)]">Diseño de portada</span>
              <span className="hud-label text-[10px] text-[var(--faint)]">
                Usa la foto marcada con ★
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
              Fotos
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('publish');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hud-label flex h-[38px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] hover:opacity-90"
            >
              Siguiente: Publicar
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
              {editingSlug ? 'Guardar cambios' : 'Publica y comparte'}
            </h2>
          </div>

          <p className="mb-4 text-xs leading-relaxed text-[var(--muted)]">
            {editingSlug ? (
              <>
                Estás editando <strong>/g/{editingSlug}</strong>. El enlace de tus clientes no cambia.
              </>
            ) : (
              <>
                Asigna una <strong>contraseña de edición</strong> (guardada cifrada con hash PBKDF2-SHA256) para poder editar o borrar tu galería desde cualquier sitio. Tus clientes siguen abriéndola <strong>sin contraseña y sin API Key</strong>.
              </>
            )}
          </p>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              {!editingSlug ? (
                <input
                  type="text"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value)}
                  placeholder="Alias opcional (ej. boda-valeria)"
                  className="rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 font-mono-ui text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)] sm:col-span-4"
                />
              ) : null}

              <div className={editingSlug ? 'sm:col-span-8' : 'sm:col-span-5'}>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Contraseña de edición (mín. 4 caracteres)"
                  className="w-full rounded-[3px] border border-[var(--line)] bg-[var(--sunken)] px-3 py-2.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--faint)]"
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
                  ? 'Guardando...'
                  : editingSlug
                    ? 'Guardar cambios'
                    : 'Publicar'}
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
                  Enlace público para tu cliente (sin API Key ni contraseña)
                </p>
                <p className="break-all font-mono-ui text-sm text-[var(--ink-strong)]">{publishedUrl}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={publishedUrl}
                    className="hud-label flex h-[36px] items-center gap-2 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)] no-underline hover:bg-[var(--wash-hover)]"
                  >
                    <ExternalLink size={14} />
                    Abrir galería
                  </a>
                  <button
                    type="button"
                    onClick={copyShareUrl}
                    className="hud-label flex h-[36px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--line-strong)] bg-[var(--controls)] px-4 text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]"
                  >
                    <Copy size={14} />
                    Copiar enlace
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = buildWhatsAppGalleryMessage(manifest, publishedUrl);
                      window.open(buildWhatsAppLink(msg), '_blank', 'noopener,noreferrer');
                    }}
                    className="hud-label flex h-[36px] cursor-pointer items-center gap-2 rounded-[3px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-white hover:opacity-95"
                  >
                    <MessageCircle size={14} />
                    Enviar por WhatsApp
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
              {editingSlug ? (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[var(--danger)]">¿Seguro que quieres borrar /g/{editingSlug}?</span>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={publishing}
                      className="hud-label h-[32px] cursor-pointer rounded-[3px] border border-[var(--danger)] bg-[var(--danger-fill)] px-3 text-white"
                    >
                      Confirmar borrar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="hud-label h-[32px] cursor-pointer rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)]"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--danger)]/40 bg-transparent px-3 text-[var(--danger)] hover:bg-[var(--danger)]/10"
                  >
                    <Trash2 size={13} />
                    Eliminar galería
                  </button>
                )
              ) : (
                <span className="text-xs text-[var(--faint)]">
                  Guarda tu contraseña — es la llave para editar o borrar esta galería.
                </span>
              )}
            </div>
          </div>
        </section>
        ) : null}
      </main>
      </div>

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
