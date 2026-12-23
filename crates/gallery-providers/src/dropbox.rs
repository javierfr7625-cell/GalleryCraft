//! Dropbox shared link URL rewriters and API v2 `list_folder` helpers.

use serde_json::Value;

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
