import { jsonResponse, type PagesContext } from '../../_shared';

const DRIVE_ID_RE = /^[A-Za-z0-9_-]{16,80}$/;

/**
 * GET /api/galleries/by-folder?id=<DRIVE_FOLDER_ID>
 * Checks if a Google Drive folder already has a published gallery in D1 so Studio
 * can prompt for the edit password instead of creating a duplicate gallery.
 * Never returns `edit_password_hash` or full photo manifest.
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const folderId = url.searchParams.get('id')?.trim() ?? '';
  if (!DRIVE_ID_RE.test(folderId)) {
    return jsonResponse({ error: 'ID de carpeta de Google Drive inválido.' }, 400);
  }

  const row = await context.env.DB.prepare(
    'SELECT slug, title, edit_password_hash FROM galleries WHERE drive_folder_id = ?1 ORDER BY created_at DESC LIMIT 1'
  )
    .bind(folderId)
    .first<{ slug: string; title: string; edit_password_hash: string | null }>();

  if (!row) {
    return jsonResponse({ exists: false }, 200);
  }

  return jsonResponse(
    {
      exists: true,
      slug: row.slug,
      title: row.title,
      hasPassword: Boolean(row.edit_password_hash),
    },
    200
  );
}
