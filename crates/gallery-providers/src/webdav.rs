//! Nextcloud / ownCloud / NAS public WebDAV share helpers.

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use gallery_schema::GalleryPhoto;
use reqwest::Method;
use reqwest::blocking::Client;

const IMAGE_EXTENSIONS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];

/// Parses a Nextcloud / ownCloud public share link like `https://nas.example.com/s/Token123`
/// into `(base_origin, share_token)`.
#[must_use]
pub fn parse_nextcloud_share_url(raw: &str) -> Option<(String, String)> {
  let trimmed = raw.trim().trim_end_matches('/');
  let idx = trimmed.find("/s/")?;
  let base = &trimmed[..idx];
  let rest = &trimmed[idx + 3..];
  let token = rest.split(['/', '?', '#']).next()?.trim();
  if base.is_empty() || token.is_empty() {
    return None;
  }
  Some((base.to_string(), token.to_string()))
}

/// Extracts image files from a WebDAV `PROPFIND` XML response for a Nextcloud public share.
#[must_use]
pub fn parse_webdav_propfind_xml(xml: &str, share_url: &str) -> Vec<GalleryPhoto> {
  let Some((base, token)) = parse_nextcloud_share_url(share_url) else {
    return Vec::new();
  };

  let mut photos = Vec::new();
  let mut rest = xml;
  while let Some((start_idx, tag_len)) = find_href_open(rest) {
    let after_open = &rest[start_idx + tag_len..];
    let Some(end_idx) = find_href_close(after_open) else {
      break;
    };
    let href = after_open[..end_idx].trim();
    rest = &after_open[end_idx..];

    let decoded_name = href.rsplit('/').next().unwrap_or("").trim();
    if decoded_name.is_empty() {
      continue;
    }
    let lower = decoded_name.to_ascii_lowercase();
    if !IMAGE_EXTENSIONS.iter().any(|ext| lower.ends_with(ext)) {
      continue;
    }

    let download_url = format!("{base}/s/{token}/download?path=%2F&files={decoded_name}");
    photos.push(GalleryPhoto {
      id: decoded_name.to_string(),
      filename: decoded_name.to_string(),
      thumb_url: download_url.clone(),
      download_url,
      width: 1600,
      height: 1200,
      alt: Some(decoded_name.to_string()),
    });
  }
  photos
}

fn find_href_open(s: &str) -> Option<(usize, usize)> {
  for pat in ["<d:href>", "<D:href>", "<href>"] {
    if let Some(pos) = s.find(pat) {
      return Some((pos, pat.len()));
    }
  }
  None
}

fn find_href_close(s: &str) -> Option<usize> {
  ["</d:href>", "</D:href>", "</href>"]
    .iter()
    .filter_map(|pat| s.find(pat))
    .min()
}

/// Fetches image entries from a public Nextcloud / ownCloud / NAS share (`https://host/s/<token>`).
pub fn fetch_nextcloud_shared_photos(client: &Client, share_url: &str) -> Result<Vec<GalleryPhoto>, String> {
  let (base, token) =
    parse_nextcloud_share_url(share_url).ok_or_else(|| "Invalid NAS / Nextcloud link (expected /s/<token>)".to_string())?;
  let auth = STANDARD.encode(format!("{token}:"));
  let method = Method::from_bytes(b"PROPFIND").map_err(|err| format!("Invalid WebDAV method: {err}"))?;

  let resp = client
    .request(method, format!("{base}/public.php/webdav/"))
    .header("Authorization", format!("Basic {auth}"))
    .header("Depth", "1")
    .send()
    .map_err(|err| format!("WebDAV PROPFIND failed: {err}"))?;

  if !resp.status().is_success() {
    return Err(format!("WebDAV returned HTTP {}", resp.status()));
  }
  let xml = resp.text().map_err(|err| format!("Failed reading WebDAV XML: {err}"))?;
  Ok(parse_webdav_propfind_xml(&xml, share_url))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn parses_nextcloud_share_url_and_propfind_xml() {
    let share = "https://cloud.example.com/s/XyZ987";
    assert_eq!(
      parse_nextcloud_share_url(share),
      Some(("https://cloud.example.com".to_string(), "XyZ987".to_string()))
    );

    let xml = r#"
      <d:multistatus xmlns:d="DAV:">
        <d:response><d:href>/public.php/webdav/</d:href></d:response>
        <d:response><d:href>/public.php/webdav/01.jpg</d:href></d:response>
        <d:response><d:href>/public.php/webdav/notes.pdf</d:href></d:response>
      </d:multistatus>
    "#;
    let photos = parse_webdav_propfind_xml(xml, share);
    assert_eq!(photos.len(), 1);
    assert_eq!(photos[0].filename, "01.jpg");
    assert_eq!(
      photos[0].download_url,
      "https://cloud.example.com/s/XyZ987/download?path=%2F&files=01.jpg"
    );
  }
}
