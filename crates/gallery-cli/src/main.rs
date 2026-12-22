//! CLI entrypoint for GalleryCraft manifest validation and future MCP automation.
//!
//! Per ArtCraft AGENTS.md Rule 18, a future `mcp` subcommand MUST require
//! `--automation-read-root` and `--automation-write-root` and deny access outside them.

#![forbid(unsafe_code)]
#![deny(
  clippy::unwrap_used,
  clippy::expect_used,
  clippy::panic,
  clippy::unimplemented,
  clippy::todo,
  clippy::unreachable
)]

use std::env;
use std::fs;
use std::process::ExitCode;

use gallery_schema::GalleryManifest;

fn main() -> ExitCode {
  let args: Vec<String> = env::args().collect();
  match args.get(1).map(String::as_str) {
    Some("validate") => match args.get(2) {
      Some(path) => validate_file(path),
      None => {
        log::error!("usage: gallery-cli validate <path-to-gallery.json>");
        ExitCode::from(2)
      }
    },
    Some("mcp") => {
      log::error!("MCP mode requires --automation-read-root and --automation-write-root (not yet implemented)");
      ExitCode::from(1)
    }
    _ => {
      log::info!("usage: gallery-cli validate <path-to-gallery.json>");
      ExitCode::from(2)
    }
  }
}

fn validate_file(path: &str) -> ExitCode {
  let content = match fs::read_to_string(path) {
    Ok(text) => text,
    Err(err) => {
      log::error!("failed to read {path}: {err}");
      return ExitCode::from(1);
    }
  };
  let manifest: GalleryManifest = match serde_json::from_str(&content) {
    Ok(parsed) => parsed,
    Err(err) => {
      log::error!("invalid JSON in {path}: {err}");
      return ExitCode::from(1);
    }
  };
  match manifest.validate() {
    Ok(()) => {
      log::info!("valid gallery.json v1.0: {}", manifest.title);
      ExitCode::SUCCESS
    }
    Err(err) => {
      log::error!("schema validation failed: {err}");
      ExitCode::from(1)
    }
  }
}
