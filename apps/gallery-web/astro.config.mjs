import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

/** Mirrors `functions/g/[slug].ts` during `astro dev` so `/g/<slug>` routes work locally. */
function devGallerySlugFallback() {
  return {
    name: 'gallerycraft-dev-slug-fallback',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? '';
        const match = rawUrl.match(/^\/g\/([a-zA-Z0-9][a-zA-Z0-9_-]{2,48})\/?(?:\?.*)?$/);
        if (match && match[1].toLowerCase() !== 'ejemplo') {
          res.statusCode = 302;
          res.setHeader('Location', `/?s=${encodeURIComponent(match[1])}`);
          res.end();
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  output: 'static',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss(), devGallerySlugFallback()],
    server: {
      proxy: {
        '/api': {
          target: 'https://gallerycraft.pages.dev',
          changeOrigin: true,
          secure: true,
        },
      },
    },
  },
});
