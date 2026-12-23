import { describe, expect, it } from 'vitest';
import { DEMO_MANIFEST } from '../src/lib/demo';
import {
  buildDriveDownloadUrl,
  buildDriveThumbUrl,
  buildDropboxDownloadUrl,
  buildDropboxRawUrl,
  buildThumbFallbackChain,
  encodeOneDriveShareToken,
  extractDriveId,
  extractGallerySlug,
  extractPcloudCode,
  isDriveFolderUrl,
  parseDriveFolderFiles,
  parseNextcloudShareUrl,
  parseS3ListXml,
  parseWebdavPropfindXml,
  resolveManifestUrl,
} from '../src/lib/providers';
import { flattenPhotos, validateManifest } from '../src/lib/schema';
import {
  buildGalleryShareUrl,
  buildWhatsAppFavoritesMessage,
  buildWhatsAppLink,
} from '../src/lib/share';
import { decodeShortLink, encodeShortLink } from '../src/lib/shortlink';
import { generateShortSlug, hashEditPassword, isValidSlug, verifyEditPassword } from '../functions/_shared';
import { removeRecentGallery, upsertRecentGallery } from '../src/lib/recent';
import { formatGalleryDateEs, resolveHeroLayout } from '../src/lib/hero';

describe('validateManifest', () => {
  it('accepts the built-in DEMO manifest v1.0', () => {
    const result = validateManifest(DEMO_MANIFEST);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.sections.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('rejects invalid version and missing required fields', () => {
    const result = validateManifest({
      version: '2.0',
      title: '',
      date: '18-10-2026',
      provider: 'dropbox',
      cover_id: '',
      sections: [],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('rejects javascript: URLs in photo fields', () => {
    const result = validateManifest({
      version: '1.0',
      title: 'Test',
      date: '2026-12-22',
      provider: 'static',
      cover_id: '1',
      sections: [
        {
          name: 'Main',
          photos: [
            {
              id: '1',
              filename: 'a.jpg',
              thumb_url: 'javascript:alert(1)',
              download_url: 'https://example.com/a.jpg',
              width: 1000,
              height: 1000,
            },
          ],
        },
      ],
    });
    expect(result.ok).toBe(false);
  });
});

describe('Google Drive provider helpers', () => {
  const sampleId = '1AbCdEfGhIjKlMnOpQrStUvWxYz123456';

  it('extracts IDs from raw strings, file URLs, folder URLs, and ?id= links', () => {
    expect(extractDriveId(sampleId)).toBe(sampleId);
    expect(extractDriveId(`https://drive.google.com/file/d/${sampleId}/view?usp=sharing`)).toBe(sampleId);
    expect(extractDriveId(`https://drive.google.com/drive/folders/${sampleId}?usp=drive_link`)).toBe(sampleId);
    expect(extractDriveId(`https://drive.google.com/uc?export=download&id=${sampleId}`)).toBe(sampleId);
    expect(extractDriveId('not-an-id')).toBeNull();
  });

  it('separates thumbnail URLs from explicit original download URLs and upgrades tiny s220 thumbs', () => {
    expect(buildDriveThumbUrl(sampleId, 1200)).toContain('lh3.googleusercontent.com/d/');
    expect(buildDriveDownloadUrl(sampleId)).toContain('uc?export=download&id=');

    const tinyDriveApiUrl = `https://lh3.googleusercontent.com/drive-storage/abc=s220`;
    const chain = buildThumbFallbackChain(tinyDriveApiUrl, sampleId, 1800);
    expect(chain[0]).toBe(`https://lh3.googleusercontent.com/d/${sampleId}=w1800`);
    expect(chain.some((u) => u.includes('=s220'))).toBe(false);
    expect(chain.some((u) => u.includes('drive.google.com/thumbnail?id='))).toBe(true);
    expect(chain.some((u) => u.includes('sz=w640'))).toBe(true);
  });

  it('resolves direct HTTPS URLs vs Drive IDs', () => {
    expect(resolveManifestUrl('https://cdn.example.com/gallery.json').kind).toBe('url');
    expect(resolveManifestUrl(sampleId).kind).toBe('gdrive');
  });

  it('detects Google Drive folder URLs and parses Drive API image lists', () => {
    expect(isDriveFolderUrl(`https://drive.google.com/drive/folders/${sampleId}?usp=drive_link`)).toBe(true);
    expect(isDriveFolderUrl(`https://drive.google.com/file/d/${sampleId}/view`)).toBe(false);

    const parsed = parseDriveFolderFiles({
      files: [
        { id: sampleId, name: 'IMG_01.jpg', mimeType: 'image/jpeg', imageMediaMetadata: { width: 4000, height: 6000 } },
        { id: `${sampleId}_rot`, name: 'IMG_02.jpg', mimeType: 'image/jpeg', imageMediaMetadata: { width: 7008, height: 4672, rotation: 1 } },
        { id: 'ignore-doc', name: 'notes.txt', mimeType: 'text/plain' },
      ],
    });
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.width).toBe(4000);
    expect(parsed[1]?.width).toBe(4672);
    expect(parsed[1]?.height).toBe(7008);
    expect(parsed[0]?.thumb_url).toContain('lh3.googleusercontent.com/d/');
    expect(parsed[0]?.download_url).toContain('uc?export=download');
  });
});

describe('share formatters & compact shortlink codec', () => {
  it('builds compact ?g= share links that hide raw Drive IDs and shrink full URLs', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
    const fullFolderUrl = `https://drive.google.com/drive/folders/${id}?usp=drive_link`;
    const token = encodeShortLink(fullFolderUrl);

    expect(token.length).toBeLessThan(fullFolderUrl.length);
    expect(token).not.toContain(id);

    const decoded = decodeShortLink(token);
    expect(decoded).toEqual({ kind: 'gdrive_folder', value: id });

    const shareUrl = buildGalleryShareUrl('https://gallery.example.com/studio', fullFolderUrl);
    expect(shareUrl).toBe(`https://gallery.example.com/?g=${token}`);
  });

  it('round-trips HTTPS manifest URLs and rejects tampered tokens', () => {
    const manifestUrl = 'https://cdn.example.com/weddings/2026/gallery.json';
    const token = encodeShortLink(manifestUrl);
    expect(decodeShortLink(token)).toEqual({ kind: 'https_url', value: manifestUrl });

    const tampered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    expect(decodeShortLink(tampered)).toBeNull();
  });

  it('resolves decoded Drive folder tokens honestly', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
    const token = encodeShortLink(`https://drive.google.com/drive/folders/${id}`);
    expect(resolveManifestUrl(token).kind).toBe('gdrive_folder');
  });

  it('builds WhatsApp favorites summaries', () => {
    const firstTwo = flattenPhotos(DEMO_MANIFEST).slice(0, 2);
    const msg = buildWhatsAppFavoritesMessage(DEMO_MANIFEST, firstTwo);
    expect(msg).toContain(firstTwo[0]!.filename);
    expect(msg).toContain('Total: 2 fotos');
    expect(buildWhatsAppLink(msg)).toContain('https://wa.me/?text=');
  });

  it('validates and generates short D1 gallery slugs', () => {
    const slug = generateShortSlug(6);
    expect(slug).toHaveLength(6);
    expect(isValidSlug(slug)).toBe(true);
    expect(isValidSlug('boda-valeria-2026')).toBe(true);
    expect(isValidSlug('a')).toBe(false);
    expect(isValidSlug('../bad')).toBe(false);
  });

  it('extracts gallery slugs from full /g/ links, ?s= links, and raw aliases', () => {
    expect(extractGallerySlug('https://gallerycraft.pages.dev/g/motos-domingo')).toBe('motos-domingo');
    expect(extractGallerySlug('https://gallerycraft.pages.dev/?s=x7K9mP')).toBe('x7K9mP');
    expect(extractGallerySlug('/g/boda_2026')).toBe('boda_2026');
    expect(extractGallerySlug('mi-galeria')).toBe('mi-galeria');
    expect(extractGallerySlug('a')).toBeNull();
  });

  it('hashes and verifies per-gallery edit passwords with PBKDF2-SHA256', async () => {
    const hash = await hashEditPassword('mi-clave-segura');
    expect(hash.startsWith('pbkdf2$')).toBe(true);
    expect(hash).not.toContain('mi-clave-segura');
    expect(await verifyEditPassword('mi-clave-segura', hash)).toBe(true);
    expect(await verifyEditPassword('clave-incorrecta', hash)).toBe(false);
    expect(await verifyEditPassword('mi-clave-segura', null)).toBe(false);
  });

  it('upserts, deduplicates, and removes recent studio galleries', () => {
    const a = { slug: 'boda-a', title: 'Boda A', date: '2026-10-18', url: 'https://gallerycraft.pages.dev/g/boda-a', photoCount: 12, updatedAt: '2026-12-22T12:00:00Z' };
    const b = { slug: 'motos-b', title: 'Motos B', date: '2026-11-01', url: 'https://gallerycraft.pages.dev/g/motos-b', photoCount: 40, updatedAt: '2026-12-22T13:00:00Z' };
    const list1 = upsertRecentGallery([], a);
    const list2 = upsertRecentGallery(list1, b);
    expect(list2[0]?.slug).toBe('motos-b');
    const list3 = upsertRecentGallery(list2, { ...a, title: 'Boda A Editada' });
    expect(list3).toHaveLength(2);
    expect(list3[0]?.title).toBe('Boda A Editada');
    expect(removeRecentGallery(list3, 'motos-b')).toHaveLength(1);
  });

  it('validates optional hero_layout presets, defaults to center, and formats Spanish dates', () => {
    expect(resolveHeroLayout(undefined)).toBe('center');
    expect(resolveHeroLayout('unknown')).toBe('center');
    expect(resolveHeroLayout('frame')).toBe('frame');
    expect(formatGalleryDateEs('2026-12-12')).toBe('12 de diciembre de 2026');

    const withLayout = validateManifest({ ...DEMO_MANIFEST, hero_layout: 'editorial' });
    expect(withLayout.ok).toBe(true);
    if (withLayout.ok) expect(withLayout.data.hero_layout).toBe('editorial');

    const withBadLayout = validateManifest({ ...DEMO_MANIFEST, hero_layout: 'bogus' });
    expect(withBadLayout.ok).toBe(false);
  });

  it('supports OneDrive, Dropbox, and Cloudflare R2 / S3 provider helpers', () => {
    const token = encodeOneDriveShareToken('https://1drv.ms/f/s!TestShare');
    expect(token.startsWith('u!')).toBe(true);
    expect(token.includes('=')).toBe(false);

    const dbx = 'https://www.dropbox.com/scl/fi/abc/photo.jpg?rlkey=xyz&dl=0';
    expect(buildDropboxRawUrl(dbx)).toBe('https://www.dropbox.com/scl/fi/abc/photo.jpg?rlkey=xyz&raw=1');
    expect(buildDropboxDownloadUrl(dbx)).toBe('https://www.dropbox.com/scl/fi/abc/photo.jpg?rlkey=xyz&dl=1');

    const xml = '<ListBucketResult><Contents><Key>boda/01.jpg</Key></Contents><Contents><Key>boda/info.txt</Key></Contents></ListBucketResult>';
    const r2Photos = parseS3ListXml(xml, 'https://pub-demo.r2.dev/');
    expect(r2Photos).toHaveLength(1);
    expect(r2Photos[0]?.download_url).toBe('https://pub-demo.r2.dev/boda/01.jpg');

    expect(validateManifest({ ...DEMO_MANIFEST, provider: 'onedrive' }).ok).toBe(true);
    expect(validateManifest({ ...DEMO_MANIFEST, provider: 'dropbox' }).ok).toBe(true);
    expect(validateManifest({ ...DEMO_MANIFEST, provider: 'pcloud' }).ok).toBe(true);
    expect(validateManifest({ ...DEMO_MANIFEST, provider: 'webdav' }).ok).toBe(true);

    expect(extractPcloudCode('https://e.pcloud.link/publink/show?code=XZTest123')).toBe('XZTest123');
    expect(parseNextcloudShareUrl('https://nas.demo.com/s/Token99')).toEqual({
      base: 'https://nas.demo.com',
      token: 'Token99',
    });
    const davXml = '<d:multistatus><d:response><d:href>/public.php/webdav/01.jpg</d:href></d:response></d:multistatus>';
    const davPhotos = parseWebdavPropfindXml(davXml, 'https://nas.demo.com/s/Token99');
    expect(davPhotos).toHaveLength(1);
    expect(davPhotos[0]?.download_url).toBe('https://nas.demo.com/s/Token99/download?path=%2F&files=01.jpg');
  });
});
