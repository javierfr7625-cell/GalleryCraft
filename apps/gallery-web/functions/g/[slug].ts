import { isValidSlug, type PagesContext } from '../_shared';

/**
 * GET /g/:slug
 * Clean short-link entrypoint (e.g. https://gallerycraft.pages.dev/g/x7K9m)
 * that redirects cleanly into the static gallery viewer `/?s=<slug>`.
 */
export async function onRequestGet(context: PagesContext<{ slug: string }>): Promise<Response> {
  const slug = context.params.slug?.trim() ?? '';
  const url = new URL(context.request.url);
  if (!isValidSlug(slug)) {
    return Response.redirect(`${url.origin}/`, 302);
  }
  return Response.redirect(`${url.origin}/?s=${encodeURIComponent(slug)}`, 302);
}
