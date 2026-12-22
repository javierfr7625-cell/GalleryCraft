# GalleryCraft

Open-source photo gallery delivery platform **inspired by [ArtCraft](https://github.com/storytold)** (`storytold`), built for photographers who already deliver photos via **Google Drive** and want a fast, clean client experience without paywalls or client logins.

- **Live App**: https://gallerycraft.pages.dev
- **Live Example Gallery**: https://gallerycraft.pages.dev/?s=gyJSKS
- **Built-in Demo**: https://gallerycraft.pages.dev/g/ejemplo

---

## Why GalleryCraft?

Photographers using **LightCraft** as a fast, free alternative to traditional photo suites often run into restrictive limits on commercial gallery platforms when sharing client galleries. Since many photographers already upload deliverables to Google Drive anyway, **GalleryCraft** turns a Drive folder directly into a custom, shareable gallery link.

## Key Features

- **No accounts needed**: Neither photographers nor clients have to sign up or log in to view, favorite, or download photos.
- **Easy Google Drive setup**: Sign in with **"Connect Google Drive"** to browse your folders (with 1-click **Make public now** if a folder is private), or paste a folder link with a Drive API key.
- **Sovereign media**: High-resolution originals stay in your Google Drive; GalleryCraft never stores your photos on its servers.
- **Lightweight & cheap to run**: Powered by **Cloudflare Pages + D1 (SQLite)** storing only the gallery slug, basic metadata, cover layout preset, and a salted PBKDF2-SHA256 edit-password hash (just a few kilobytes per gallery). Easy to fork and connect to your own database.
- **Customizable covers & pure photo grid**: 6 cover/hero presets (`Center`, `Left`, `Split`, `Frame`, `Rule`, `Classic`), 4-column desktop / 2-column mobile masonry & square grid, fullscreen `<dialog>` Lightbox (zoom, pan, keyboard nav, touch swipe), `localStorage` favorites, WhatsApp/Email export, and `EN / ES` language toggle.
- **Desktop app (early WIP)**: Native Rust `egui` app in `crates/gallery-desktop` for photographers (under active development).
- **Planned providers**: Future adapters for **Cloudflare R2 / S3**, **OneDrive**, and **Dropbox**.

---

## Quick Start (Web App & Studio)

```bash
cd apps/gallery-web
npm install
npm test
npm run dev
```

- `/` — Landing page & client gallery finder (`?s=<slug>` or `?g=<token>`).
- `/g/ejemplo` — Built-in 16-plate editorial demo gallery.
- `/studio` — Photographer Studio: connect Google Drive, refresh/reorder photos, pick cover photo & hero layout, set an edit password, and publish a short `/g/<slug>` link.
- `/privacy` & `/terms` — Privacy Policy and Terms of Service.

## Rust Workspace

Aligned with ArtCraft/LightCraft conventions (`rustfmt.toml`, `clippy.toml`, `#![forbid(unsafe_code)]`, strict Clippy lints):

- `crates/gallery-schema` — L0 data contract & validator (`chrono`, `serde`, `thiserror`)
- `crates/gallery-providers` — L1 Google Drive OAuth PKCE client, folder scanner, and compact `?g=` shortlink codec
- `crates/gallery-cli` — CLI validator entrypoint
- `crates/gallery-desktop` — Early WIP native `eframe`/`egui` desktop app for photographers

## Documentation & Governance

| File                          | Purpose                                                        |
|-------------------------------|----------------------------------------------------------------|
| `ARCHITECTURE_ALIGNMENT.md`   | Phase 0 research report on `storytold/artcraft` & `lightcraft` |
| `AGENTS.md` / `CLAUDE.md`     | Canonical AI agent rules following `storytold/craft-contrib`   |
| `task.md`                     | Step-by-step milestone tracker across Phases 0–4               |
| `CHANGELOG.md`                | Running record of every change made                            |
| `schemas/gallery.schema.json` | JSON Schema Draft 2020-12 contract for `gallery.json` v1.0     |
| `docs/ATTRIBUTION.md`         | Font, asset, and demo gallery provenance                       |

## License

Dual-licensed under `MIT OR Apache-2.0`.
