export type StorageProvider = 'gdrive' | 'r2' | 's3' | 'onedrive' | 'dropbox' | 'pcloud' | 'webdav' | 'static' | 'demo';

export type HeroLayout = 'center' | 'left' | 'split' | 'frame' | 'editorial' | 'classic';

export interface GalleryPhoto {
  id: string;
  filename: string;
  thumb_url: string;
  download_url: string;
  width: number;
  height: number;
  alt?: string;
}

export interface GallerySection {
  name: string;
  photos: GalleryPhoto[];
}

export interface GalleryManifest {
  version: '1.0';
  title: string;
  date: string;
  provider: StorageProvider;
  cover_id: string;
  hero_layout?: HeroLayout;
  photographer?: string;
  description?: string;
  sections: GallerySection[];
}

export interface FlattenedPhoto extends GalleryPhoto {
  sectionName: string;
  sectionIndex: number;
  globalIndex: number;
}

export type ValidationResult<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      errors: string[];
    };;
