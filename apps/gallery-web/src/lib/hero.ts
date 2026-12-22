import type { Lang } from './i18n';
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
  labelEs: string;
  description: string;
  descriptionEs: string;
}

export const HERO_LAYOUT_OPTIONS: HeroLayoutOption[] = [
  {
    id: 'center',
    label: 'Center',
    labelEs: 'Centro',
    description: 'Full-bleed photo with centered title and button',
    descriptionEs: 'Foto completa con título y botón centrados',
  },
  {
    id: 'left',
    label: 'Left',
    labelEs: 'Izquierda',
    description: 'Full-bleed photo with bottom-left typography',
    descriptionEs: 'Foto completa con texto abajo a la izquierda',
  },
  {
    id: 'split',
    label: 'Split',
    labelEs: 'Dividido',
    description: 'Title panel on the left and cover photo on the right',
    descriptionEs: 'Panel de título a la izquierda y foto a la derecha',
  },
  {
    id: 'frame',
    label: 'Frame',
    labelEs: 'Marco',
    description: 'Full-bleed photo with crisp inner border frame',
    descriptionEs: 'Foto completa con marco fino interior',
  },
  {
    id: 'editorial',
    label: 'Rule',
    labelEs: 'Raya',
    description: 'Full-bleed photo with horizontal editorial rules',
    descriptionEs: 'Foto completa con líneas horizontales editoriales',
  },
  {
    id: 'classic',
    label: 'Classic',
    labelEs: 'Clásico',
    description: 'Panoramic cover above and title block below',
    descriptionEs: 'Foto panorámica arriba y bloque de título abajo',
  },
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

const ENGLISH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatGalleryDateEs(isoDate: string): string {
  return formatGalleryDate(isoDate, 'es');
}

export function formatGalleryDate(isoDate: string, lang: Lang = 'en'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (day < 1 || day > 31) return isoDate;
  if (lang === 'es') {
    const monthName = SPANISH_MONTHS[monthIdx];
    return monthName ? `${day} de ${monthName} de ${year}` : isoDate;
  }
  const monthName = ENGLISH_MONTHS[monthIdx];
  return monthName ? `${monthName} ${day}, ${year}` : isoDate;
}
