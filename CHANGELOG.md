# Changelog

All notable changes to **GalleryCraft** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Conventional Commits alignment with `storytold/artcraft`.

## [Unreleased]

### Added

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
- `cargo run -p gallery-desktop` / `cargo test --workspace` — **Not run** (`rustup`/`cargo`/`rustc` and a Windows C/C++ linker such as MSVC Build Tools or MinGW-w64 are not installed on this workstation).
- Automated Chrome visual inspection (`http://127.0.0.1:4321/`) — **Not run** (Chrome `DevToolsActivePort` not enabled).
