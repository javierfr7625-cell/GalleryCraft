//! Google Drive public link parsing and rate-limit-friendly URL generation.

const MIN_ID_LEN: usize = 16;
const MAX_ID_LEN: usize = 80;

pub fn extract_drive_id(input: &str) -> Option<&str> {
  let trimmed = input.trim();
  if is_valid_id(trimmed) {
    return Some(trimmed);
  }
  if let Some(after) = trimmed.split("/d/").nth(1) {
    let candidate = after.split(['/', '?', '&', '#']).next()?;
    if is_valid_id(candidate) {
      return Some(candidate);
    }
  }
  if let Some(after) = trimmed.split("/folders/").nth(1) {
    let candidate = after.split(['/', '?', '&', '#']).next()?;
    if is_valid_id(candidate) {
      return Some(candidate);
    }
  }
  if let Some(after) = trimmed.split("id=").nth(1) {
    let candidate = after.split(['&', '#']).next()?;
    if is_valid_id(candidate) {
      return Some(candidate);
    }
  }
  None
}

pub fn thumbnail_url(file_id: &str, width_px: u32) -> String {
  let clamped = width_px.clamp(200, 2400);
  format!("https://drive.google.com/thumbnail?id={file_id}&sz=w{clamped}")
}

pub fn download_url(file_id: &str) -> String {
  format!("https://drive.google.com/uc?export=download&id={file_id}")
}

fn is_valid_id(candidate: &str) -> bool {
  let len = candidate.len();
  (MIN_ID_LEN..=MAX_ID_LEN).contains(&len)
    && candidate.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn parses_raw_file_and_folder_drive_urls() {
    let id = "1AbCdEfGhIjKlMnOpQrStUvWxYz123456";
    assert_eq!(extract_drive_id(id), Some(id));
    assert_eq!(extract_drive_id(&format!("https://drive.google.com/file/d/{id}/view")), Some(id));
    assert_eq!(extract_drive_id(&format!("https://drive.google.com/drive/folders/{id}?usp=sharing")), Some(id));
    assert_eq!(extract_drive_id("bad"), None);
  }

  #[test]
  fn clamps_thumbnail_dimensions() {
    let url = thumbnail_url("1AbCdEfGhIjKlMnOpQrStUvWxYz123456", 9999);
    assert!(url.ends_with("sz=w2400"));
  }
}
