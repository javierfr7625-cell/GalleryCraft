import {
  isValidEditPassword,
  isValidSlug,
  jsonResponse,
  verifyEditPassword,
  type PagesContext,
} from '../../../_shared';

/**
 * POST /api/galleries/:slug/unlock
 * Verifies the photographer's edit password and returns the stored manifest
 * so `/studio` can load it for editing.
 */
export async function onRequestPost(context: PagesContext<{ slug: string }>): Promise<Response> {
  const slug = context.params.slug?.trim() ?? '';
  if (!isValidSlug(slug)) {
    return jsonResponse({ error: 'Enlace o alias de galería inválido.' }, 400);
  }

  let parsed: unknown;
  try {
    parsed = await context.request.json();
  } catch {
    return jsonResponse({ error: 'Solicitud JSON inválida.' }, 400);
  }

  const envelope = (parsed && typeof parsed === 'object' ? parsed : {}) as {
    editPassword?: unknown;
  };
  if (!isValidEditPassword(envelope.editPassword)) {
    return jsonResponse({ error: 'Introduce la contraseña de edición (mínimo 4 caracteres).' }, 401);
  }

  const row = await context.env.DB.prepare(
    'SELECT manifest_json, edit_password_hash, client_password_hash FROM galleries WHERE slug = ?1'
  )
    .bind(slug)
    .first<{ manifest_json: string; edit_password_hash: string | null; client_password_hash: string | null }>();

  if (!row) {
    return jsonResponse({ error: `No se encontró ninguna galería "/g/${slug}".` }, 404);
  }
  if (!row.edit_password_hash) {
    return jsonResponse(
      { error: 'Esta galería se creó antes de activar contraseñas de edición y es de solo lectura.' },
      403
    );
  }

  const matches = await verifyEditPassword(envelope.editPassword, row.edit_password_hash);
  if (!matches) {
    return jsonResponse({ error: 'Contraseña incorrecta.' }, 401);
  }

  let manifest: unknown;
  try {
    manifest = JSON.parse(row.manifest_json);
  } catch {
    return jsonResponse({ error: 'El manifiesto almacenado está dañado.' }, 500);
  }

  const origin = new URL(context.request.url).origin;
  return jsonResponse({
    slug,
    url: `${origin}/g/${slug}`,
    manifest,
    hasClientPassword: Boolean(row.client_password_hash),
  });
}
