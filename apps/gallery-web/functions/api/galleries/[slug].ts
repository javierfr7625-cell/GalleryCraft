import { validateManifest } from '../../../src/lib/schema';
import {
  hashEditPassword,
  isValidEditPassword,
  isValidSlug,
  jsonResponse,
  verifyEditPassword,
  type PagesContext,
} from '../../_shared';

const MAX_MANIFEST_BYTES = 512 * 1024;

/**
 * GET /api/galleries/:slug
 * Public read — clients need ZERO API Key and ZERO password.
 * Never exposes `edit_password_hash`.
 */
export async function onRequestGet(context: PagesContext<{ slug: string }>): Promise<Response> {
  const slug = context.params.slug?.trim() ?? '';
  if (!isValidSlug(slug)) {
    return jsonResponse({ error: 'Invalid gallery slug.' }, 400);
  }

  const row = await context.env.DB.prepare(
    'SELECT title, date, provider, manifest_json, client_password_hash FROM galleries WHERE slug = ?1'
  )
    .bind(slug)
    .first<{
      title: string;
      date: string;
      provider: string;
      manifest_json: string;
      client_password_hash: string | null;
    }>();

  if (!row) {
    return jsonResponse({ error: 'Gallery not found.' }, 404);
  }

  if (row.client_password_hash) {
    return jsonResponse(
      {
        locked: true,
        slug,
        title: row.title,
        date: row.date,
        provider: row.provider,
        error: 'Esta galería está protegida con PIN.',
      },
      401
    );
  }

  return new Response(row.manifest_json, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

/**
 * PUT /api/galleries/:slug
 * Updates an existing gallery only if the caller supplies the matching edit password.
 */
export async function onRequestPut(context: PagesContext<{ slug: string }>): Promise<Response> {
  const slug = context.params.slug?.trim() ?? '';
  if (!isValidSlug(slug)) {
    return jsonResponse({ error: 'Invalid gallery slug.' }, 400);
  }

  let rawBody: string;
  try {
    rawBody = await context.request.text();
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
    editPassword?: unknown;
    clientPassword?: unknown;
    removeClientPassword?: unknown;
  };
  if (!isValidEditPassword(envelope.editPassword)) {
    return jsonResponse({ error: 'Contraseña inválida.' }, 401);
  }

  const row = await context.env.DB.prepare('SELECT edit_password_hash FROM galleries WHERE slug = ?1')
    .bind(slug)
    .first<{ edit_password_hash: string | null }>();

  if (!row) {
    return jsonResponse({ error: 'No se encontró esa galería.' }, 404);
  }
  if (!row.edit_password_hash) {
    return jsonResponse(
      { error: 'Esta galería fue creada antes de activar contraseñas de edición y no puede modificarse.' },
      403
    );
  }

  const matches = await verifyEditPassword(envelope.editPassword, row.edit_password_hash);
  if (!matches) {
    return jsonResponse({ error: 'Contraseña incorrecta.' }, 401);
  }

  const validated = validateManifest(envelope.manifest);
  if (!validated.ok) {
    return jsonResponse({ error: 'Invalid gallery manifest.', details: validated.errors }, 400);
  }

  const manifest = validated.data;
  const folderId =
    typeof (envelope as { driveFolderId?: unknown }).driveFolderId === 'string' &&
    (envelope as { driveFolderId: string }).driveFolderId.trim().length > 0
      ? (envelope as { driveFolderId: string }).driveFolderId.trim()
      : null;

  const rawClientPassword = typeof envelope.clientPassword === 'string' ? envelope.clientPassword : '';
  if (rawClientPassword.length > 0 && !isValidEditPassword(rawClientPassword)) {
    return jsonResponse({ error: 'El PIN de acceso para clientes debe tener al menos 4 caracteres.' }, 400);
  }

  const removeClientPassword = envelope.removeClientPassword === true;
  if (removeClientPassword) {
    await context.env.DB.prepare(
      'UPDATE galleries SET title = ?1, date = ?2, provider = ?3, manifest_json = ?4, drive_folder_id = COALESCE(?5, drive_folder_id), client_password_hash = NULL WHERE slug = ?6'
    )
      .bind(manifest.title, manifest.date, manifest.provider, JSON.stringify(manifest), folderId, slug)
      .run();
  } else if (rawClientPassword.length > 0) {
    const newClientHash = await hashEditPassword(rawClientPassword);
    await context.env.DB.prepare(
      'UPDATE galleries SET title = ?1, date = ?2, provider = ?3, manifest_json = ?4, drive_folder_id = COALESCE(?5, drive_folder_id), client_password_hash = ?6 WHERE slug = ?7'
    )
      .bind(manifest.title, manifest.date, manifest.provider, JSON.stringify(manifest), folderId, newClientHash, slug)
      .run();
  } else {
    await context.env.DB.prepare(
      'UPDATE galleries SET title = ?1, date = ?2, provider = ?3, manifest_json = ?4, drive_folder_id = COALESCE(?5, drive_folder_id) WHERE slug = ?6'
    )
      .bind(manifest.title, manifest.date, manifest.provider, JSON.stringify(manifest), folderId, slug)
      .run();
  }

  const origin = new URL(context.request.url).origin;
  return jsonResponse({ slug, url: `${origin}/g/${slug}`, updated: true }, 200);
}

/**
 * DELETE /api/galleries/:slug
 * Deletes an existing gallery only if the caller supplies the matching edit password.
 */
export async function onRequestDelete(context: PagesContext<{ slug: string }>): Promise<Response> {
  const slug = context.params.slug?.trim() ?? '';
  if (!isValidSlug(slug)) {
    return jsonResponse({ error: 'Invalid gallery slug.' }, 400);
  }

  let parsed: unknown;
  try {
    parsed = await context.request.json();
  } catch {
    return jsonResponse({ error: 'Contraseña requerida en el cuerpo JSON.' }, 400);
  }

  const envelope = (parsed && typeof parsed === 'object' ? parsed : {}) as {
    editPassword?: unknown;
  };
  if (!isValidEditPassword(envelope.editPassword)) {
    return jsonResponse({ error: 'Contraseña inválida.' }, 401);
  }

  const row = await context.env.DB.prepare('SELECT edit_password_hash FROM galleries WHERE slug = ?1')
    .bind(slug)
    .first<{ edit_password_hash: string | null }>();

  if (!row) {
    return jsonResponse({ error: 'No se encontró esa galería.' }, 404);
  }
  if (!row.edit_password_hash) {
    return jsonResponse(
      { error: 'Esta galería fue creada antes de activar contraseñas de edición y no puede eliminarse desde aquí.' },
      403
    );
  }

  const matches = await verifyEditPassword(envelope.editPassword, row.edit_password_hash);
  if (!matches) {
    return jsonResponse({ error: 'Contraseña incorrecta.' }, 401);
  }

  await context.env.DB.prepare('DELETE FROM galleries WHERE slug = ?1').bind(slug).run();
  return jsonResponse({ slug, deleted: true }, 200);
}
