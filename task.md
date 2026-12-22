# GalleryCraft — Task Tracker (`task.md`)

Legend: `[x]` Done · `[/]` In Progress · `[ ]` Pending · `[!]` Blocked / Requires Tooling

## Phase 0 — ArtCraft Audit & Agent Governance

- [x] Read and analyze `Especificacion y Blueprint de Orquestacion - GalleryCraft.pdf`
- [x] Inspect `github.com/storytold` repositories (`artcraft`, `lightcraft`, `artcraft-services`, `craft-conventions`, `craft-contrib`, `craft-skills`, `craft-extensions`, `craft-launcher`)
- [x] Analyze `AGENTS.md`, `CLAUDE.md`, `Cargo.toml`, `rustfmt.toml`, `clippy.toml`, and recent commits
- [x] Extract ArtCraft visual design tokens (`artcraft-native/src/theme.rs` & `artcraft-website-next/src/app/globals.css`)
- [x] Write `ARCHITECTURE_ALIGNMENT.md`
- [x] Create `AGENTS.md` and `CLAUDE.md` adapted to GalleryCraft
- [x] Create `task.md`, `CHANGELOG.md`, `rustfmt.toml`, `clippy.toml`, and `docs/ATTRIBUTION.md`

## Phase 1 — Data Contract & Provider Foundations

- [x] Define formal `schemas/gallery.schema.json` (v1.0 contract matching PDF blueprint)
- [x] Scaffold Rust workspace (`Cargo.toml`, `crates/gallery-schema`, `crates/gallery-providers`, `crates/gallery-cli`) aligned with ArtCraft conventions
- [ ] Verify live Google Drive public folder read proof-of-concept with real folder ID (requires user Drive folder URL/ID)
- [x] Compile and run `cargo test --workspace` (`gallery-schema` 3/3, `gallery-providers` 7/7 — 0 warnings)
- [x] Install Rust toolchain (`rustc 1.100.1` MSVC minimal) + Visual Studio Build Tools 2022 and launch `target\debug\gallery-desktop.exe`

## Phase 2 — Web Gallery MVP (Astro + React, Zero-DB, ArtCraft Style)

- [x] Scaffold `apps/gallery-web` (Astro + React + Tailwind v4 + TypeScript strict)
- [x] Implement ArtCraft design tokens (`src/styles/tokens.css`) — dark "Viewport" default + light "Blueprint" toggle
- [x] Implement Google Drive / R2 / JSON URL / pasted JSON / DEMO loader (`?id=...`) with rate-limit discipline
- [x] Implement responsive Gallery Viewer (section tabs, grid/masonry toggle, lazy loading, aspect-ratio reservation, `fetchpriority="high"` on hero cover)
- [x] Implement fullscreen native `<dialog>` Lightbox (zoom, pan, keyboard nav, touch swipe, metadata HUD, explicit original download)
- [x] Implement Favorites (`localStorage`), filter view, multi-download queue, and WhatsApp/Email export
- [x] Implement interactive `/studio` Gallery Builder (edit metadata, manage sections, reorder photos, local WebP thumbnail export, Google Drive link helper, emit `gallery.json`, generate WhatsApp share link)
- [x] Implement compact reversible `?g=<token>` shortlink codec (6-bit packed Drive IDs, checksum, light obfuscation) in both TypeScript (`src/lib/shortlink.ts`) and Rust (`crates/gallery-providers/src/shortlink.rs`)
- [x] Generate 9 original editorial SVG gallery plates in `public/demo/` and `public/sample-gallery.json`
- [x] Add unit tests (`tests/core.test.ts` — 7/7 passing) and verify `astro build` (2 static routes built)
- [!] Automated Chrome visual inspection (blocked: `DevToolsActivePort` not active; preview server running on `http://127.0.0.1:4321/`)

## Phase 3 — Desktop App (Rust / Tauri)

- [x] Add Google Drive OAuth 2.0 PKCE & Drive API v3 folder browser module (`crates/gallery-providers/src/gdrive_api.rs`)
- [x] Scaffold ArtCraft-styled native `egui` desktop app (`crates/gallery-desktop`) with "Conectar con Google Drive" button, folder browser, `gallery.json` export, and `?g=` shortlink generator (explicit `DEMO` mode until OAuth Client ID is provided)
- [x] Verify `gallery-desktop` native Windows GUI compiles and launches cleanly (`eframe`/`egui` with ArtCraft dark theme)
- [x] Wire live loopback HTTP listener (`127.0.0.1:48123/oauth/callback`) + CSPRNG PKCE verifier (`getrandom`) + Drive API token exchange (`reqwest` + `rustls`) + live D1 publishing in `gallery-desktop`
- [x] Add local recent galleries persistence (`%APPDATA%\GalleryCraft\recent.json`) and local `gallery.json` save in `gallery-desktop`
- [x] Add EXIF `rotation` swap (portrait photos) and `lh3.googleusercontent.com` direct thumbnails in Rust `gallery-providers`
- [x] Overhaul `gallery-desktop` UI & full feature parity with web Studio (left sidebar navigation, 6 cover/hero layout presets + live cover preview, folder search & `PÚBLICA`/`PRIVADA` badge + 1-click make-public, photo thumbnail previews + **Actualizar fotos** sync, duplicate-folder unlock modal, and EN/ES language toggle)

## Phase 4 — Cloudflare D1, Offline PWA & R2 / S3

- [x] Replace Worker proxy with **Cloudflare Pages + D1 (SQLite)** minimal metadata backend (`wrangler.toml`, `migrations/0001_init.sql`, `0002_edit_password.sql`, `0003_drive_folder_id.sql`)
- [x] Wire `/studio` ("Publicar enlace corto", edit password, duplicate Drive folder check, recent galleries) and `/` (`LandingHome` + `?s=<slug>`) to D1
- [x] Create D1 database (`gallerycraft-db`, region `WEUR`) and deploy live to Cloudflare Pages (`https://gallerycraft.pages.dev`)
- [x] Add Service Worker lightweight thumbnail cache (`public/sw.js`) + Web App Manifest (`public/manifest.webmanifest`) for mobile home screen install
- [x] Redesign gallery tiles (`GalleryTile.tsx`: pure photo, hover filename + download on desktop, top-right heart) and add "¿Cómo funciona?" + interactive "Ejemplo" sections to `LandingHome.tsx`
- [x] Add configurable cover/hero presets (`hero_layout` defaulting to centered full-bleed `center`, `HeroLayoutPicker` in `/studio`), tighter grid spacing (`gap-1`/`sm:gap-1.5`), and compact mobile heart button
- [x] Refactor `/studio` (`StudioApp.tsx`) with sticky left sidebar (desktop) and sticky tab bar (mobile) separating Fotos, Títulos y portada, and Publicar
- [ ] Implement optional Cloudflare R2 / S3 publisher adapter in `gallery-providers`
- [ ] Prepare MIT/Apache-2.0 release checklist and live demo for ArtCraft community proposal
