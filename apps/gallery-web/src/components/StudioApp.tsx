import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Lock,
  MessageCircle,
  Pencil,
  Star,
  Trash2,
  X,
} from 'lucide-react';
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
import { validateManifest } from '../lib/schema';
import { buildWhatsAppGalleryMessage, buildWhatsAppLink } from '../lib/share';
import type { GalleryManifest, GalleryPhoto } from '../lib/types';
import { DriveImage } from './DriveImage';
import { TopBar } from './TopBar';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function StudioApp() {
  const [title, setTitle] = useState('Mi Galería');
  const [date, setDate] = useState(todayIso);
  const [photographer, setPhotographer] = useState('');
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [coverId, setCoverId] = useState('');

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

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(GDRIVE_API_KEY_STORAGE);
      if (saved) setDriveApiKey(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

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
      photographer: photographer.trim() || undefined,
      sections: [
        {
          name: 'Galería',
          photos,
        },
      ],
    }),
    [title, date, coverId, photographer, photos]
  );

  const jsonOutput = useMemo(() => JSON.stringify(manifest, null, 2), [manifest]);
  const validation = useMemo(() => validateManifest(manifest), [manifest]);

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
      setEditingSlug(unlocked.slug);
      setEditPassword(unlockPassword);
      setPublishedUrl(unlocked.url);
      setShowUnlock(false);
      setPublishError(null);
      setConfirmDelete(false);
      notify(`Galería "/g/${unlocked.slug}" abierta para editar`);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'No se pudo desbloquear la galería.');
    } finally {
      setUnlocking(false);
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
        notify(`Cambios guardados en /g/${result.slug}`);
      } else {
        const result = await publishGallery(manifest, editPassword, customSlug, driveFolderId);
        setEditingSlug(result.slug);
        setPublishedUrl(result.url);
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
      setTitle('Mi Galería');
      setDate(todayIso());
      setPhotographer('');
      setPhotos([]);
      setCoverId('');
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
          setShowUnlock(true);
          setUnlockInput(existing.slug);
          setUnlockError(null);
          setDriveHint({
            kind: 'warn',
            text: `Esta carpeta de Google Drive ya está publicada como "/g/${existing.slug}" (${existing.title ?? 'Galería'}). Introduce tu contraseña arriba para editarla.`,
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

  const removePhoto = (photoId: string) => {
    setPhotos((prev) => {
      const next = prev.filter((p) => p.id !== photoId);
      if (coverId === photoId) setCoverId(next[0]?.id ?? '');
      return next;
    });
  };

  const downloadJson = () => {
    const blob = new Blob([jsonOutput], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gallery.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('gallery.json descargado');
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

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <TopBar activeRoute="studio" providerBadge={editingSlug ? 'EDITANDO' : 'DRIVE'} />

      <main className="mx-auto max-w-[980px] space-y-6 px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-6">
          <div>
            <p className="hud-label text-[var(--accent-ink)]">Google Drive · 3 pasos</p>
            <h1 className="font-display mt-1.5 text-3xl text-[var(--ink-strong)]">
              {editingSlug ? `Editando /g/${editingSlug}` : 'Crear galería desde Drive'}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-[var(--muted)]">
              {editingSlug
                ? 'Modifica el título, portada o fotos y pulsa Guardar cambios.'
                : 'Pega tu carpeta de Drive, ponle título y contraseña de edición, y comparte el enlace corto.'}
            </p>
          </div>

          {!editingSlug ? (
            <button
              type="button"
              onClick={() => {
                setShowUnlock((v) => !v);
                setUnlockError(null);
              }}
              className={`hud-label flex h-[36px] cursor-pointer items-center gap-1.5 rounded-[3px] border px-3.5 transition-colors ${
                showUnlock
                  ? 'border-[var(--accent)] bg-[var(--wash-selected)] text-[var(--accent-ink)]'
                  : 'border-[var(--line-strong)] bg-[var(--controls)] text-[var(--ink-strong)] hover:bg-[var(--wash-hover)]'
              }`}
            >
              <Pencil size={13} />
              ¿Ya tienes una galería?
            </button>
          ) : (
            <button
              type="button"
              onClick={handleExitEdit}
              className="hud-label flex h-[36px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3.5 text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
            >
              <X size={13} />
              Salir de edición
            </button>
          )}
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

        {/* STEP 1 — Google Drive only */}
        <section className="border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="hud-label flex h-6 w-6 items-center justify-center rounded-[3px] bg-[var(--accent)] text-white">
                1
              </span>
              <h2 className="font-display text-lg text-[var(--ink-strong)]">Enlaza tu Google Drive</h2>
            </div>

            <button
              type="button"
              onClick={() => setShowKeyBox((v) => !v)}
              className="hud-label flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-2.5 text-[10px] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
            >
              <KeyRound size={12} />
              {driveApiKey ? 'API Key activa' : 'Configurar API Key'}
            </button>
          </div>

          <form onSubmit={handleDriveAdd} className="flex flex-col gap-2 sm:flex-row">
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
              className="hud-label h-[40px] shrink-0 cursor-pointer rounded-[3px] border border-[var(--invert-bg)] bg-[var(--invert-bg)] px-5 text-[var(--invert-fg)] disabled:opacity-50"
            >
              {busy ? 'Cargando...' : 'Cargar de Drive'}
            </button>
          </form>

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
              <div className="mb-3 flex items-center justify-between">
                <span className="hud-label text-[var(--muted)]">
                  {photos.length} {photos.length === 1 ? 'FOTO CARGADA' : 'FOTOS CARGADAS'} · PULSA ★ PARA PORTADA
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPhotos([]);
                    setCoverId('');
                  }}
                  className="hud-label cursor-pointer border-0 bg-transparent p-0 text-[var(--muted)] hover:text-[var(--danger)]"
                >
                  Vaciar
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
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.id)}
                            aria-label={`Eliminar ${photo.filename}`}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-[3px] border border-[var(--line)] bg-[var(--controls)] text-[var(--muted)] hover:border-[var(--danger)] hover:text-[var(--danger)]"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        {/* STEP 2 — Title & Date */}
        <section className="border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="hud-label flex h-6 w-6 items-center justify-center rounded-[3px] bg-[var(--accent)] text-white">
              2
            </span>
            <h2 className="font-display text-lg text-[var(--ink-strong)]">Ponle título</h2>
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
        </section>

        {/* STEP 3 — Publish / Save with Password */}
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

              <button
                type="button"
                onClick={downloadJson}
                className="hud-label flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[3px] border border-[var(--line)] bg-[var(--controls)] px-3 text-[var(--ink)] hover:border-[var(--line-strong)]"
              >
                <Download size={13} />
                Descargar gallery.json
              </button>
            </div>
          </div>
        </section>

        <details className="group border border-[var(--line)] bg-[var(--panel)]">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5">
            <span className="hud-label text-[var(--muted)] group-hover:text-[var(--ink-strong)]">
              Opciones avanzadas · Ver gallery.json ({validation.ok ? 'VÁLIDO' : 'FALTAN FOTOS'})
            </span>
            <ChevronDown size={15} className="text-[var(--muted)] transition-transform group-open:rotate-180" />
          </summary>
          <pre className="max-h-[300px] overflow-auto border-t border-[var(--line)] bg-[var(--sunken)] p-4 font-mono-ui text-xs leading-relaxed text-[var(--ink)]">
            {jsonOutput}
          </pre>
        </details>
      </main>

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
