//! Dropbox shared link URL rewriters and API v2 `list_folder` helpers.

use gallery_schema::GalleryPhoto;
use reqwest::blocking::Client;
use serde_json::{Value, json};

const IMAGE_EXTENSIONS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];

#[must_use]
pub fn is_dropbox_url(raw: &str) -> bool {
  let lower = raw.trim().to_ascii_lowercase();
  lower.contains("dropbox.com/") || lower.contains("db.tt/")
}

fn rewrite_dropbox_query(raw: &str, mode: &str) -> String {
  let trimmed = raw.trim();
  let (base, query) = match trimmed.split_once('?') {
    Some((b, q)) => (b, q),
    None => return format!("{trimmed}?{mode}=1"),
  };

  let mut kept: Vec<String> = query
    .split('&')
    .filter(|pair| !pair.is_empty() && !pair.starts_with("dl=") && !pair.starts_with("raw="))
    .map(ToString::to_string)
    .collect();
  kept.push(format!("{mode}=1"));
  format!("{base}?{}", kept.join("&"))
}

/// Converts a Dropbox share link into an inline image URL (`?raw=1`).
#[must_use]
pub fn build_dropbox_raw_url(share_url: &str) -> String {
  rewrite_dropbox_query(share_url, "raw")
}

/// Converts a Dropbox share link into a direct download URL (`?dl=1`).
#[must_use]
pub fn build_dropbox_download_url(share_url: &str) -> String {
  rewrite_dropbox_query(share_url, "dl")
}

/// Extracts image entry names/paths from a Dropbox `/2/files/list_folder` JSON response.
#[must_use]
pub fn parse_dropbox_list_folder_entries(json: &Value) -> Vec<String> {
  let Some(entries) = json.get("entries").and_then(Value::as_array) else {
    return Vec::new();
  };

  let mut out = Vec::new();
  for entry in entries {
    if entry.get(".tag").and_then(Value::as_str) != Some("file") {
      continue;
    }
    let Some(name) = entry.get("name").and_then(Value::as_str) else {
      continue;
    };
    let lower = name.to_ascii_lowercase();
    if IMAGE_EXTENSIONS.iter().any(|ext| lower.ends_with(ext)) {
      out.push(name.to_string());
    }
  }
  out
}

/// Lists images inside a Dropbox folder (`include_media_info: true`) and resolves `?raw=1` / `?dl=1` links.
pub fn fetch_dropbox_folder_images(
  client: &Client,
  access_token: &str,
  folder_path: &str,
) -> Result<Vec<GalleryPhoto>, String> {
  let resp = client
    .post("https://api.dropboxapi.com/2/files/list_folder")
    .bearer_auth(access_token.trim())
    .json(&json!({
      "path": folder_path,
      "include_media_info": true,
      "limit": 200
    }))
    .send()
    .map_err(|err| format!("Dropbox list_folder failed: {err}"))?;

  if !resp.status().is_success() {
    return Err(format!("Dropbox returned HTTP {}", resp.status()));
  }

  let data: Value = resp.json().map_err(|err| format!("Invalid Dropbox JSON: {err}"))?;
  let Some(entries) = data.get("entries").and_then(Value::as_array) else {
    return Ok(Vec::new());
  };

  let mut photos = Vec::new();
  for entry in entries {
    if entry.get(".tag").and_then(Value::as_str) != Some("file") {
      continue;
    }
    let Some(name) = entry.get("name").and_then(Value::as_str) else {
      continue;
    };
    let lower = name.to_ascii_lowercase();
    if !IMAGE_EXTENSIONS.iter().any(|ext| lower.ends_with(ext)) {
      continue;
    }
    let target_path = entry
      .get("path_lower")
      .and_then(Value::as_str)
      .or_else(|| entry.get("id").and_then(Value::as_str))
      .unwrap_or(name);

    let shared_url = resolve_dropbox_shared_link(client, access_token, target_path);
    let Some(url) = shared_url else {
      continue;
    };

    let dims = entry
      .get("media_info")
      .and_then(|m| m.get("metadata"))
      .and_then(|m| m.get("dimensions"));
    let width = dims
      .and_then(|d| d.get("width"))
      .and_then(Value::as_u64)
      .and_then(|n| u32::try_from(n).ok())
      .filter(|&n| n > 0)
      .unwrap_or(1600);
    let height = dims
      .and_then(|d| d.get("height"))
      .and_then(Value::as_u64)
      .and_then(|n| u32::try_from(n).ok())
      .filter(|&n| n > 0)
      .unwrap_or(1200);

    let id = entry.get("id").and_then(Value::as_str).unwrap_or(name).to_string();
    photos.push(GalleryPhoto {
      id,
      filename: name.to_string(),
      thumb_url: build_dropbox_raw_url(&url),
      download_url: build_dropbox_download_url(&url),
      width,
      height,
      alt: Some(name.to_string()),
    });
  }
  Ok(photos)
}

fn resolve_dropbox_shared_link(client: &Client, access_token: &str, path: &str) -> Option<String> {
  let create_resp = client
    .post("https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings")
    .bearer_auth(access_token.trim())
    .json(&json!({ "path": path }))
    .send()
    .ok()?;
  if create_resp.status().is_success() {
    let val: Value = create_resp.json().ok()?;
    return val.get("url").and_then(Value::as_str).map(ToString::to_string);
  }
  if create_resp.status().as_u16() == 409 {
    let list_resp = client
      .post("https://api.dropboxapi.com/2/sharing/list_shared_links")
      .bearer_auth(access_token.trim())
      .json(&json!({ "path": path, "direct_only": true }))
      .send()
      .ok()?;
    if list_resp.status().is_success() {
      let val: Value = list_resp.json().ok()?;
      return val
        .get("links")
        .and_then(Value::as_array)
        .and_then(|arr| arr.first())
        .and_then(|l| l.get("url"))
        .and_then(Value::as_str)
        .map(ToString::to_string);
    }
  }
  None
}

#[cfg(test)]
mod tests {
  use serde_json::json;

  use super::*;

  #[test]
  fn rewrites_dropbox_raw_and_download_links() {
    let url = "https://www.dropbox.com/scl/fi/abc123/photo.jpg?rlkey=xyz&dl=0";
    assert_eq!(
      build_dropbox_raw_url(url),
      "https://www.dropbox.com/scl/fi/abc123/photo.jpg?rlkey=xyz&raw=1"
    );
    assert_eq!(
      build_dropbox_download_url(url),
      "https://www.dropbox.com/scl/fi/abc123/photo.jpg?rlkey=xyz&dl=1"
    );
  }

  #[test]
  fn parses_dropbox_list_folder_images() {
    let payload = json!({
      "entries": [
        { ".tag": "file", "name": "IMG_01.jpg" },
        { ".tag": "folder", "name": "RAW" },
        { ".tag": "file", "name": "readme.txt" },
        { ".tag": "file", "name": "IMG_02.webp" }
      ]
    });
    assert_eq!(
      parse_dropbox_list_folder_entries(&payload),
      vec!["IMG_01.jpg".to_string(), "IMG_02.webp".to_string()]
    );
  }
}
