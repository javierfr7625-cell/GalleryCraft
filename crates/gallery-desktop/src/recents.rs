//! Local recent galleries persistence for GalleryCraft Desktop.
//! Never stores passwords or OAuth tokens — only public slugs, titles, and URLs.

use std::env;
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

const MAX_RECENT: usize = 12;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecentGallery {
  pub slug: String,
  pub title: String,
  pub date: String,
  pub url: String,
  pub photo_count: usize,
}

fn storage_path() -> Option<PathBuf> {
  let base = env::var_os("APPDATA")
    .or_else(|| env::var_os("HOME"))
    .map(PathBuf::from)?;
  Some(base.join("GalleryCraft").join("recent.json"))
}

pub fn load_recent() -> Vec<RecentGallery> {
  let Some(path) = storage_path() else {
    return Vec::new();
  };
  let Ok(content) = fs::read_to_string(path) else {
    return Vec::new();
  };
  serde_json::from_str(&content).unwrap_or_default()
}

pub fn save_recent(entries: &[RecentGallery]) {
  let Some(path) = storage_path() else {
    return;
  };
  if let Some(parent) = path.parent() {
    let _ = fs::create_dir_all(parent);
  }
  if let Ok(json) = serde_json::to_string_pretty(&entries[..entries.len().min(MAX_RECENT)]) {
    let _ = fs::write(path, json);
  }
}

pub fn upsert_recent(current: &mut Vec<RecentGallery>, entry: RecentGallery) {
  current.retain(|item| item.slug != entry.slug);
  current.insert(0, entry);
  current.truncate(MAX_RECENT);
  save_recent(current);
}
