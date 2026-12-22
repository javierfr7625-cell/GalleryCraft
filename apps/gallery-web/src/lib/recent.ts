export interface RecentGalleryEntry {
  slug: string;
  title: string;
  date: string;
  url: string;
  photoCount: number;
  driveFolderId?: string;
  coverUrl?: string;
  updatedAt: string;
}

export const RECENT_GALLERIES_KEY = 'gallerycraft:recent-galleries';
const MAX_RECENT_ENTRIES = 12;

export function loadRecentGalleries(): RecentGalleryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_GALLERIES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentGalleryEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as RecentGalleryEntry).slug === 'string' &&
        typeof (item as RecentGalleryEntry).title === 'string' &&
        typeof (item as RecentGalleryEntry).url === 'string'
    );
  } catch {
    return [];
  }
}

export function upsertRecentGallery(
  current: RecentGalleryEntry[],
  entry: RecentGalleryEntry
): RecentGalleryEntry[] {
  const withoutExisting = current.filter((item) => item.slug !== entry.slug);
  return [entry, ...withoutExisting].slice(0, MAX_RECENT_ENTRIES);
}

export function removeRecentGallery(
  current: RecentGalleryEntry[],
  slug: string
): RecentGalleryEntry[] {
  return current.filter((item) => item.slug !== slug);
}

export function saveRecentGalleries(entries: RecentGalleryEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_GALLERIES_KEY, JSON.stringify(entries.slice(0, MAX_RECENT_ENTRIES)));
  } catch {
    // Storage quota exceeded or blocked — keep working in memory
  }
}
