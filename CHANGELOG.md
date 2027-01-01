# Changelog

All notable changes to **GalleryCraft** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Conventional Commits alignment with `storytold/artcraft`.

## [Unreleased]

### Fixed

- Fixed example gallery (`/g/ejemplo`, `/?s=ejemplo`, `/?id=ejemplo`) getting stuck on "Cargando galería...": `GalleryApp` initialized `loading` to `true` for demo routes and never cleared it when loading `DEMO_MANIFEST`.

## [0.3.3] - 2026-12-27

### Added

- Added a 150 MB disk thumbnail cache (`GET /local/thumb?url=...`, pruned to 135 MB LRU) in `crates/gallery-desktop/src/server.rs` and wired `DriveImage.tsx` to use it automatically in Desktop mode (`?desktop=1`).

### Fixed

- Fixed React hydration error `#418` when opening direct gallery links (`?id=`, `?s=`, `?g=`) by switching `GalleryApp` in `apps/gallery-web/src/pages/index.astro` to `client:only="react"`.

## [0.3.2] - 2026-12-27

### Fixed

- Fixed Google Drive desktop OAuth hanging forever after clicking Continue in Chrome: `wait_for_oauth_code` in `crates/gallery-providers/src/gdrive_client.rs` only accepted `/callback` and returned `204 No Content` for Google's `/oauth/callback` redirect URI. It now accepts both `/callback` (Dropbox) and `/oauth/callback` (Google Drive).

## [0.3.1] - 2026-12-27

### Fixed

- Embedded `GALLERYCRAFT_GDRIVE_CLIENT_ID`, `GALLERYCRAFT_GDRIVE_CLIENT_SECRET`, and `GALLERYCRAFT_DROPBOX_APP_KEY` during the Windows desktop release build so Google Drive and Dropbox OAuth work out of the box without manual `config.json` setup.
- Regenerated `crates/gallery-desktop/assets/icon.ico` as a standard multi-resolution ICO (`16`, `32`, `48`, `64`, `128`, `256` px) so the installer and taskbar display the GalleryCraft logo reliably.

### Added

- Added Desktop auto-update check & silent installer endpoints (`/local/update/check`, `/local/update/install`) in `crates/gallery-desktop/src/server.rs`, update banner in `StudioApp.tsx`, and per-user Inno Setup installer script `installer/gallerycraft.iss` (`GalleryCraft-Desktop-Setup.exe`).
- Added Desktop download context menu in the `LandingHome.tsx` hero button allowing users to pick between the Windows installer (`GalleryCraft-Desktop-Setup.exe`) and the portable archive (`GalleryCraft-Desktop-win-x64.zip`).

## [0.3.0] - 2026-12-25

### Added

- Optional **client PIN lock (`client_password_hash`)** in D1 (`migrations/0004_client_password.sql`), Cloudflare Functions (`POST /api/galleries/:slug/view`, `GET/PUT /api/galleries/:slug`, `POST /api/galleries`, `POST /api/galleries/:slug/unlock`), `StudioApp.tsx` (clearly explained as separate from the photographer's edit password), `GalleryApp.tsx` (brutalist PIN gate before loading photos), and `crates/gallery-desktop/src/vault.rs` (`has_client_pin`).
- Progressive thumbnail-to-HD loading and mobile touch pinch-to-zoom / double-tap zoom in `Lightbox.tsx`.
- Physical rotating ceiling spotlight fixture, breathing dual-layer skylight beams, subtle mezzanine LED strips, back-wall ambient aura, floating dust motes, and corner-split `<clipPath>` spotlight projections in `LandingHome.tsx` and `tokens.css` (honoring `prefers-reduced-motion`).
- `devGallerySlugFallback` Vite middleware in `apps/gallery-web/astro.config.mjs` so `/g/<slug>` routes work in `astro dev` alongside the `/api` proxy to production D1.
- Blocking Rust HTTP fetch adapters (`fetch_pcloud_shared_photos`, `fetch_nextcloud_shared_photos`, `fetch_r2_bucket_photos`, `fetch_dropbox_folder_images`) in `crates/gallery-providers` for full multi-cloud parity with the web client, and updated `README.md` / `GalleryApp.tsx` footer to `zero-media-hosting` + lightweight SQLite metadata wording.

### Fixed

- Removed the 200ms `TopBar` / gallery sub-bar transition lag so fast scrolling never leaves a gap between headers, compacted the gallery sub-bar to a single line on mobile (`flex-nowrap`), and renamed the `.zip` action label to **Descargar / Download**.
- Fixed `?id=<slug>` links (e.g. `/?id=gyJSKS`) returning `Manifest URL did not return valid JSON.` by routing short slugs (< 16 chars) through `fetchGalleryBySlug` in `GalleryApp.tsx`, and suppressed the initial `LandingHome` flash when opening direct gallery links (`?s=`, `?g=`, `?id=`).
- Fixed `/g/ejemplo` 404 console error (`GalleryApp.tsx` handles `?s=ejemplo` locally with `DEMO_MANIFEST`), fixed broken `/demo/*.svg` preview thumbnails in `LandingHome.tsx` step 02, tightened mobile hero spacing (`flex-row` finder, compact typography), and replaced the hero backdrop with `AtriumCrossedLightBackdrop`.

## [0.2.0] - 2026-12-23

### Added

- **Configurable Cover/Hero Layouts & Tighter Gallery Grid**:
  - Added optional `hero_layout` (`center` default, `left`, `split`, `frame`, `editorial`, `classic`) to `schemas/gallery.schema.json`, `apps/gallery-web/src/lib/types.ts`, `schema.ts`, `crates/gallery-schema/src/lib.rs`, and `crates/gallery-providers/src/gdrive_api.rs` (100% backward-compatible with existing D1 galleries — zero DB migration required).
  - Created `apps/gallery-web/src/lib/hero.ts` (`HERO_LAYOUT_OPTIONS`, `resolveHeroLayout`, `formatGalleryDateEs`), `GalleryHero.tsx`, and `HeroLayoutPicker.tsx`.
  - Default `center` hero now renders a full-bleed cover photograph with centered uppercase title, Spanish date (`12 DE DICIEMBRE DE 2026`), outlined **VER GALERÍA** button that smoothly scrolls to `#gallery-grid`, and photographer credit near the bottom edge.
  - Added **Diseño de portada** visual selector in `StudioApp.tsx` Step 2 using the photographer's actual selected cover photo for mini previews.
  - Updated `GalleryApp.tsx` sub-header bar beneath the hero with title + studio on the left and clean icon controls on the right, and tightened gallery grid/masonry gaps (`gap-1` / `sm:gap-1.5`) in both `GalleryApp.tsx` and `LandingHome.tsx`.
  - Shrunk mobile favorite heart button in `GalleryTile.tsx` (`h-6 w-6` / `12px` icon on mobile, `h-8 w-8` on desktop).
  - Made gallery hero presets full-viewport (`h-[calc(100dvh-var(--topbar-h))]`), expanded desktop masonry/grid to 4 columns (`lg:columns-4` / `lg:grid-cols-4`), and removed outer side margins/max-width cap on `#gallery-grid` and the sticky sub-header bar in `GalleryApp.tsx`.
  - Removed all border/ring outlines from photo tiles in `GalleryTile.tsx` (favorite state remains indicated by the filled heart button and header counter).
  - Refactored `StudioApp.tsx` (`/studio`) into a 2-pane studio layout with a sticky left sidebar (`lg+`) and sticky mobile tab strip switching cleanly between **Fotos y fuente**, **Títulos y portada**, and **Publicar**, with a pinned quick **Ir a publicar** button so photographers never have to scroll past all photos.
  - Removed per-photo delete and **Vaciar** buttons in `StudioApp.tsx`; added **Actualizar fotos** button (`handleRefreshPhotos`) that re-syncs directly with Google Drive (preserving the selected cover if still present) so Google Drive stays the single source of truth.
  - Added accessible native `<dialog>` popup (`UnlockDialog.tsx`) triggered immediately when selecting or pasting an already-published Google Drive folder in `/studio`, prompting for the edit password (and preserving `driveFolderId` on unlock so **Actualizar fotos** works immediately).
  - Added symmetric outer margin (`px-1 sm:px-1.5`) to `#gallery-grid` in `GalleryApp.tsx` matching the photo gap, and replaced `space-y-*` with `mb-*` on masonry tiles in `GalleryTile.tsx` so all column tops align evenly.
  - Redesigned the landing hero in `LandingHome.tsx` with an Interstellar-inspired brutalist tesseract corridor (`TesseractBackdrop` layered SVG perspective frames with gradient beams, ambient blue/violet/cyan pools, breathing `gc-tunnel-frame` depth motion honoring `prefers-reduced-motion`, translucent wall/ceiling/floor window panes, and soft wordmark glow); removed the right-edge ruler ticks, the inline SVG **Ejemplo** section, and the temporary `public/showcase/` images. Linked **Ver ejemplo** directly to `/g/ejemplo`.
  - Added static Astro route `apps/gallery-web/src/pages/g/ejemplo.astro` and `demoMode` support in `GalleryApp.tsx` so `/g/ejemplo` opens the built-in `/demo/` editorial gallery (now expanded from 9 to **16 plates**, `01`–`16`) in both local dev and Cloudflare Pages.
  - Set English (`en`) as the default UI language across the entire web app (`BaseLayout.astro`, `i18n.ts` with `localStorage` persistence + live event sync, `TopBar.tsx` `EN/ES` switcher button, `LandingHome.tsx`, `GalleryApp.tsx`, `GalleryHero.tsx`, `GalleryTile.tsx`, `FavoritesBar.tsx`, `Lightbox.tsx`, `SourceModal.tsx`, `SourcePicker.tsx`, `HeroLayoutPicker.tsx`, `UnlockDialog.tsx`, and `StudioApp.tsx`), flattened `/g/ejemplo` (`demo.ts`) into a single section without category tabs, and updated footers to `INSPIRED BY ARTCRAFT`.
  - Added `/privacy` (`src/pages/privacy.astro`) and `/terms` (`src/pages/terms.astro`) legal pages plus footer links in `LandingHome.tsx` and `GalleryApp.tsx` for Google OAuth verification.
  - Added auto-hide scroll behavior to `TopBar.tsx` (`hidden` prop) and `GalleryApp.tsx`: when scrolling down into a gallery, the main header slides out of view and the gallery controls bar docks to `top-0`, reappearing smoothly when scrolling back up.
  - Updated `README.md` with project story, key features, live example link (`https://gallerycraft.pages.dev/?s=gyJSKS`), and current web/desktop workspace overview.
  - Fixed web & mobile UI polish issues: removed the folder/Load button from `TopBar.tsx` (plus unused `SourceModal` wiring in `GalleryApp.tsx`/`LandingHome.tsx`), removed the static `DRIVE` badge in `StudioApp.tsx`, improved mobile topbar spacing, switched hero heights from `100dvh` to `100svh` so mobile browser chrome collapse no longer causes layout jumps, added a portrait-tuned SVG tesseract (`viewBox="0 0 600 900"`) for mobile in `LandingHome.tsx`, and added `scrollbar-gutter: stable` in `tokens.css` to eliminate horizontal page shift on desktop.
  - Switched `crates/gallery-desktop` (`main.rs`, `server.rs`) from `egui` to **Rust + WebView2 (`tao` + `wry` + `include_dir`)**, embedding `apps/gallery-web/dist` directly in the native binary on a local `127.0.0.1` server with `/api/*` proxy to `https://gallerycraft.pages.dev` so the desktop app renders the exact `tokens.css`, Tailwind, and `/studio` UI pixel-for-pixel.
  - Added Desktop Home dashboard (`?desktop=1`) with `%APPDATA%\GalleryCraft\vault.json` (`/local/vault`) saving edit passwords for 1-click **Quick Edit**, plus native system-browser PKCE loopback OAuth (`/local/oauth/start` + `with_new_window_req_handler` delegating external links to the user's browser) so Google Drive sign-in opens in Chrome/default browser instead of a WebView2 popup.
  - Added client-side **Gallery unavailable** fallback in `GalleryApp.tsx` / `DriveImage.tsx` when Google Drive thumbnails fail across all retries (e.g. deleted or private folder), plus **Check links / Clean broken** (`checkDriveFolderStatus`, 1-click **Make public** / **Delete** from D1 + local vault) in Desktop Home (`StudioApp.tsx`).
  - Added **Live preview** overlay (`showPreview` with `GalleryHero` + masonry grid) inside `StudioApp.tsx` so photographers can preview their gallery without leaving the editor, hid the redundant `My Desktop Galleries` block inside the Desktop editor, and updated Desktop **Open gallery** / **Open** links to open `https://gallerycraft.pages.dev` in the user's system browser (`target="_blank"`).
  - Added client-side **All .zip** (`Todo .zip`) download button in `GalleryApp.tsx` backed by `apps/gallery-web/src/lib/zip-download.ts` (`fflate`), packing all gallery photos in-browser with bounded concurrency and progress feedback.
  - Packaged portable Windows x64 release (`GalleryCraft-Desktop-win-x64.zip`, `1.95 MB`) in `apps/gallery-web/public/downloads/` and added a direct **Desktop (Win)** download CTA in `LandingHome.tsx`.
  - Enabled `#![windows_subsystem = "windows"]` in `crates/gallery-desktop/src/main.rs` so `GalleryCraft-Desktop.exe` launches cleanly as a GUI app without opening a console (`cmd`) window.
  - Reordered `LandingHome.tsx` hero so the client finder (**Looking for a gallery?**) sits on top, followed below a subtle divider by **Are you a photographer?** (`Open Studio`, `View Example`, `Desktop (Win)`).
  - Added optional **client access lock (`client_password_hash`)** in D1 (`migrations/0004_client_password.sql`), Cloudflare Functions (`POST /api/galleries/:slug/view`, `GET/PUT /api/galleries/:slug`, `POST /api/galleries`, `POST /api/galleries/:slug/unlock`), `StudioApp.tsx` (clearly explained as separate from the photographer's edit password), and `GalleryApp.tsx` (brutalist password gate before loading photos).
- Enriched the desktop hero atrium in `LandingHome.tsx` and `tokens.css` with a physical rotating ceiling spotlight fixture, breathing dual-layer skylight beams, subtle mezzanine LED strips, back-wall ambient aura, and floating dust motes (honoring `prefers-reduced-motion`).
- Split the desktop mouse-tracking spotlight across individual surface `<clipPath>` regions (back wall, left/right walls, and floor) in `LandingHome.tsx` so light bends realistically across room corners.
- Added `devGallerySlugFallback` Vite middleware in `apps/gallery-web/astro.config.mjs` so `/g/<slug>` routes work in `astro dev` alongside the `/api` proxy to production D1.
- Upgraded `Lightbox.tsx`, `DriveImage.tsx`, and `tokens.css` for mobile fullscreen viewing: replaced mobile arrow buttons with an animated swipe guide pill (`gc-swipe-hint-anim`), added live finger-tracking swipe transitions (`triggerSwipeNavigate`), preloaded the next 2 photos (plus previous 1) at `2000px`, and added a centered loading spinner (`showLoader`) while images load.
  - Added multi-provider support (**OneDrive**, **Dropbox**, **Cloudflare R2 / S3**) across schema (`schemas/gallery.schema.json`, `crates/gallery-schema`, `types.ts`, `schema.ts`), Rust (`crates/gallery-providers/src/{onedrive,dropbox,r2}.rs`), and Web/Desktop Studio (`SourcePicker.tsx`, `providers.ts`, `StudioApp.tsx`).
  - Added 1-click **Dropbox OAuth 2.0 PKCE** sign-in and folder picker for both Web (`dropbox-oauth.ts`, `PUBLIC_DROPBOX_APP_KEY`) and Desktop (`POST /local/oauth/dropbox/start` in `crates/gallery-desktop/src/server.rs`, opening system browser on loopback `127.0.0.1:48123` without storing any client secret).
  - Updated `LandingHome.tsx` hero copy to multi-cloud (removing Drive-only wording) and added visual provider badges with SVG logos for **Google Drive**, **Dropbox**, **OneDrive**, and **Cloudflare R2**; suppressed browser password-manager popups/email autofill in `StudioApp.tsx` and `UnlockDialog.tsx` via `.gc-masked-input`.
  - Redesigned the `How does it work?` section in `LandingHome.tsx` with brutalist `corner-ticks` cards and visual mini-mockups (multi-cloud source picker, live `/demo/` cover + favorites preview, and `/g/` short-link + `.zip` delivery bar).
  - Extended duplicate-folder detection (`findGalleryByDriveFolder` + `UnlockDialog` / Desktop 1-click Quick Edit) to **Dropbox** (`dropbox:<id>`) and **OneDrive** (`onedrive:<url>`), and removed the redundant Drive-only button from Desktop Home.
  - Moved the manual Google Drive visibility note inside the manual-link `<details>` section in `StudioApp.tsx` (since OAuth now detects private folders and offers 1-click Make Public) and updated `PUT /api/galleries/[slug]` (`[slug.ts]`, `providers.ts`) to persist `driveFolderId` on edit.
  - Eliminated masonry column reflow/jumping while photos load (`GalleryApp.tsx` switched from CSS `columns` to fixed-index Flex columns `grid-cols-2 lg:grid-cols-4`), and enabled `include_media_info: true` in `dropbox-oauth.ts` so Dropbox photos store exact dimensions (`width` × `height`).
  - Added persistent offline Dropbox sessions in Desktop (`token_access_type=offline`, saving `dropbox_refresh_token` in `%APPDATA%\GalleryCraft\config.json` and auto-refreshing via `POST /local/oauth/dropbox/refresh` so photographers stay signed in across restarts).
  - Marked **OneDrive** as `Coming Soon` in `SourcePicker.tsx` and `LandingHome.tsx` until Microsoft Graph Entra OAuth is configured, keeping **Google Drive**, **Dropbox**, and **Cloudflare R2 / S3** active.
  - Promoted **Dropbox** to first/default source in `SourcePicker.tsx`, `StudioApp.tsx`, and `LandingHome.tsx`, and marked **Google Drive** as `OAUTH PENDING` while keeping full support for user-supplied API Keys and manual folder links.
  - Added **pCloud** (`pcloud.rs`, `fetchPcloudSharedPhotos`) and **NAS / Nextcloud WebDAV** (`webdav.rs`, `fetchNextcloudSharedPhotos`) public-link providers across schema, Rust crates, and Studio, and expanded the S3-compatible card to cover Cloudflare R2, AWS S3, Backblaze B2, and Wasabi.
  - Added GalleryCraft window logo icon (`gallerycraft-logo-120.png` decoded via `png` crate in `crates/gallery-desktop/src/main.rs`), bumped workspace & web versions to `0.2.0`, and updated `README.md` with full multi-cloud & Desktop documentation.
  - Added dedicated Desktop Studio mode (`?desktop=1` in `TopBar.tsx` and `StudioApp.tsx`, hiding web `GALLERY`/`/` navigation), a full **Desktop Home / Dashboard** (`desktopView === 'home'`) with **+ New Gallery**, **Import existing**, Drive connection status, and gallery cards, plus a persistent local vault (`crates/gallery-desktop/src/vault.rs` in `%APPDATA%\GalleryCraft\vault.json`, exposed at `/local/vault`) for **1-click Quick Edit** without re-typing passwords.
  - Added Vitest coverage for `hero_layout` validation, default fallback, and Spanish date formatting in `tests/core.test.ts`.

- **Phase 0 — ArtCraft Audit & Governance**:
  - Created `ARCHITECTURE_ALIGNMENT.md` summarizing findings from `storytold/artcraft`, `storytold/lightcraft`, `storytold/artcraft-services`, `storytold/craft-conventions`, `storytold/craft-contrib`, `storytold/craft-skills`, `storytold/craft-extensions`, and `storytold/craft-launcher`, including exact ArtCraft visual tokens (`#121316`, `#101014`, `#1e1f22`, `#0a0a0c`, `#060607`, `#f2f1ee`, `#2d81ff`, `#74aaff`, `white/15` hairlines, `Archivo` + `Inter` + `Geist Mono`).
  - Created `AGENTS.md` and `CLAUDE.md` (`@AGENTS.md`) mirroring the `storytold` canonical agent governance structure, adapted to GalleryCraft's Zero-DB architecture, Google Drive rate-limit discipline, accessibility standards, and dual-stack (Astro + React web / Rust crates) layout.
  - Created `task.md`, `CHANGELOG.md`, `README.md`, `rustfmt.toml` (`tab_spaces = 2`, `max_width = 150`), `clippy.toml`, and `docs/ATTRIBUTION.md`.
- **Phase 1 — Data Contract & Rust Workspace Scaffold**:
  - Created `schemas/gallery.schema.json` defining the formal JSON Schema (Draft 2020-12) for `gallery.json` v1.0.
  - Scaffolded `Cargo.toml` workspace with `crates/gallery-schema` (L0 types + validator using `chrono`, `serde`, `thiserror`), `crates/gallery-providers` (L1 Google Drive ID parser & thumbnail/download URL builders), and `crates/gallery-cli` (`validate` command + Rule 18 note for future `mcp` root guards). All crates set `#![forbid(unsafe_code)]` and deny panic/unwrap/expect/todo/unreachable lints.
- **Phase 2 — Web Gallery MVP & Studio Builder (`apps/gallery-web`)**:
  - Built static Astro + React + Tailwind v4 app implementing the ArtCraft brutalist "Viewport" (dark default) and "Blueprint" (light toggle) design system in `src/styles/tokens.css`.
  - Implemented `src/lib/` modules: `types.ts`, `schema.ts`, `providers.ts`, `favorites.ts`, `share.ts`, `webp.ts`, and `demo.ts`.
  - Implemented accessible React components: `TopBar.tsx`, `GalleryApp.tsx`, `Lightbox.tsx` (native `<dialog>` with zoom, pan, keyboard nav, touch swipe, metadata HUD, scroll containment via `overscroll-behavior: contain`), `SourceModal.tsx` (native `<dialog closedby="any">` with pointer-outside fallback), `FavoritesBar.tsx` (filter, batch download, WhatsApp/Email export), and `StudioApp.tsx` (`/studio` builder with metadata editing, section management, photo reordering, in-browser WebP thumbnail generation, Drive link helper, live JSON validation, and WhatsApp link generator).
  - Generated 9 original editorial SVG gallery plates in `public/demo/` and `public/sample-gallery.json` (fallback used because image generation service returned HTTP 503 capacity error).
  - Added Vitest unit tests in `tests/core.test.ts`.

- **Phase 1 & 2 — Compact Share Link Codec (`?g=<token>`)**:
  - Added `apps/gallery-web/src/lib/shortlink.ts` and matching Rust mirror `crates/gallery-providers/src/shortlink.rs` (exported in `lib.rs`).
  - Packs Google Drive IDs using 6-bit Base64url alphabet encoding, strips URL boilerplate (`https://drive.google.com/drive/folders/...`, `https://`), applies a reversible rolling XOR mask so raw Drive IDs are not visually exposed in links, and appends a 1-byte checksum to catch corrupted/truncated links (~56% shorter on typical Drive folder URLs).
  - Updated `providers.ts` (`resolveManifestUrl` decodes `?g=` tokens and honestly explains when a raw `gdrive_folder` link lacks a `gallery.json` file ID), `share.ts` (`buildGalleryShareUrl` emits `?g=` by default), `GalleryApp.tsx` (reads `?g=` with `?id=` backwards compatibility), `SourceModal.tsx`, and `StudioApp.tsx` (live savings badge, toggle, and one-click copy).
  - Documented the wire format and obfuscation-vs-encryption note in `ARCHITECTURE_ALIGNMENT.md` and added optional ultra-short Worker+KV alias (`/?s=x7K9m`) to Phase 4 in `task.md`.
  - Expanded `apps/gallery-web/tests/core.test.ts` with shortlink round-trip, length reduction, tampering/checksum, and folder-resolution tests.

- **Phase 3 — Rust Desktop App & Google Drive Folder Browser**:
  - Added `crates/gallery-providers/src/gdrive_api.rs` implementing RFC 8252 OAuth 2.0 PKCE URL generation (`S256` challenge via `sha2` + `base64`), Google Drive API v3 folder/image listing URL builders and response parsers, `build_manifest_from_folder` (rate-limit-safe separation of `thumb_url` vs `download_url`), `build_folder_share_link` (emits compact `?g=` token), and explicitly labeled `DEMO` preview fixtures. Zero OAuth secrets hardcoded in source (AGENTS.md Rule 13).
  - Added `crates/gallery-desktop` (`eframe`/`egui` native desktop shell aligned with `storytold/artcraft/artcraft-native`) with ArtCraft visual theme tokens (`src/theme.rs`), **Conectar con Google Drive** button, OAuth Client ID setup panel, folder browser, photo list, `gallery.json` exporter, and compact `?g=` link generator (`src/main.rs`).
  - Added `crates/gallery-desktop` to root `Cargo.toml` workspace and added `base64`, `eframe`, `egui`, and `sha2` workspace dependencies.

### Changed

- **Phase 2 — Studio Google-Drive-Only Refinement**:
  - Removed the local drag-and-drop photo dropzone from `apps/gallery-web/src/components/StudioApp.tsx` per user request so `/studio` is focused strictly on Google Drive folders and individual Drive photo links.
- **Phase 2 — Live Drive Folder Resolution on `/` (`?g=`)**:
  - Updated `fetchManifest()` in `apps/gallery-web/src/lib/providers.ts` so opening a compact `?g=` Google Drive folder link on `/` now automatically uses the locally saved `gallerycraft:gdrive-api-key` (if configured in `/studio`) to: (1) load `gallery.json` from inside the folder via CORS-friendly Drive API v3 `alt=media`, or (2) list and display all public images in the folder directly.
  - Shared `GDRIVE_API_KEY_STORAGE` constant between `providers.ts` and `StudioApp.tsx`, clarified the Google Cloud Console hint ("Clave de API", not "Datos de los usuarios"), and added an **Abrir galería** shortcut button in `/studio`.
  - Redesigned `apps/gallery-web/src/components/StudioApp.tsx` into a clean, linear 3-step workflow (**1. Añade tus fotos → 2. Ponle título → 3. Descarga y comparte**), removing technical clutter (`cover_id`, `provider`, raw JSON expanded by default) into a collapsed advanced `<details>` drawer.
  - Added drag-and-drop local photo import with visual cover picker (`★`), reorder arrows, and delete buttons.
  - Fixed confusing Google Drive link behavior: `isDriveFolderUrl()` detects folder links vs individual photo links. Added `parseDriveFolderFiles()` and `fetchPublicDriveFolderPhotos()` in `apps/gallery-web/src/lib/providers.ts` so pasting a public Drive folder URL with a user-supplied API Key (stored only in `localStorage`) loads real folder photos immediately; without an API Key, it shows a clear explanation instead of failing silently.
  - Added unit tests for Drive folder URL detection and Drive API v3 image filtering in `apps/gallery-web/tests/core.test.ts`.

- **Phase 4 (pulled forward) — Optional Zero-DB Cloudflare Worker Proxy (`workers/gdrive-proxy`)**:
  - Created `workers/gdrive-proxy/src/index.ts`, `wrangler.toml`, and `README.md` so end-user clients opening `?g=<token>` links for public Google Drive folders **never** need an API Key or login. The photographer's `GDRIVE_API_KEY` stays strictly in a server-side Wrangler secret (AGENTS.md Rule 13) with 5-minute edge caching (`max-age=300`) and CORS support.
  - Wired `PUBLIC_GDRIVE_PROXY_URL` into `apps/gallery-web/src/lib/providers.ts` as the preferred path before checking any browser-local API Key.

- **Phase 4 (architecture pivot) — Cloudflare Pages + D1 (Minimal SQLite)**:
  - Removed obsolete `workers/gdrive-proxy` per user decision.
  - Added `apps/gallery-web/wrangler.toml`, `apps/gallery-web/migrations/0001_init.sql` (single lightweight `galleries` table storing only metadata + Drive photo IDs — zero photos stored), and Cloudflare Pages Functions:
    - `functions/_shared.ts` (D1 types, slug validation & CSPRNG short slug generator).
    - `functions/api/galleries/index.ts` (`POST /api/galleries` — validates `gallery.json` v1.0, rejects payloads >512 KB, allocates slug or validates custom alias, inserts into D1).
    - `functions/api/galleries/[slug].ts` (`GET /api/galleries/:slug` — serves manifest to clients with **zero API Key** and 60s edge cache).
    - `functions/g/[slug].ts` (`GET /g/:slug` — clean short-link redirect into `/?s=<slug>`).
  - Updated `providers.ts` (`publishGallery`, `fetchGalleryBySlug`, removed Worker proxy branch), `GalleryApp.tsx` (hydrates `?s=<slug>` from D1 first, keeping `?g=`/`?id=` compatibility), `StudioApp.tsx` (Step 3 **Publicar enlace corto** flow with optional custom alias + local `gallery.json` export), and `AGENTS.md` Rule 9.
  - Added slug validation & generation tests in `apps/gallery-web/tests/core.test.ts`.

- **Phase 2 — Resilient Google Drive Thumbnail Loader (`DriveImage`)**:
  - Switched `buildDriveThumbUrl()` to the faster direct CDN endpoint `https://lh3.googleusercontent.com/d/<ID>=w1000` (avoiding the extra 302 redirect and reducing throttling on large ~33 MP photos).
  - Added `buildThumbFallbackChain()` in `providers.ts` and reusable `apps/gallery-web/src/components/DriveImage.tsx` with `referrerPolicy="no-referrer"`, jittered backoff retries across `lh3` / `drive.google.com/thumbnail` sizes (`w1000` → `w640`), and a clean ArtCraft retry card when Google throttles requests.
  - Replaced raw `<img>` tags in `GalleryApp.tsx` (cover, masonry, uniform grid), `Lightbox.tsx`, and `StudioApp.tsx`.

- Configured real Cloudflare D1 database ID (`WEUR` region) in `apps/gallery-web/wrangler.toml` keeping `binding = "DB"`.
- Deployed GalleryCraft live to Cloudflare Pages + Functions (`production` branch, **https://gallerycraft.pages.dev**, HTTP `200`). Remote D1 migration verified (`No migrations to apply`).

- **Phase 2 — Portrait Orientation Fix & 2-Column Mobile Grid**:
  - Updated `parseDriveFolderFiles()` and Drive API query in `providers.ts` to read `imageMediaMetadata.rotation` and swap `width`/`height` for 90°/270° rotated portrait photos.
  - Added `preserveNaturalAspect` in `DriveImage.tsx` so masonry tiles dynamically adopt the decoded image's true `naturalWidth / naturalHeight` ratio (fixing already-published D1 galleries whose raw sensor dimensions were landscape).
  - Updated `GalleryApp.tsx` so both **masonry** and **uniform grid** show **2 columns on mobile** (`columns-2` / `grid-cols-2`, tighter spacing/controls on small screens) and uniform grid uses ArtCraft square tiles (`aspect-square`).
  - Deployed update to Cloudflare Pages production (`https://gallerycraft.pages.dev`).

- **Phase 4 — Per-Gallery Edit Password (`PBKDF2-SHA256`) & Studio Edit Mode**:
  - Added D1 migration `apps/gallery-web/migrations/0002_edit_password.sql` (`edit_password_hash` column).
  - Implemented Web Crypto PBKDF2-SHA256 hashing (`100,000` iterations, 16-byte random salt, constant-time compare) in `functions/_shared.ts`.
  - Protected `POST /api/galleries` (requires `editPassword`), added `POST /api/galleries/:slug/unlock`, and added password-verified `PUT` and `DELETE` handlers in `functions/api/galleries/[slug].ts`. `GET` remains public and never exposes `edit_password_hash`.
  - Added **¿Ya tienes una galería?** unlock flow, **Contraseña de edición** input, **Guardar cambios**, and **Eliminar galería** (with confirmation) to `StudioApp.tsx`.
  - Added `extractGallerySlug()`, `unlockGallery()`, `updateGallery()`, and `deleteGallery()` in `providers.ts` plus unit tests in `tests/core.test.ts`.

- **Phase 2 — Root Landing Page & Gallery Finder (`/`)**:
  - Created `apps/gallery-web/src/components/LandingHome.tsx` so visiting `/` without `?s=`, `?g=`, or `?id=` shows an ArtCraft-styled landing hub with two clear paths: **¿Tienes una galería que encontrar?** (search by alias or paste link) and **¿Eres fotógrafo?** (direct CTA to `/studio`), plus an interactive **Ver ejemplo** demo preview.
  - Updated `GalleryApp.tsx` to show `LandingHome` when no gallery query param is active (and fall back cleanly to `LandingHome` with the error message if a `?s=` slug is not found).

- **Phase 4 — Duplicate Drive Folder Detection & Public Sharing Callout**:
  - Added D1 migration `apps/gallery-web/migrations/0003_drive_folder_id.sql` (`drive_folder_id` column + partial index).
  - Added `GET /api/galleries/by-folder?id=<FOLDER_ID>` (`functions/api/galleries/by-folder.ts`) and duplicate protection (`409` with `existingSlug`) in `POST /api/galleries`.
  - Updated `StudioApp.tsx` so pasting an already-published Drive folder URL automatically opens the **password unlock** panel prefilled with that gallery's slug, and added a prominent amber callout reminding photographers to set Drive folder access to *"Cualquier persona con el enlace" (Lector)*.

- **Phase 3 — First Native Rust Desktop Build & Launch (`gallery-desktop.exe`)**:
  - Installed `stable-x86_64-pc-windows-msvc` (`rustc 1.100.1`, minimal profile) and verified zero-warning compilation with Visual Studio Build Tools 2022.
  - Enabled `chrono` `"clock"` feature in root `Cargo.toml`, fixed `const fn alpha()` in `crates/gallery-desktop/src/theme.rs` for `egui 0.31`, added explicit `f32` suffixes to `Stroke::new` calls, and removed unused `repository` / manifest dependency warnings (`gallery-schema`, `gallery-cli`).
  - Compiled and launched `target/debug/gallery-desktop.exe` (`4.54s` incremental build).

- **Phase 2 — Studio Recent Galleries (`localStorage`, No Passwords Stored)**:
  - Added `apps/gallery-web/src/lib/recent.ts` (`loadRecentGalleries`, `upsertRecentGallery`, `removeRecentGallery`, `saveRecentGalleries`, capped at 12 entries).
  - Updated `StudioApp.tsx` to display **Galerías recientes** stored locally in the browser (`localhost` and production) with quick **Ver**, **Editar** (opens unlock panel pre-filled with the slug — passwords are never stored in `localStorage`), and **×** (remove from list without deleting from D1).
  - Added unit tests in `apps/gallery-web/tests/core.test.ts`.

- **Phase 3 & 4 — Full Live Rust Desktop Client & Offline PWA Thumbnail Cache**:
  - Added `crates/gallery-providers/src/gdrive_client.rs` (`reqwest` with pure-Rust `rustls-tls` + `getrandom`): CSPRNG RFC 7636 PKCE generator, loopback HTTP OAuth callback listener (`127.0.0.1:48123/oauth/callback`) with CSRF `state` verification and ArtCraft dark HTML confirmation page, `exchange_code_for_token`, `fetch_drive_folders`, `fetch_drive_folder_images`, and `publish_gallery_to_d1`.
  - Synced `gallery-providers/src/gdrive.rs` and `gdrive_api.rs` with the web app: `lh3.googleusercontent.com/d/<ID>=w1000` thumbnails and EXIF `rotation` dimension swap for portrait photos.
  - Added `crates/gallery-desktop/src/recents.rs` (`%APPDATA%\GalleryCraft\recent.json`, never stores passwords or tokens) and upgraded `crates/gallery-desktop/src/main.rs` with live **Conectar con Google Drive** OAuth flow (background thread + non-blocking UI), live folder/photo browsing, **Publicar en GalleryCraft** (POST to Cloudflare D1 with edit password & duplicate `drive_folder_id`), **Guardar `gallery.json` local**, browser launch, and recent galleries list.
  - Added Phase 4 PWA files in `apps/gallery-web`: `public/manifest.webmanifest` (installable standalone ArtCraft dark manifest) and `public/sw.js` (bounded 200-item offline thumbnail cache for `lh3.googleusercontent.com`, `drive.google.com/thumbnail`, and `/demo/*`; never caches API mutations or full-res downloads), registered from `src/layouts/BaseLayout.astro`.

- **Removed Demo Data & Demo UI (Kept Asset Files)**:
  - Removed `demo_folders()` / `demo_folder_images()` from `crates/gallery-providers/src/gdrive_api.rs` and removed demo mode/badges from `crates/gallery-desktop/src/main.rs` (starts cleanly disconnected until Google Drive is connected).
  - Removed **"Ver ejemplo"** preview block from `LandingHome.tsx`, **"Cargar Demo"** button from `SourceModal.tsx`, and `DEMO_MANIFEST` fallback from `GalleryApp.tsx`.
  - Kept the image files in `apps/gallery-web/public/demo/` untouched on disk as requested.

- **Phase 3 — Full Web Parity & One-Time Saved Config in `gallery-desktop`**:
  - Added `client_secret` support to `DriveAuthConfig` and `exchange_code_for_token` (required by Google Cloud's "Desktop app" OAuth token endpoint even when PKCE is enabled).
  - Added `fetch_public_folder_images_with_key`, `find_gallery_by_folder`, `unlock_gallery_in_d1`, `update_gallery_in_d1`, and `delete_gallery_in_d1` to `crates/gallery-providers/src/gdrive_client.rs`.
  - Added `crates/gallery-desktop/src/config.rs` storing OAuth Client ID, Client Secret, optional API Key, and web URL locally in `%APPDATA%\GalleryCraft\config.json` (never committed to git).
  - Upgraded `crates/gallery-desktop/src/main.rs` with full `/studio` parity: paste Drive folder URL, public-sharing reminder, automatic duplicate folder check, **¿Ya tienes una galería?** password unlock, **Guardar cambios** (`PUT`), **Eliminar galería** (`DELETE` with confirmation), and recent galleries with **Ver** / **Editar**.

- **Phase 3 — 1-Click Built-in OAuth Support (`option_env!`)**:
  - Updated `crates/gallery-desktop/src/config.rs` and `main.rs` to embed official `GALLERYCRAFT_GDRIVE_CLIENT_ID` / `GALLERYCRAFT_GDRIVE_CLIENT_SECRET` at compile time without ever committing them to git, automatically hiding the developer settings panel for end-user photographers so **Conectar con Google Drive** is truly 1-click.

- **Phase 3 — Guided 4-Step Photographer Onboarding Wizard (`gallery-desktop`)**:
  - Redesigned `crates/gallery-desktop/src/main.rs` into a calm, centered ArtCraft-styled 4-step guided flow (`01 Conectar` → `02 Carpeta` → `03 Título y clave` → `04 Entregar`) so photographers only see one clear task at a time before entering the next step.
  - Keeps **¿Ya tienes una galería?** password unlock, duplicate Drive folder detection, public-access reminder, local `gallery.json` save, and recent galleries accessible cleanly.

- **Fixed `open_in_browser` OAuth URL Truncation on Windows**:
  - Replaced `cmd /C start` with `rundll32 url.dll,FileProtocolHandler` in `crates/gallery-desktop/src/main.rs` so `&` query parameters in Google OAuth URLs are never split by `cmd.exe`.
  - Removed unused `CHROME` constant from `crates/gallery-desktop/src/theme.rs` (0 warnings).

- **Fixed Blurry `=s220` Drive Thumbnails & Upgraded Cover/Lightbox Resolution**:
  - Updated `build_manifest_from_folder()` in `crates/gallery-providers/src/gdrive_api.rs` to always emit `lh3.googleusercontent.com/d/<ID>=w1200` instead of Google Drive API's tiny `=s220` `thumbnailLink`.
  - Updated `buildThumbFallbackChain()` in `providers.ts` and `DriveImage.tsx` (`preferredSize` prop) to automatically upgrade any legacy `=s220` URL stored in D1 to crisp high-res sizes (`1200px` grids, `1800px` hero cover, `2000px` fullscreen Lightbox), while keeping smaller fallback sizes (`1000px` → `640px`) if Google throttles.

- **Phase 2 — Source Picker & 1-Click Google Drive Web OAuth (`GIS`) in `/studio`**:
  - Added `apps/gallery-web/src/components/SourcePicker.tsx` (**Elige tu fuente**): **Google Drive** live with official Drive SVG icon, plus honest *Próximamente* tiles for **Cloudflare R2 / S3**, **OneDrive**, and **Dropbox**.
  - Added `apps/gallery-web/src/lib/gdrive-oauth.ts` using Google Identity Services (`accounts.google.com/gsi/client`, `drive.readonly`, **zero `client_secret` / zero API Key** for photographers) with folder listing and EXIF-aware high-res image loading.
  - Wired `SourcePicker` + **Conectar con Google Drive** + folder browser + collapsed manual URL fallback into Step 1 of `StudioApp.tsx`.
  - Stored `PUBLIC_GDRIVE_WEB_CLIENT_ID` in gitignored `apps/gallery-web/.env` and added `.env.example`.

- **Phase 2 — Drive Folder Search, Pagination, Public/Private Badges & 1-Click Publish**:
  - Updated `listDriveFoldersWithToken()` in `apps/gallery-web/src/lib/gdrive-oauth.ts` to paginate via `nextPageToken` (up to 200 folders) and detect `isPublic` (`permissions` contains `type: "anyone"`).
  - Added `makeDriveFolderPublic()` (`POST .../permissions` with `{ type: "anyone", role: "reader" }`) behind an **explicit confirmation button** (**Hacer pública ahora**) instead of silently exposing private folders on click. Updated OAuth scope to `drive` so permission changes work.
  - Added live **Buscar carpeta...** input and **`PÚBLICA` / `PRIVADA`** badges to the connected Drive folder list in `StudioApp.tsx`.

- **Removed `gallery.json` Download / Paste / Preview UI**:
  - Removed **Descargar `gallery.json`** and the raw JSON `<details>` preview from `StudioApp.tsx`.
  - Removed the **Pegar `gallery.json`** tab from `SourceModal.tsx` (now only opens galleries by link/alias).
  - Removed **Guardar `gallery.json`** button and dead helper from `crates/gallery-desktop/src/main.rs`.

- **Phase 2 — Persist Google Drive Web Session (`localStorage`, 1-hour expiry)**:
  - Saved GIS `access_token` + `expiresAt` in `localStorage` (`loadSavedDriveSession`, `saveDriveSession`, `clearDriveSession` in `gdrive-oauth.ts`) so refreshing `/studio` keeps the photographer connected and auto-loads their Drive folders without re-opening the Google popup. Added **Desconectar** button and automatic cleanup on `401`/expiry.

- **Phase 2 — Pure-Photo Gallery Tiles & Landing "How It Works" + Example**:
  - Created reusable `apps/gallery-web/src/components/GalleryTile.tsx`: removes persistent filename/dimension footers underneath photos so only the photograph is visible. Top-right Heart toggles favorites (always visible when active or on touch; subtle on desktop hover), and desktop hover/focus reveals a clean bottom scrim with **filename + Download** only.
  - Updated `GalleryApp.tsx` to use `GalleryTile` in both **masonry** and **square grid** views (2 columns on mobile, natural vertical/horizontal orientation preserved).
  - Added **¿Cómo funciona?** (3 crisp steps) and an interactive **Ejemplo** gallery preview (using the 6 plates from `public/demo/` with live favorites + Lightbox) directly below the Hero in `LandingHome.tsx`.

### Verification Status

- `python -m json.tool schemas/gallery.schema.json` — **Passed**.
- `python -m json.tool apps/gallery-web/public/sample-gallery.json` — **Passed**.
- Fixed syntax typo in `apps/gallery-web/src/lib/types.ts` (`ValidationResult` changed from `interface` to union `type`).
- `npx tsc --noEmit` — **Passed** (0 errors across `src/`, `tests/`, and `functions/`).
- `npm test` (Vitest) — **Passed** (`14/14` tests in `tests/core.test.ts`, including PBKDF2-SHA256 hash/verify and slug parsing).
- `0002_edit_password.sql` applied to remote D1 (`WEUR`) — **Passed** (`0.55ms`).
- Deployed password-protected edit flow to **https://gallerycraft.pages.dev** — **Passed**.
- `npm run build` (Astro static build) — **Passed** (`/` and `/studio/` built in 2.80s).
- Cross-language `?g=` token parity check (TypeScript vs Python mirror of Rust `shortlink.rs`) — **Passed** (`87` chars → `38` chars, `56%` reduction, exact token `EoYY99RPJ0MuRz6N960tpwBCV5ejB0QCl-eg_g`).
- `cargo test --workspace` — **Passed** (`14/14` unit tests: `gallery-schema` 3/3, `gallery-providers` 11/11).
- `cargo build -p gallery-desktop` — **Passed** (`0` warnings, `0` errors, `4.91s`; launched `target/debug/gallery-desktop.exe`).
- `npx tsc --noEmit` — **Passed** (`0` errors across `src/`, `tests/`, and `functions/`).
- `npm test` (Vitest) — **Passed** (`15/15` tests in `tests/core.test.ts`).
- Web build & Cloudflare deploy — **Skipped intentionally** (per user instruction not to run builds/deploys automatically).
- Automated Chrome visual inspection (`http://127.0.0.1:4321/`) — **Not run** (Chrome `DevToolsActivePort` not enabled).
