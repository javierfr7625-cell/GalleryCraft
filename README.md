# GalleryCraft

Open-source, **zero-media-hosting** photo gallery delivery platform **inspired by [ArtCraft](https://github.com/storytold)** (`storytold`), backed by a lightweight SQLite metadata database. Turn folders from **Dropbox**, **Google Drive**, **Cloudflare R2 / S3 / Backblaze B2 / Wasabi**, **pCloud**, or **NAS / Nextcloud (WebDAV)** into fast, client-ready galleries with zero client logins.

- **Live Web App**: https://gallerycraft.pages.dev
- **Desktop Portable (Windows x64)**: https://gallerycraft.pages.dev/downloads/GalleryCraft-Desktop-win-x64.zip
- **Live Example Gallery**: https://gallerycraft.pages.dev/?s=gyJSKS
- **Built-in Demo**: https://gallerycraft.pages.dev/g/ejemplo

---

## Why GalleryCraft?

Photographers using **LightCraft** or open-source workflows often hit restrictive storage quotas and paywalls on commercial gallery platforms. Since you already store deliverables in cloud storage or your own NAS, **GalleryCraft** connects directly to your existing folders and generates a custom `/g/<slug>` gallery link in seconds—without duplicating or hosting high-resolution photos on our servers.

## Supported Cloud Providers

| Provider               | Connection Method                                                         | Status      |
|------------------------|---------------------------------------------------------------------------|-------------|
| **Dropbox**            | 1-click OAuth 2.0 PKCE + persistent Desktop session                       | Available   |
| **Google Drive**       | OAuth 2.0 PKCE (`OAUTH PENDING` verification) or API Key / folder link    | Available   |
| **Cloudflare R2 / S3+**| Public S3 `ListObjectsV2` XML (`R2`, `S3`, `B2`, `Wasabi`) or direct URLs | Available   |
| **pCloud**             | Public share link (`u.pcloud.link` / `e.pcloud.link`)                     | Available   |
| **NAS / Nextcloud**    | Public WebDAV share link (`/s/<token>`)                                   | Available   |
| **OneDrive**           | Microsoft Graph OAuth (Entra ID)                                          | Coming Soon |

## Key Features

- **Zero client accounts**: Clients open `/g/<slug>` directly without signing up or logging in.
- **Zero media hosting & lightweight SQLite backend**: High-resolution originals remain in your cloud/NAS — GalleryCraft never stores photos on its servers. A minimal **Cloudflare D1 (SQLite)** database stores only the lightweight manifest, cover preset, and salted PBKDF2-SHA256 edit-password hash (a few KB per gallery, free to run and easy to self-host).
- **Client-side `.zip` download**: Visitors can download the entire gallery as a `.zip` directly in-browser (`fflate`) with zero server bandwidth cost.
- **Customizable covers & pure photo grid**: 6 cover/hero presets (`Center`, `Left`, `Split`, `Frame`, `Rule`, `Classic`), fixed-column masonry & square grid (zero layout reflow while loading), fullscreen `<dialog>` Lightbox with native mobile carousel swipe, next-2 photo preloading, zoom/pan, `localStorage` favorites, WhatsApp/Email export, and `EN / ES` toggle.
- **GalleryCraft Desktop (`v0.2.0`)**: Native Rust + WebView2 (`tao` + `wry`) app embedding the full Studio UI with:
  - **Desktop Home & Local Vault** (`%APPDATA%\GalleryCraft\vault.json`) with cover thumbnails and **1-click Quick Edit** (saved edit passwords).
  - **Link Health Checker & Cleaner** (`Check links` / `Clean broken`) to detect deleted or private folders and clean D1 + local vault in one click.
  - **System-browser PKCE OAuth** for Google Drive and persistent offline **Dropbox** sessions (`refresh_token`).
  - **Live in-app preview** while building galleries.

---

## Quick Start (Web App & Studio)

```bash
cd apps/gallery-web
npm install
npm test
npm run dev
```

- `/` — Multi-cloud landing page, client gallery finder (`?s=<slug>` or `?g=<token>`), visual 3-step showcase, and Desktop download.
- `/g/ejemplo` — Built-in 16-plate editorial demo gallery.
- `/studio` — Photographer Studio: connect Dropbox/Drive/R2/pCloud/NAS, preview live, pick cover & hero layout, set an edit password, and publish `/g/<slug>`.
- `/privacy` & `/terms` — Privacy Policy and Terms of Service.

## Rust Workspace

Aligned with ArtCraft/LightCraft conventions (`rustfmt.toml`, `clippy.toml`, `#![forbid(unsafe_code)]`, strict Clippy lints):

- `crates/gallery-schema` — L0 data contract & validator (`chrono`, `serde`, `thiserror`)
- `crates/gallery-providers` — L1 adapters for `gdrive`, `dropbox`, `onedrive`, `pcloud`, `r2` (S3 XML), `webdav` (Nextcloud/NAS), and compact `?g=` shortlink codec
- `crates/gallery-cli` — CLI validator entrypoint
- `crates/gallery-desktop` — Native Rust + WebView2 (`tao` + `wry` + `include_dir`) desktop studio with local vault & OAuth loopback server

```bash
cargo test --workspace
cargo build --release -p gallery-desktop
```

## Documentation & Governance

| File                          | Purpose                                                        |
|-------------------------------|----------------------------------------------------------------|
| `ARCHITECTURE_ALIGNMENT.md`   | Phase 0 research report on `storytold/artcraft` & `lightcraft` |
| `AGENTS.md` / `CLAUDE.md`     | Canonical AI agent rules following `storytold/craft-contrib`   |
| `task.md`                     | Step-by-step milestone tracker across Phases 0–4               |
| `CHANGELOG.md`                | Running record of every change made                            |
| `schemas/gallery.schema.json` | JSON Schema Draft 2020-12 contract for `gallery.json` v1.0     |
| `docs/ATTRIBUTION.md`         | Font, asset, and demo provenance                       |

## License

Dual-licensed under `MIT OR Apache-2.0`.
