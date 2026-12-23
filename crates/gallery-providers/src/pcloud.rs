//! pCloud public link parser (`u.pcloud.link` / `e.pcloud.link`).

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
