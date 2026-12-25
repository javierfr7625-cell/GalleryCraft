import {
  isValidEditPassword,
  isValidSlug,
  jsonResponse,
  verifyEditPassword,
  type PagesContext,
} from '../../../_shared';

/**
 * POST /api/galleries/:slug/view
 * Unlocks a client-protected gallery when a visitor supplies the matching
 * client access password (separate from the photographer's edit password).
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
    clientPassword?: unknown;
  };
  if (!isValidEditPassword(envelope.clientPassword)) {
    return jsonResponse({ error: 'Introduce el PIN de acceso (mínimo 4 caracteres).' }, 401);
  }

  const row = await context.env.DB.prepare(
    'SELECT manifest_json, client_password_hash FROM galleries WHERE slug = ?1'
  )
    .bind(slug)
    .first<{ manifest_json: string; client_password_hash: string | null }>();

  if (!row) {
    return jsonResponse({ error: `No se encontró ninguna galería "/g/${slug}".` }, 404);
  }

  if (row.client_password_hash) {
    const matches = await verifyEditPassword(envelope.clientPassword, row.client_password_hash);
    if (!matches) {
      return jsonResponse({ error: 'PIN incorrecto.' }, 401);
    }
  }

  return new Response(row.manifest_json, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  });
}
