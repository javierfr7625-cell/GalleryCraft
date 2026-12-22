import type { HeroLayout } from './types';

export const DEFAULT_HERO_LAYOUT: HeroLayout = 'center';

export const ALLOWED_HERO_LAYOUTS: ReadonlySet<HeroLayout> = new Set([
  'center',
  'left',
  'split',
  'frame',
  'editorial',
  'classic',
]);

export interface HeroLayoutOption {
  id: HeroLayout;
  label: string;
  description: string;
}

export const HERO_LAYOUT_OPTIONS: HeroLayoutOption[] = [
  { id: 'center', label: 'Centro', description: 'Foto completa con título y botón centrados' },
  { id: 'left', label: 'Izquierda', description: 'Foto completa con texto abajo a la izquierda' },
  { id: 'split', label: 'Dividido', description: 'Panel de título a la izquierda y foto a la derecha' },
  { id: 'frame', label: 'Marco', description: 'Foto completa con marco fino interior' },
  { id: 'editorial', label: 'Raya', description: 'Foto completa con líneas horizontales editoriales' },
  { id: 'classic', label: 'Clásico', description: 'Foto panorámica arriba y bloque de título abajo' },
];

export function resolveHeroLayout(value?: string | null): HeroLayout {
  if (value && ALLOWED_HERO_LAYOUTS.has(value as HeroLayout)) {
    return value as HeroLayout;
  }
  return DEFAULT_HERO_LAYOUT;
}

const SPANISH_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/**
 * Formats an ISO-8601 date (`YYYY-MM-DD`) into Spanish display style
 * (e.g. `2026-12-12` -> `12 de diciembre de 2026`).
 */
export function formatGalleryDateEs(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = SPANISH_MONTHS[monthIdx];
  if (!monthName || day < 1 || day > 31) return isoDate;
  return `${day} de ${monthName} de ${year}`;
}
