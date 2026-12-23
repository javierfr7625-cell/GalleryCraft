//! OneDrive public share token encoder and Microsoft Graph folder item parser.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use gallery_schema::GalleryPhoto;
use serde_json::Value;

const IMAGE_EXTENSIONS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];

#[must_use]
pub fn is_onedrive_url(raw: &str) -> bool {
  let lower = raw.trim().to_ascii_lowercase();
  lower.contains("1drv.ms/")
    || lower.contains("onedrive.live.com/")
    || lower.contains("sharepoint.com/")
}

/// Encodes any OneDrive / SharePoint share URL into the Microsoft Graph
/// `u!<base64url>` share token required by `/v1.0/shares/{token}/driveItem`.
#[must_use]
pub fn encode_onedrive_share_token(share_url: &str) -> String {
  let encoded = URL_SAFE_NO_PAD.encode(share_url.trim().as_bytes());
  format!("u!{encoded}")
}

#[must_use]
pub fn parse_onedrive_share_children(json: &Value) -> Vec<GalleryPhoto> {
  let Some(items) = json
    .get("children")
    .and_then(Value::as_array)
    .or_else(|| json.get("value").and_then(Value::as_array))
  else {
    return Vec::new();
  };

  let mut photos = Vec::new();
  for item in items {
    let Some(name) = item.get("name").and_then(Value::as_str) else {
      continue;
    };
    let lower_name = name.to_ascii_lowercase();
    let is_image_mime = item
      .get("file")
      .and_then(|f| f.get("mimeType"))
      .and_then(Value::as_str)
      .is_some_and(|m| m.starts_with("image/"));
    let is_image_ext = IMAGE_EXTENSIONS.iter().any(|ext| lower_name.ends_with(ext));
    if !is_image_mime && !is_image_ext {
      continue;
    }

    let Some(download_url) = item.get("@microsoft.graph.downloadUrl").and_then(Value::as_str) else {
      continue;
    };
    let thumb_url = item
      .get("thumbnails")
      .and_then(Value::as_array)
      .and_then(|arr| arr.first())
      .and_then(|t| t.get("large").or_else(|| t.get("medium")))
      .and_then(|t| t.get("url"))
      .and_then(Value::as_str)
      .unwrap_or(download_url);

    let id = item
      .get("id")
      .and_then(Value::as_str)
      .unwrap_or(name)
      .to_string();

    let width = item
      .get("image")
      .and_then(|i| i.get("width"))
      .and_then(Value::as_u64)
      .and_then(|n| u32::try_from(n).ok())
      .filter(|&n| n > 0)
      .unwrap_or(1600);
    let height = item
      .get("image")
      .and_then(|i| i.get("height"))
      .and_then(Value::as_u64)
      .and_then(|n| u32::try_from(n).ok())
      .filter(|&n| n > 0)
      .unwrap_or(1200);

    photos.push(GalleryPhoto {
      id,
      filename: name.to_string(),
      thumb_url: thumb_url.to_string(),
      download_url: download_url.to_string(),
      width,
      height,
      alt: Some(name.to_string()),
    });
  }
  photos
}

#[cfg(test)]
mod tests {
  use serde_json::json;

  use super::*;

  #[test]
  fn detects_and_encodes_onedrive_share_urls() {
    assert!(is_onedrive_url("https://1drv.ms/f/s!Example123"));
    assert!(is_onedrive_url("https://onedrive.live.com/?cid=123"));
    assert!(!is_onedrive_url("https://drive.google.com/drive/folders/abc"));

    let token = encode_onedrive_share_token("https://1drv.ms/f/s!Example");
    assert!(token.starts_with("u!"));
    assert!(!token.contains('='));
  }

  #[test]
  fn parses_onedrive_children_images() {
    let payload = json!({
      "children": [
        {
          "id": "od_1",
          "name": "DSC001.jpg",
          "file": { "mimeType": "image/jpeg" },
          "image": { "width": 2400, "height": 1600 },
          "@microsoft.graph.downloadUrl": "https://example.com/dl/DSC001.jpg",
          "thumbnails": [{ "large": { "url": "https://example.com/thumb/DSC001.jpg" } }]
        },
        {
          "id": "od_2",
          "name": "notes.pdf",
          "file": { "mimeType": "application/pdf" }
        }
      ]
    });
    let photos = parse_onedrive_share_children(&payload);
    assert_eq!(photos.len(), 1);
    assert_eq!(photos[0].filename, "DSC001.jpg");
    assert_eq!(photos[0].thumb_url, "https://example.com/thumb/DSC001.jpg");
    assert_eq!(photos[0].width, 2400);
  }
}
