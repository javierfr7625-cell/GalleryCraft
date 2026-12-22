# GalleryCraft — Architecture Alignment with ArtCraft (`storytold`)

> Deliverable for **Phase 0 (Audit)** of the GalleryCraft specification blueprint.
> Research conducted directly against public repositories in [`github.com/storytold`](https://github.com/storytold).

## 1. Repositories Audited

| Repository                      | Purpose                                                    | Relevant Artifacts Reviewed                                  |
|---------------------------------|------------------------------------------------------------|--------------------------------------------------------------|
| `storytold/artcraft`            | Desktop app (Tauri + React + pure-Rust `artcraft-native`)  | `AGENTS.md`, `CLAUDE.md`, `Cargo.toml`, `rustfmt.toml`, `artcraft-native/src/theme.rs`, recent commits |
| `storytold/lightcraft`          | Pure-Rust non-destructive photo library & RAW developer    | `AGENTS.md`, `CLAUDE.md`, `Cargo.toml`, `clippy.toml`, `rustfmt.toml`, `crates/` & `apps/` layout, `crates/ui-egui/src/theme.rs` |
| `storytold/artcraft-services`   | Backend monorepo, HTTP API, workers, Next.js web frontends | `AGENTS.md`, `frontend/apps/artcraft-website-next/src/app/globals.css`, `layout.tsx` |
| `storytold/craft-conventions`   | Shared coding practices, style guides, preferred crates    | `rust.md`, `README.md`, `craft_id.md`                        |
| `storytold/craft-contrib`       | Central governance standards & shared `app-agents.md`      | `standards/app-agents.md`, `standards/house-rules-rust.md`   |
| `storytold/craft-skills`        | Shared agentic development skills corpus                   | `AGENTS.md`, `README.md`                                     |
| `storytold/craft-extensions`    | Shared themes, plug-ins, and resources                     | `AGENTS.md`, `crates/` (`ext-core`, `ext-store`)             |
| `storytold/craft-launcher`      | Native app launcher for the Craft Suite                    | Root structure & `AGENTS.md`                                 |

## 2. Key Architectural Findings

### 2.1 Shared Agent Governance (`AGENTS.md` & `CLAUDE.md`)

Every modern `storytold` repository enforces a single canonical `AGENTS.md` synced from `storytold/craft-contrib/standards/app-agents.md` with an embedded HTML marker (`<!-- craft-agents:start ... -->`), followed by a repository-specific `## This repository` section covering:

- Where the shared rules meet the repo (explicit documented exceptions).
- Directory layout and crate layering.
- Verification commands and CI checks.
- Module/unsafe allowlist and attribution file path.

`CLAUDE.md` in both `artcraft` and `lightcraft` contains literally one line:

```markdown
@AGENTS.md
```

This guarantees all AI coding assistants share one single source of truth without drift.

### 2.2 Workspace Layering Pattern (Core Logic vs UI vs CLI/MCP)

`lightcraft` organizes its Rust workspace with strict downward dependency layers:

```text
L0  Foundation     (geom, color, raster, fetch, sysmem, wincolor)
L1  Domain/Codecs  (raw, codecs, meta, develop, slideshow, ...)
L2  Pipeline       (pipeline, lensdb)
L3  Data/GPU       (catalog, gpu, preview, ...)
L4  Engine         (engine — all mutations go through registered commands)
L5  Presentation   (ui-egui, mcp)
Apps               (<app>, <app>-cli, <app>-web)
Tooling            (xtask)
```

For **GalleryCraft**, we mirror this exact separation cleanly:

```text
L0  gallery-schema     (types, gallery.json v1.0 contract, strict validation)
L1  gallery-providers  (local folder scan, Google Drive public parser, R2/S3 adapter)
L2  gallery-media      (WebP thumbnailing & dimensions)
L4  gallery-engine     (command surface for creating/editing/exporting galleries)
Apps:
  apps/gallery-web     (Astro + React + Tailwind v4 zero-DB static client viewer)
  apps/gallery-cli     (CLI + future MCP entrypoint with read/write root guards)
  apps/gallery-desktop (Desktop shell — see §2.3 note on Tauri vs egui)
```

### 2.3 Tauri vs Pure-Rust (`egui`/`GPUI`) Alignment Note

A crucial nuance discovered by auditing the actual repos:

- **Craft Suite rule 11** (`lightcraft`, `craft-contrib/standards/house-rules-rust.md`): native Craft apps MUST be pure Rust with no handwritten JS/TS, Tauri, Electron, or webview.
- **`storytold/artcraft` exception**: the shipped `artcraft` desktop app keeps Tauri (`crates/desktop/artcraft`) + React (`frontend/`), while `artcraft-native/` provides a pure-Rust `egui` port over the same Rust crates.
- **`craft-conventions/rust.md`** also notes `GPUI` as a preferred default for brand-new native desktop UI, while `lightcraft` and `artcraft-native` use `egui` (`0.37`).
- **GalleryCraft decision**: Because the project specification PDF explicitly defines **Rust/Tauri** for the desktop app and **Astro + React** for the zero-DB static client web app, we follow the `storytold/artcraft` pattern: keep all domain logic in pure-Rust crates (`crates/gallery-*`) with zero UI coupling, keep `apps/gallery-web` as the static client web app (Astro + React), and leave `apps/gallery-desktop` decoupled so it can wrap `gallery-engine` with either Tauri or pure-Rust `egui` in the future.

### 2.4 Rust Conventions, Lints, and Error Handling

- **Formatting (`rustfmt.toml`)**:
  - `artcraft` & `artcraft-services`: 2-space indentation (`tab_spaces = 2`), `max_width = 150`.
  - `lightcraft`: `max_width = 150`, `use_small_heuristics = "Max"`.
- **Linting (`clippy.toml` & `[workspace.lints]`)**:
  - `unsafe_code = "deny"` at workspace level.
  - `cognitive_complexity = "deny"`, `too_many_arguments = "deny"`, `wildcard_imports = "deny"`.
  - `allow-unwrap-in-tests = true`, `allow-expect-in-tests = true`, `allow-panic-in-tests = true`, `allow-indexing-slicing-in-tests = true`.
  - Production crate roots deny `clippy::unwrap_used`, `clippy::expect_used`, `clippy::panic`, `clippy::unimplemented`, `clippy::todo`, `clippy::unreachable`.
- **Dates**: `lightcraft` and `app-agents.md` standardize on `chrono`; `craft-conventions/rust.md` notes `jiff` for new timezone-aware work. No hand-rolled calendar math.
- **Logging**: Use `log` macros (`log::info!`, `log::warn!`, `log::error!`), never `println!` / `eprintln!` outside tests.
- **File layout (top-to-bottom)**: imports -> constants -> outer structs/enums before inner -> API types in `Request`, `Response`, `Error` order -> `impl` constructors, public methods, then private helpers below callers.
- **`mod.rs`**: Declarations and re-exports only (no logic/structs/tests in `mod.rs`).
- **Markdown tables**: Space-padded columns for clean plain-text readability.

### 2.5 Commit History Style

From auditing recent commits on `storytold/artcraft` and `storytold/lightcraft`:

- `artcraft` uses scoped imperative / Conventional-style prefixes:
  - `packaging(macos): use [[ for bash tests (SonarCloud S7688)`
  - `ci: remove host TIFF headers before installing RISC-V dependencies (#3120)`
  - `Docs: cross-link the public Craft apps (#3096)`
- `lightcraft` uses PR merge commits and concise issue-linked summaries (`#5998: masks share a snapshot grid's bytes instead of copying them`).
- **GalleryCraft convention**: Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `test:`) with optional scope (`feat(web): ...`, `feat(schema): ...`, `docs(agents): ...`).

## 3. Authentic ArtCraft Visual Design System

Extracted directly from `storytold/artcraft/artcraft-native/src/theme.rs` and `storytold/artcraft-services/frontend/apps/artcraft-website-next/src/app/globals.css`:

| Token            | Dark ("Viewport" — default) | Light ("Blueprint")          | Usage                                     |
|------------------|-----------------------------|------------------------------|-------------------------------------------|
| `--bg`           | `#121316`                   | `#f2f1ee`                    | Main canvas / page background             |
| `--panel`        | `#101014`                   | `#faf9f7`                    | Top bar, side panels, modals, lightbox    |
| `--controls`     | `#1e1f22`                   | `#e9e8e4`                    | Toolbar controls, pills, secondary fills  |
| `--chrome`       | `#0a0a0c`                   | `#e4e2dc`                    | Deep window chrome                        |
| `--sunken`       | `#060607`                   | `#e2e0da`                    | Inputs, code wells, dark preview wells    |
| `--ink`          | `#f2f1ee`                   | `#101014`                    | Primary body text                         |
| `--ink-strong`   | `#ffffff`                   | `#000000`                    | Active headings, emphasis                 |
| `--muted`        | `rgba(242, 241, 238, 0.60)` | `rgba(16, 16, 20, 0.62)`     | Secondary text, placeholders              |
| `--faint`        | `rgba(242, 241, 238, 0.40)` | `rgba(16, 16, 20, 0.42)`     | Counters, micro-captions                  |
| `--line`         | `rgba(255, 255, 255, 0.15)` | `rgba(16, 16, 20, 0.16)`     | 1px structural hairlines                  |
| `--line-strong`  | `rgba(242, 241, 238, 0.40)` | `rgba(16, 16, 20, 0.40)`     | Outlined buttons, corner ticks, hover     |
| `--accent`       | `#2d81ff`                   | `#2d81ff`                    | Brand blue (large shapes, active rings)   |
| `--accent-400`   | `#59a7ff`                   | `#2d81ff`                    | Progress bars, selection indicators       |
| `--accent-ink`   | `#74aaff`                   | `#1659c4`                    | AA-contrast-safe blue text & focus rings  |
| `--invert-bg`    | `#ffffff`                   | `#101014`                    | Primary CTA inverted block                |
| `--invert-fg`    | `#0b0b0c`                   | `#f2f1ee`                    | Primary CTA text                          |
| `--danger`       | `#f87171`                   | `#b3261e`                    | Error / destructive text                  |
| `--badge-warn`   | `#ffc14d`                   | `#b45309`                    | Status badges (BETA / DEMO / LOCAL)       |

### Shape & Typography Signature

- **Corners**: Large surfaces (panels, cards, gallery photo tiles, lightbox frames) stay **square (`0px`)**. Pressable controls (buttons, inputs, badges) use **sharp `3px` radius** in app chrome (`artcraft-native`) or crisp `0px` in blueprint editorial web (`artcraft-website-next`). We use `0px` on surfaces/tiles and `3px` on interactive studio controls.
- **Hairlines**: 1px `var(--line)` dividers organize the entire interface with minimal drop shadows.
- **Typography**:
  - Display: **Archivo** variable (`wght: 620`, `wdth: 118%`) for bold industrial-grotesque titles.
  - Body: **Inter** (400 / 500 / 600) for legible UI copy.
  - HUD / Metadata: **Geist Mono** (400 / 500 / 650), uppercase `11px`, `0.15em` tracking (`.hud-label`) and `0.12em` for mono buttons/section labels.

## 4. Environment Check & Step-by-Step Execution Strategy

Current local workstation toolchain:

| Tool    | Status         | Impact                                                            |
|---------|----------------|-------------------------------------------------------------------|
| `git`   | Installed      | Repository versioning available                                   |
| `node`  | Installed      | Astro + React web app (`apps/gallery-web`) can run & build now    |
| `npm`   | Installed      | Dependency installation & scripts ready                           |
| `pnpm`  | Installed      | Available if needed                                               |
| `python`| Installed      | Utility / schema validation scripts available                     |
| `cargo` | **Not found**  | Rust compilation cannot run locally until `rustup` is installed   |
| `rustc` | **Not found**  | Rust desktop/CLI builds are scaffolded cleanly for later compile  |

Therefore, to deliver a **functional, ArtCraft-styled GalleryCraft app step by step** right now:

1. Establish `AGENTS.md`, `CLAUDE.md`, `ARCHITECTURE_ALIGNMENT.md`, `task.md`, `CHANGELOG.md`, `schemas/gallery.schema.json`, `rustfmt.toml`, and `clippy.toml`.
2. Build **Phase 2 (`apps/gallery-web` — Astro + React + Tailwind v4)** as a fully working static zero-DB web app featuring:
   - Exact ArtCraft brutalist dark "Viewport" theme (with optional light "Blueprint" toggle).
   - Live `gallery.json` loader supporting `?id=<gdrive-folder-or-json-url>`, pasted JSON, direct Drive folder URL, and a rich built-in sample gallery so the app works immediately out of the box.
   - Sectioned responsive grid / masonry toggle with lazy loading and keyboard-accessible focus states.
   - Fullscreen Lightbox with zoom, pan, keyboard shortcuts (`ArrowLeft`, `ArrowRight`, `Escape`, `+`, `-`, `F`), touch swipe, metadata HUD, and direct original download.
   - Client Favorites persisted in `localStorage`, filter view, multi-select download queue, and WhatsApp/Email export formatter.
   - Integrated **Gallery Studio (Builder)** drawer/route (`/studio`) so photographers can create/edit metadata, reorder sections/photos, preview the live gallery, import local images (with browser-side WebP thumbnail generation), export `gallery.json`, and generate the shareable WhatsApp link immediately even before installing Rust.
3. Scaffold **Phase 1 & 3 Rust workspace** (`Cargo.toml`, `crates/gallery-schema`, `crates/gallery-providers`, `crates/gallery-cli`) aligned with ArtCraft conventions (`rustfmt.toml`, `clippy.toml`, strict lints, unit tests) ready to compile once `rustup` is installed.
4. Track every single change in `CHANGELOG.md` and every milestone in `task.md`.

## 5. Compact Link Protocol (`?g=<token>`, Zero-DB)

To avoid exposing long raw Google Drive URLs in shared WhatsApp links while preserving the **Zero-DB / Zero-Server** architecture, GalleryCraft uses a reversible, versioned compact token shared byte-for-byte between:

- TypeScript: `apps/gallery-web/src/lib/shortlink.ts`
- Rust: `crates/gallery-providers/src/shortlink.rs`

Wire layout (before unpadded base64url):

- `byte[0]`: `(VERSION << 4) | KIND` (`VERSION = 1`; `1 = gdrive_file`, `2 = gdrive_folder`, `3 = https_url`, `4 = http_url`)
- `bytes[1..N-1]`: for Drive IDs, `[char_len, ...6-bit packed chars]`; for HTTP(S) URLs, UTF-8 without scheme prefix
- `byte[N-1]`: rolling 8-bit integrity checksum (detects truncated/corrupted WhatsApp links)
- Masking: bytes `1..N` XORed with `(0xA7 + (i - 1) * 37) & 0xFF`

Example: an 86-character Google Drive folder URL shrinks to a **38-character opaque token** (`~56%` shorter) without needing any server or database. Legacy `?id=` remains supported for backwards compatibility.

> **Security note**: This is reversible compaction/obfuscation, **not** cryptographic encryption. If true ultra-short aliases (e.g. `/?s=x7K9m`) or link passwords/expiry are ever needed, an optional Cloudflare Worker + KV layer is tracked in Phase 4.

## 6. References

- `storytold` GitHub org: <https://github.com/storytold>
- `storytold/artcraft`: <https://github.com/storytold/artcraft>
- `storytold/lightcraft`: <https://github.com/storytold/lightcraft>
- `storytold/craft-conventions`: <https://github.com/storytold/craft-conventions>
- `storytold/craft-contrib`: <https://github.com/storytold/craft-contrib>
