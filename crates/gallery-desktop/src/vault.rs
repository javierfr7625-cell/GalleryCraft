//! Local persistent Desktop gallery vault (`%APPDATA%\GalleryCraft\vault.json`).
//! Stores photographer's own gallery shortcuts and saved edit passwords locally
//! on their PC so 1-click Quick Edit works without re-entering passwords.

use std::env;
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultGallery {
  pub slug: String,
  pub title: String,
  pub date: String,
  pub url: String,
  pub photo_count: usize,
  #[serde(default)]
  pub drive_folder_id: Option<String>,
  #[serde(default)]
  pub cover_url: Option<String>,
  #[serde(default)]
  pub edit_password: Option<String>,
  #[serde(default)]
  pub has_client_pin: Option<bool>,
  pub updated_at: String,
}

fn vault_path() -> Option<PathBuf> {
  let base = env::var_os("APPDATA")
    .or_else(|| env::var_os("HOME"))
    .map(PathBuf::from)?;
  Some(base.join("GalleryCraft").join("vault.json"))
}

pub fn load_vault() -> Vec<VaultGallery> {
  let Some(path) = vault_path() else {
    return Vec::new();
  };
  let Ok(text) = fs::read_to_string(path) else {
    return Vec::new();
  };
  serde_json::from_str(&text).unwrap_or_default()
}

pub fn save_vault(items: &[VaultGallery]) {
  let Some(path) = vault_path() else {
    return;
  };
  if let Some(parent) = path.parent() {
    let _ = fs::create_dir_all(parent);
  }
  if let Ok(json) = serde_json::to_string_pretty(items) {
    let _ = fs::write(path, json);
  }
}

pub fn upsert_vault_entry(mut entry: VaultGallery) -> Vec<VaultGallery> {
  let mut list = load_vault();
  if entry.edit_password.as_deref().is_none_or(str::is_empty) {
    if let Some(existing) = list.iter().find(|g| g.slug == entry.slug) {
      entry.edit_password = existing.edit_password.clone();
    }
  }
  if entry.drive_folder_id.as_deref().is_none_or(str::is_empty) {
    if let Some(existing) = list.iter().find(|g| g.slug == entry.slug) {
      entry.drive_folder_id = existing.drive_folder_id.clone();
    }
  }
  if entry.cover_url.as_deref().is_none_or(str::is_empty) {
    if let Some(existing) = list.iter().find(|g| g.slug == entry.slug) {
      entry.cover_url = existing.cover_url.clone();
    }
  }
  if entry.has_client_pin.is_none() {
    if let Some(existing) = list.iter().find(|g| g.slug == entry.slug) {
      entry.has_client_pin = existing.has_client_pin;
    }
  }
  list.retain(|g| g.slug != entry.slug);
  list.insert(0, entry);
  list.truncate(50);
  save_vault(&list);
  list
}

pub fn remove_vault_entry(slug: &str) -> Vec<VaultGallery> {
  let mut list = load_vault();
  list.retain(|g| g.slug != slug);
  save_vault(&list);
  list
}
