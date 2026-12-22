//! Local user configuration stored in `%APPDATA%\GalleryCraft\config.json`.
//! Keeps OAuth Client ID, optional Client Secret, and Drive API Key out of git.

use std::env;
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

pub const DEFAULT_WEB_URL: &str = "https://gallerycraft.pages.dev";

/// Optional build-time OAuth credentials baked into official release binaries
/// via `GALLERYCRAFT_GDRIVE_CLIENT_ID` / `GALLERYCRAFT_GDRIVE_CLIENT_SECRET`.
/// When set at compile time, end-user photographers get true 1-click Google
/// Drive sign-in without seeing or entering any developer credentials.
pub const BUILTIN_CLIENT_ID: Option<&str> = option_env!("GALLERYCRAFT_GDRIVE_CLIENT_ID");
pub const BUILTIN_CLIENT_SECRET: Option<&str> = option_env!("GALLERYCRAFT_GDRIVE_CLIENT_SECRET");

pub fn has_builtin_oauth() -> bool {
  BUILTIN_CLIENT_ID.is_some_and(|s| !s.trim().is_empty())
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AppConfig {
  #[serde(default)]
  pub client_id: String,
  #[serde(default)]
  pub client_secret: String,
  #[serde(default)]
  pub drive_api_key: String,
  #[serde(default = "default_web_url")]
  pub web_base_url: String,
}

fn default_web_url() -> String {
  DEFAULT_WEB_URL.to_string()
}

impl Default for AppConfig {
  fn default() -> Self {
    Self {
      client_id: BUILTIN_CLIENT_ID
        .map(ToOwned::to_owned)
        .or_else(|| env::var("GALLERYCRAFT_GDRIVE_CLIENT_ID").ok())
        .unwrap_or_default(),
      client_secret: BUILTIN_CLIENT_SECRET
        .map(ToOwned::to_owned)
        .or_else(|| env::var("GALLERYCRAFT_GDRIVE_CLIENT_SECRET").ok())
        .unwrap_or_default(),
      drive_api_key: env::var("GALLERYCRAFT_GDRIVE_API_KEY").unwrap_or_default(),
      web_base_url: default_web_url(),
    }
  }
}

fn config_path() -> Option<PathBuf> {
  let base = env::var_os("APPDATA")
    .or_else(|| env::var_os("HOME"))
    .map(PathBuf::from)?;
  Some(base.join("GalleryCraft").join("config.json"))
}

pub fn load_config() -> AppConfig {
  let Some(path) = config_path() else {
    return AppConfig::default();
  };
  let Ok(text) = fs::read_to_string(path) else {
    return AppConfig::default();
  };
  let mut cfg = serde_json::from_str::<AppConfig>(&text).unwrap_or_default();
  if cfg.client_id.trim().is_empty() {
    if let Some(id) = BUILTIN_CLIENT_ID {
      cfg.client_id = id.to_string();
    }
  }
  if cfg.client_secret.trim().is_empty() {
    if let Some(secret) = BUILTIN_CLIENT_SECRET {
      cfg.client_secret = secret.to_string();
    }
  }
  cfg
}

pub fn save_config(cfg: &AppConfig) {
  let Some(path) = config_path() else {
    return;
  };
  if let Some(parent) = path.parent() {
    let _ = fs::create_dir_all(parent);
  }
  if let Ok(json) = serde_json::to_string_pretty(cfg) {
    let _ = fs::write(path, json);
  }
}
