//! pCloud public link parser (`u.pcloud.link` / `e.pcloud.link`).

use gallery_schema::GalleryPhoto;
use reqwest::blocking::Client;
use serde_json::Value;

const IMAGE_EXTENSIONS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];

#[must_use]
pub fn is_pcloud_url(raw: &str) -> bool {
  let lower = raw.trim().to_ascii_lowercase();
  lower.contains("pcloud.link/") || lower.contains("pcloud.com/")
}

#[must_use]
pub fn pcloud_api_host(raw: &str) -> &'static str {
  if raw.trim().to_ascii_lowercase().contains("e.pcloud.link") {
    "https://eapi.pcloud.com"
  } else {
    "https://api.pcloud.com"
  }
}

#[must_use]
pub fn extract_pcloud_code(raw: &str) -> Option<String> {
  let trimmed = raw.trim();
  if let Some(idx) = trimmed.find("code=") {
    let rest = &trimmed[idx + 5..];
    let code = rest.split('&').next().unwrap_or("").trim();
    if !code.is_empty() {
      return Some(code.to_string());
    }
  }
  None
}

#[must_use]
pub fn is_supported_image_name(name: &str) -> bool {
  let lower = name.to_ascii_lowercase();
  IMAGE_EXTENSIONS.iter().any(|ext| lower.ends_with(ext))
}

/// Fetches image entries from a public pCloud share link (`u.pcloud.link` / `e.pcloud.link`).
pub fn fetch_pcloud_shared_photos(client: &Client, share_url: &str) -> Result<Vec<GalleryPhoto>, String> {
  let code = extract_pcloud_code(share_url).ok_or_else(|| "Invalid pCloud link (expected ?code=...)".to_string())?;
  let host = pcloud_api_host(share_url);
  let resp = client
    .get(format!("{host}/showpublink?code={code}"))
    .send()
    .map_err(|err| format!("pCloud request failed: {err}"))?;
  if !resp.status().is_success() {
    return Err(format!("pCloud returned HTTP {}", resp.status()));
  }
  let data: Value = resp.json().map_err(|err| format!("Invalid pCloud JSON: {err}"))?;
  if let Some(code_err) = data.get("result").and_then(Value::as_i64).filter(|&r| r != 0) {
    let msg = data.get("error").and_then(Value::as_str).unwrap_or("pCloud API error");
    return Err(format!("{msg} ({code_err})"));
  }

  let Some(contents) = data.get("metadata").and_then(|m| m.get("contents")).and_then(Value::as_array) else {
    return Ok(Vec::new());
  };

  let mut photos = Vec::new();
  for item in contents {
    if item.get("isfolder").and_then(Value::as_bool).unwrap_or(false) {
      continue;
    }
    let Some(fileid) = item.get("fileid").and_then(Value::as_u64) else {
      continue;
    };
    let Some(name) = item.get("name").and_then(Value::as_str) else {
      continue;
    };
    let is_image = item
      .get("contenttype")
      .and_then(Value::as_str)
      .is_some_and(|c| c.starts_with("image/"))
      || is_supported_image_name(name);
    if !is_image {
      continue;
    }

    let dl_resp = client
      .get(format!("{host}/getpublinkdownload?code={code}&fileid={fileid}"))
      .send()
      .map_err(|err| format!("pCloud download link failed: {err}"))?;
    if !dl_resp.status().is_success() {
      continue;
    }
    let dl_json: Value = dl_resp.json().map_err(|err| format!("Invalid pCloud download JSON: {err}"))?;
    let Some(cdn_host) = dl_json
      .get("hosts")
      .and_then(Value::as_array)
      .and_then(|h| h.first())
      .and_then(Value::as_str)
    else {
      continue;
    };
    let Some(path) = dl_json.get("path").and_then(Value::as_str) else {
      continue;
    };
    let url = format!("https://{cdn_host}{path}");
    let width = item
      .get("width")
      .and_then(Value::as_u64)
      .and_then(|n| u32::try_from(n).ok())
      .filter(|&n| n > 0)
      .unwrap_or(1600);
    let height = item
      .get("height")
      .and_then(Value::as_u64)
      .and_then(|n| u32::try_from(n).ok())
      .filter(|&n| n > 0)
      .unwrap_or(1200);

    photos.push(GalleryPhoto {
      id: fileid.to_string(),
      filename: name.to_string(),
      thumb_url: url.clone(),
      download_url: url,
      width,
      height,
      alt: Some(name.to_string()),
    });
  }
  Ok(photos)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn extracts_pcloud_code_and_region_host() {
    let url = "https://e.pcloud.link/publink/show?code=XZTest123abc";
    assert!(is_pcloud_url(url));
    assert_eq!(pcloud_api_host(url), "https://eapi.pcloud.com");
    assert_eq!(extract_pcloud_code(url).as_deref(), Some("XZTest123abc"));
    assert_eq!(pcloud_api_host("https://u.pcloud.link/publink/show?code=XZ1"), "https://api.pcloud.com");
  }
}
