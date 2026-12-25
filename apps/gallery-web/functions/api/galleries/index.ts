import { validateManifest } from '../../../src/lib/schema';
import {
  generateShortSlug,
  hashEditPassword,
  isValidEditPassword,
  isValidSlug,
  jsonResponse,
  type PagesContext,
} from '../../_shared';

const MAX_MANIFEST_BYTES = 512 * 1024; // 512 KB cap (~2,500 photos per gallery)
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{16,80}$/;

/**
 * POST /api/galleries
 * Saves a validated gallery.json v1.0 manifest in Cloudflare D1 (SQLite) protected
 * by a PBKDF2-SHA256 hashed edit password, and returns `/g/<slug>`.
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ error: 'Could not read request body.' }, 400);
  }

  if (rawBody.length > MAX_MANIFEST_BYTES) {
    return jsonResponse({ error: 'Gallery payload exceeds 512 KB limit.' }, 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
  }

  const envelope = (parsed && typeof parsed === 'object' ? parsed : {}) as {
    manifest?: unknown;
    slug?: unknown;
    editPassword?: unknown;
    clientPassword?: unknown;
    driveFolderId?: unknown;
  };

  if (!isValidEditPassword(envelope.editPassword)) {
    return jsonResponse({ error: 'Asigna una contraseña de edición de al menos 4 caracteres.' }, 400);
  }

  const rawClientPassword = typeof envelope.clientPassword === 'string' ? envelope.clientPassword : '';
  if (rawClientPassword.length > 0 && !isValidEditPassword(rawClientPassword)) {
    return jsonResponse({ error: 'El PIN de acceso para clientes debe tener al menos 4 caracteres.' }, 400);
  }

  const driveFolderId =
    typeof envelope.driveFolderId === 'string' && DRIVE_ID_RE.test(envelope.driveFolderId.trim())
      ? envelope.driveFolderId.trim()
      : null;

  if (driveFolderId) {
    const existingByFolder = await env.DB.prepare(
      'SELECT slug, title FROM galleries WHERE drive_folder_id = ?1 LIMIT 1'
    )
      .bind(driveFolderId)
      .first<{ slug: string; title: string }>();
    if (existingByFolder) {
      return jsonResponse(
        {
          error: `Ya existe una galería para esta carpeta de Drive (/g/${existingByFolder.slug}). Introduce tu contraseña para editarla en lugar de duplicarla.`,
          existingSlug: existingByFolder.slug,
        },
        409
      );
    }
  }

  const validated = validateManifest(envelope.manifest ?? parsed);
  if (!validated.ok) {
    return jsonResponse({ error: 'Invalid gallery manifest.', details: validated.errors }, 400);
  }

  const manifest = validated.data;
  let slug = '';
  if (typeof envelope.slug === 'string' && envelope.slug.trim().length > 0) {
    const requested = envelope.slug.trim();
    if (!isValidSlug(requested)) {
      return jsonResponse({ error: 'El alias debe tener entre 3 y 49 caracteres (letras, números, - o _).' }, 400);
    }
    const existing = await env.DB.prepare('SELECT slug FROM galleries WHERE slug = ?1').bind(requested).first();
    if (existing) {
      return jsonResponse({ error: 'Ese enlace corto ya existe. Elige otro nombre o déjalo vacío para generar uno automático.' }, 409);
    }
    slug = requested;
  } else {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = generateShortSlug(6);
      const existing = await env.DB.prepare('SELECT slug FROM galleries WHERE slug = ?1').bind(candidate).first();
      if (!existing) {
        slug = candidate;
        break;
      }
    }
    if (!slug) {
      return jsonResponse({ error: 'Could not allocate a unique short slug.' }, 500);
    }
  }

  const passwordHash = await hashEditPassword(envelope.editPassword);
  const clientPasswordHash = rawClientPassword.length > 0 ? await hashEditPassword(rawClientPassword) : null;
  const manifestJson = JSON.stringify(manifest);
  await env.DB.prepare(
    'INSERT INTO galleries (slug, title, date, provider, manifest_json, edit_password_hash, client_password_hash, drive_folder_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)'
  )
    .bind(slug, manifest.title, manifest.date, manifest.provider, manifestJson, passwordHash, clientPasswordHash, driveFolderId)
    .run();

  const origin = new URL(request.url).origin;
  return jsonResponse(
    {
      slug,
      url: `${origin}/g/${slug}`,
    },
    201
  );
}
