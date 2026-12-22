# GalleryCraft

Open-source, zero-server, zero-database photo gallery delivery platform inspired by and aligned with the **ArtCraft** ecosystem ([`storytold`](https://github.com/storytold)).

- **Zero accounts** for clients — one shareable link (`/?id=...`).
- **Zero hosting costs** — static Astro + React client deploys free to Cloudflare Pages, Vercel, or Netlify.
- **Sovereign storage** — photos live in your own Google Drive, Cloudflare R2/S3, or static host via a single `gallery.json` v1.0 manifest.
- **ArtCraft visual system** — near-black "Viewport" studio theme (`#121316`, `#101014`, `#1e1f22`), 1px `white/15` hairlines, square media frames (`0px`), crisp `3px` controls, `#2d81ff` / `#74aaff` accents, `Archivo` + `Inter` + `Geist Mono`, plus light "Blueprint" toggle.

## Documentation & Governance

| File                        | Purpose                                                        |
|-----------------------------|----------------------------------------------------------------|
| `ARCHITECTURE_ALIGNMENT.md` | Phase 0 research report on `storytold/artcraft` & `lightcraft` |
| `AGENTS.md` / `CLAUDE.md`   | Canonical AI agent rules following `storytold/craft-contrib`   |
| `task.md`                   | Step-by-step milestone tracker across Phases 0–4               |
| `CHANGELOG.md`              | Running record of every change made                            |
| `schemas/gallery.schema.json` | JSON Schema Draft 2020-12 contract for `gallery.json` v1.0   |
| `docs/ATTRIBUTION.md`       | Font, asset, and demo gallery provenance                       |

## Quick Start (Web App & Studio)

```bash
cd apps/gallery-web
npm install
npm test
npm run dev
```

- `/` — Client gallery viewer (`?id=<url-or-drive-id>`), section tabs, masonry/grid toggle, fullscreen Lightbox (zoom/pan/keyboard/swipe), favorites in `localStorage`, WhatsApp & Email export.
- `/studio` — Photographer builder: edit metadata, manage sections, reorder photos, convert local photos to WebP thumbnails in-browser, link Google Drive IDs, validate & export `gallery.json`, and generate shareable WhatsApp links.

## Rust Workspace (Scaffolded)

Aligned with ArtCraft/LightCraft conventions (`rustfmt.toml`, `clippy.toml`, `#![forbid(unsafe_code)]`, strict Clippy lints):

- `crates/gallery-schema` — L0 data contract & strict validator (`chrono`, `serde`, `thiserror`)
- `crates/gallery-providers` — L1 Google Drive ID/URL parser & rate-limit-friendly URL helpers
- `crates/gallery-cli` — CLI validator entrypoint (future MCP entrypoint enforcing `--automation-read-root` / `--automation-write-root`)

> Requires `rustup` / `cargo` to compile and test locally.

## License

Dual-licensed under `MIT OR Apache-2.0`.
