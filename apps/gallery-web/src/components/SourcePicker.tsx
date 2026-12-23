import React from 'react';
import { Cloud, Database, HardDrive } from 'lucide-react';
import { useLang } from '../lib/i18n';

export type SourceId = 'gdrive' | 'r2' | 'onedrive' | 'dropbox' | 'pcloud' | 'webdav';

interface SourcePickerProps {
  selected: SourceId;
  onSelect: (source: SourceId) => void;
}

function GoogleDriveIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 87.3 78" aria-hidden="true">
      <path d="M6.6 66.85 10.45 73.5c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3L1.2 48.5C.4 49.9 0 51.45 0 53h27.5z" fill="#00ac47" />
      <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z" fill="#ea4335" />
      <path d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  );
}

interface SourceDef {
  id: SourceId;
  name: string;
  description: string;
  descriptionEs: string;
  available: boolean;
  badge?: string;
  badgeEs?: string;
  icon: React.ReactNode;
}

function DropboxIcon() {
  return (
    <svg width="21" height="19" viewBox="0 0 24 22" fill="#0061ff" aria-hidden="true">
      <path d="M6 0 0 3.8 6 7.6 12 3.8 6 0zm12 0-6 3.8 6 3.8 6-3.8L18 0zM0 11.4 6 15.2l6-3.8-6-3.8-6 3.8zm18-3.8-6 3.8 6 3.8 6-3.8-6-3.8zM6 16.5l6 3.8 6-3.8-6-3.8-6 3.8z" />
    </svg>
  );
}

const SOURCES: SourceDef[] = [
  {
    id: 'dropbox',
    name: 'Dropbox',
    description: 'Connect your account and pick a folder',
    descriptionEs: 'Conecta tu cuenta y elige carpeta',
    available: true,
    icon: <DropboxIcon />,
  },
  {
    id: 'gdrive',
    name: 'Google Drive',
    description: 'Connect your account and pick a folder',
    descriptionEs: 'Conecta tu cuenta y elige carpeta',
    available: true,
    badge: 'OAUTH PENDING',
    badgeEs: 'PENDIENTE OAUTH',
    icon: <GoogleDriveIcon />,
  },
  {
    id: 'r2',
    name: 'Cloudflare R2 / S3+',
    description: 'R2, AWS S3, Backblaze B2, Wasabi',
    descriptionEs: 'R2, S3, Backblaze B2, Wasabi',
    available: true,
    icon: <Database size={20} strokeWidth={1.6} className="text-[var(--accent-ink)]" aria-hidden="true" />,
  },
  {
    id: 'pcloud',
    name: 'pCloud',
    description: 'Public pCloud shared folders',
    descriptionEs: 'Enlaces compartidos de pCloud',
    available: true,
    icon: <Cloud size={20} strokeWidth={1.6} className="text-[#17becc]" aria-hidden="true" />,
  },
  {
    id: 'webdav',
    name: 'NAS / Nextcloud',
    description: 'Public WebDAV / Nextcloud links',
    descriptionEs: 'Enlaces públicos de NAS / Nextcloud',
    available: true,
    icon: <HardDrive size={20} strokeWidth={1.6} className="text-[var(--accent-ink)]" aria-hidden="true" />,
  },
  {
    id: 'onedrive',
    name: 'OneDrive',
    description: 'Microsoft 365 shared folders',
    descriptionEs: 'Carpetas de Microsoft 365',
    available: false,
    icon: <Cloud size={20} strokeWidth={1.6} className="text-[var(--faint)]" aria-hidden="true" />,
  },
];

export function SourcePicker({ selected, onSelect }: SourcePickerProps) {
  const [lang] = useLang();
  const isEs = lang === 'es';

  return (
    <div
      role="radiogroup"
      aria-label={isEs ? 'Elige tu fuente de fotos' : 'Choose your photo source'}
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {SOURCES.map((source) => {
        const isSelected = selected === source.id;
        return (
          <button
            key={source.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={!source.available}
            onClick={() => source.available && onSelect(source.id)}
            className={`flex flex-col items-start gap-2.5 rounded-[3px] border p-3.5 text-left transition-colors ${
              !source.available
                ? 'cursor-not-allowed border-[var(--line)] bg-[var(--sunken)]/40 opacity-55'
                : isSelected
                  ? 'cursor-pointer border-[var(--accent)] bg-[var(--wash-selected)] ring-1 ring-[var(--accent)]'
                  : 'cursor-pointer border-[var(--line)] bg-[var(--controls)] hover:border-[var(--line-strong)]'
            }`}
          >
            <div className="flex w-full items-center justify-between gap-2">
              {source.icon}
              <span
                className={`hud-label rounded-[3px] border px-1.5 py-0.5 text-[9px] ${
                  source.badge
                    ? 'border-[var(--badge-warn)]/50 text-[var(--badge-warn)]'
                    : source.available
                      ? 'border-[var(--accent)]/50 text-[var(--accent-ink)]'
                      : 'border-[var(--line)] text-[var(--faint)]'
                }`}
              >
                {source.badge
                  ? isEs
                    ? source.badgeEs ?? source.badge
                    : source.badge
                  : source.available
                    ? isEs
                      ? 'DISPONIBLE'
                      : 'AVAILABLE'
                    : isEs
                      ? 'PRÓXIMAMENTE'
                      : 'COMING SOON'}
              </span>
            </div>
            <div>
              <p className={`text-sm font-medium ${source.available ? 'text-[var(--ink-strong)]' : 'text-[var(--muted)]'}`}>
                {source.name}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--faint)]">
                {isEs ? source.descriptionEs : source.description}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
