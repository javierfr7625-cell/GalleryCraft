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
- [!] Compile and run `cargo test --workspace` (not installed locally: `cargo` / `rustc` missing)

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
- [!] Install Rust toolchain (`rustup`, `cargo`, `rustc`) + C/C++ linker (`MSVC Build Tools` or `MinGW-w64`) on workstation
- [ ] Wire live loopback HTTP listener (`127.0.0.1:48123/oauth/callback`) + CSPRNG PKCE verifier + Drive API token exchange in `gallery-desktop`
- [ ] Implement WebP thumbnail generation & EXIF dimension extraction in `gallery-media`
- [ ] Connect native folder picker, drag-and-drop ordering, and direct `gallery.json` export

## Phase 4 — Offline PWA & Cloudflare R2 / S3

- [x] Replace Worker proxy with **Cloudflare Pages + D1 (SQLite)** minimal metadata backend (`wrangler.toml`, `migrations/0001_init.sql`, `POST /api/galleries`, `GET /api/galleries/:slug`, `GET /g/:slug`)
- [x] Wire `/studio` ("Publicar enlace corto") and `/` (`?s=<slug>`) to D1 so end clients need zero API Key and zero login
- [x] Create D1 database (`gallerycraft-db`, region `WEUR`), configure `wrangler.toml`, and deploy live to Cloudflare Pages (`https://068a2491.gallerycraft.pages.dev`)
- [ ] Add Service Worker lightweight thumbnail cache + Web App Manifest for mobile home screen install
- [ ] Implement optional Cloudflare R2 / S3 publisher adapter in `gallery-providers`
- [ ] Prepare MIT/Apache-2.0 release checklist and live demo for ArtCraft community proposal
