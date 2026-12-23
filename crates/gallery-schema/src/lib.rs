//! L0 data contract for `gallery.json` v1.0 manifests.

#![forbid(unsafe_code)]
#![deny(
  clippy::unwrap_used,
  clippy::expect_used,
  clippy::panic,
  clippy::unimplemented,
  clippy::todo,
  clippy::unreachable
)]

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const MANIFEST_VERSION: &str = "1.0";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum StorageProvider {
  Gdrive,
  R2,
  S3,
  #[serde(rename = "onedrive")]
  OneDrive,
  #[serde(rename = "dropbox")]
  Dropbox,
  #[serde(rename = "pcloud")]
  PCloud,
  #[serde(rename = "webdav")]
  WebDav,
  Static,
  Demo,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum HeroLayout {
  Center,
  Left,
  Split,
  Frame,
  Editorial,
  Classic,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GalleryManifest {
  pub version: String,
  pub title: String,
  pub date: String,
  pub provider: StorageProvider,
  pub cover_id: String,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub hero_layout: Option<HeroLayout>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub photographer: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub description: Option<String>,
  pub sections: Vec<GallerySection>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GallerySection {
  pub name: String,
  pub photos: Vec<GalleryPhoto>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GalleryPhoto {
  pub id: String,
  pub filename: String,
  pub thumb_url: String,
  pub download_url: String,
  pub width: u32,
  pub height: u32,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub alt: Option<String>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum SchemaError {
  #[error("unsupported manifest version: expected \"1.0\", got \"{0}\"")]
  UnsupportedVersion(String),
  #[error("manifest title must not be empty")]
  EmptyTitle,
  #[error("invalid ISO-8601 date (YYYY-MM-DD): \"{0}\"")]
  InvalidDate(String),
  #[error("cover_id must not be empty")]
  EmptyCoverId,
  #[error("manifest must contain at least one section")]
  NoSections,
  #[error("section {index} name must not be empty")]
  EmptySectionName { index: usize },
  #[error("photo dimensions must be positive for \"{filename}\"")]
  InvalidDimensions { filename: String },
  #[error("photo URL rejected for \"{filename}\": {url}")]
  UnsafeUrl { filename: String, url: String },
}

impl GalleryManifest {
  pub fn validate(&self) -> Result<(), SchemaError> {
    if self.version != MANIFEST_VERSION {
      return Err(SchemaError::UnsupportedVersion(self.version.clone()));
    }
    if self.title.trim().is_empty() {
      return Err(SchemaError::EmptyTitle);
    }
    if NaiveDate::parse_from_str(&self.date, "%Y-%m-%d").is_err() {
      return Err(SchemaError::InvalidDate(self.date.clone()));
    }
    if self.cover_id.trim().is_empty() {
      return Err(SchemaError::EmptyCoverId);
    }
    if self.sections.is_empty() {
      return Err(SchemaError::NoSections);
    }
    for (index, section) in self.sections.iter().enumerate() {
      validate_section(index, section)?;
    }
    Ok(())
  }
}

fn validate_section(index: usize, section: &GallerySection) -> Result<(), SchemaError> {
  if section.name.trim().is_empty() {
    return Err(SchemaError::EmptySectionName { index });
  }
  for photo in &section.photos {
    if photo.width == 0 || photo.height == 0 {
      return Err(SchemaError::InvalidDimensions { filename: photo.filename.clone() });
    }
    if !is_allowed_url(&photo.thumb_url) {
      return Err(SchemaError::UnsafeUrl { filename: photo.filename.clone(), url: photo.thumb_url.clone() });
    }
    if !is_allowed_url(&photo.download_url) {
      return Err(SchemaError::UnsafeUrl { filename: photo.filename.clone(), url: photo.download_url.clone() });
    }
  }
  Ok(())
}

fn is_allowed_url(value: &str) -> bool {
  let trimmed = value.trim();
  trimmed.starts_with("https://")
    || trimmed.starts_with("http://")
    || trimmed.starts_with('/')
    || trimmed.starts_with("./")
    || trimmed.starts_with("../")
    || trimmed.starts_with("data:")
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn accepts_valid_manifest() {
    let manifest = sample_manifest();
    assert_eq!(manifest.validate(), Ok(()));
  }

  #[test]
  fn rejects_javascript_scheme() {
    let mut manifest = sample_manifest();
    manifest.sections[0].photos[0].thumb_url = "javascript:alert(1)".to_string();
    assert!(matches!(manifest.validate(), Err(SchemaError::UnsafeUrl { .. })));
  }

  #[test]
  fn rejects_invalid_date_format() {
    let mut manifest = sample_manifest();
    manifest.date = "18-10-2026".to_string();
    assert!(matches!(manifest.validate(), Err(SchemaError::InvalidDate(_))));
  }

  fn sample_manifest() -> GalleryManifest {
    GalleryManifest {
      version: MANIFEST_VERSION.to_string(),
      title: "Sample".to_string(),
      date: "2026-10-18".to_string(),
      provider: StorageProvider::Gdrive,
      cover_id: "p1".to_string(),
      hero_layout: None,
      photographer: None,
      description: None,
      sections: vec![GallerySection {
        name: "Ceremony".to_string(),
        photos: vec![GalleryPhoto {
          id: "p1".to_string(),
          filename: "IMG_001.jpg".to_string(),
          thumb_url: "https://drive.google.com/thumbnail?id=abc&sz=w1200".to_string(),
          download_url: "https://drive.google.com/uc?export=download&id=abc".to_string(),
          width: 4000,
          height: 6000,
          alt: None,
        }],
      }],
    }
  }
}
