//! Cloudflare R2 / S3 public bucket URL builder and ListObjectsV2 XML parser.

use gallery_schema::GalleryPhoto;
use reqwest::blocking::Client;

const IMAGE_EXTENSIONS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"];

/// Parses an S3 / Cloudflare R2 `ListObjectsV2` XML response (`?list-type=2`)
/// into `GalleryPhoto` items pointing directly to `<bucket_base_url>/<Key>`.
#[must_use]
pub fn parse_s3_list_objects_xml(xml: &str, bucket_base_url: &str) -> Vec<GalleryPhoto> {
  let base = bucket_base_url.trim().trim_end_matches('/');
  if base.is_empty() {
    return Vec::new();
  }

  let mut photos = Vec::new();
  let mut rest = xml;
  while let Some(start) = rest.find("<Key>") {
    let after_start = &rest[start + 5..];
    let Some(end) = after_start.find("</Key>") else {
      break;
    };
    let key = after_start[..end].trim();
    rest = &after_start[end + 6..];

    let lower = key.to_ascii_lowercase();
    if !IMAGE_EXTENSIONS.iter().any(|ext| lower.ends_with(ext)) {
      continue;
    }

    let clean_key = key.trim_start_matches('/');
    let filename = clean_key.rsplit('/').next().unwrap_or(clean_key).to_string();
    let encoded_key = clean_key
      .split('/')
      .map(|seg| seg.replace(' ', "%20"))
      .collect::<Vec<_>>()
      .join("/");
    let url = format!("{base}/{encoded_key}");

    photos.push(GalleryPhoto {
      id: clean_key.to_string(),
      filename: filename.clone(),
      thumb_url: url.clone(),
      download_url: url,
      width: 1600,
      height: 1200,
      alt: Some(filename),
    });
  }
  photos
}

/// Fetches image entries from a public S3-compatible bucket (`R2`, `S3`, `B2`, `Wasabi`) using `?list-type=2`.
pub fn fetch_r2_bucket_photos(client: &Client, bucket_url: &str) -> Result<Vec<GalleryPhoto>, String> {
  let clean = bucket_url.trim().trim_end_matches('/');
  let list_url = if clean.contains("list-type=2") {
    clean.to_string()
  } else {
    format!("{clean}/?list-type=2")
  };
  let resp = client
    .get(&list_url)
    .send()
    .map_err(|err| format!("Bucket request failed: {err}"))?;
  if !resp.status().is_success() {
    return Err(format!("Bucket listing returned HTTP {}", resp.status()));
  }
  let xml = resp.text().map_err(|err| format!("Failed reading bucket XML: {err}"))?;
  let base = clean.split('?').next().unwrap_or(clean);
  Ok(parse_s3_list_objects_xml(&xml, base))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn parses_r2_s3_list_objects_xml() {
    let xml = r#"
      <ListBucketResult>
        <Contents><Key>wedding/01.jpg</Key></Contents>
        <Contents><Key>wedding/notes.txt</Key></Contents>
        <Contents><Key>wedding/02 hero.webp</Key></Contents>
      </ListBucketResult>
    "#;
    let photos = parse_s3_list_objects_xml(xml, "https://pub-demo.r2.dev/");
    assert_eq!(photos.len(), 2);
    assert_eq!(photos[0].filename, "01.jpg");
    assert_eq!(photos[0].download_url, "https://pub-demo.r2.dev/wedding/01.jpg");
    assert_eq!(photos[1].download_url, "https://pub-demo.r2.dev/wedding/02%20hero.webp");
  }
}
