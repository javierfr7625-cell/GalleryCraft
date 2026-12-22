//! Google Drive OAuth 2.0 PKCE (RFC 8252 desktop loopback) & Drive API v3
//! folder listing helpers.
//!
//! No OAuth client secret or API key is embedded in source code (AGENTS.md Rule 13).
//! Photographers supply their own Google Cloud Desktop OAuth `client_id` via
//! `GALLERYCRAFT_GDRIVE_CLIENT_ID` or the desktop settings panel.

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use gallery_schema::{GalleryManifest, GalleryPhoto, GallerySection, MANIFEST_VERSION, StorageProvider};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use thiserror::Error;

use crate::gdrive::{download_url, thumbnail_url};
use crate::shortlink::{ShortLinkKind, encode_shortlink};

pub const DEFAULT_SCOPE: &str = "https://www.googleapis.com/auth/drive.readonly";
pub const DRIVE_FULL_SCOPE: &str = "https://www.googleapis.com/auth/drive";
pub const AUTH_ENDPOINT: &str = "https://accounts.google.com/o/oauth2/v2/auth";
pub const TOKEN_ENDPOINT: &str = "https://oauth2.googleapis.com/token";
pub const DRIVE_FILES_ENDPOINT: &str = "https://www.googleapis.com/drive/v3/files";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DriveAuthConfig {
  pub client_id: String,
  pub client_secret: Option<String>,
  pub redirect_port: u16,
  pub scope: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PkcePair {
  pub code_verifier: String,
  pub code_challenge: String,
  pub state: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DriveFolder {
  pub id: String,
  pub name: String,
  pub modified_time: Option<String>,
  pub photo_count_hint: Option<usize>,
  pub is_public: Option<bool>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DriveImageItem {
  pub id: String,
  pub name: String,
  pub mime_type: String,
  pub width: u32,
  pub height: u32,
  pub thumbnail_link: Option<String>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum DriveApiError {
  #[error("Google OAuth client_id is empty")]
  MissingClientId,
  #[error("invalid JSON from Google Drive API: {0}")]
  InvalidResponse(String),
  #[error("failed to encode short link: {0}")]
  ShortLinkFailed(String),
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DriveFilesEnvelope {
  #[serde(default)]
  files: Vec<RawDriveFile>,
  next_page_token: Option<String>,
}

#[derive(Deserialize)]
struct RawPermission {
  #[serde(rename = "type")]
  kind: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawDriveFile {
  id: String,
  name: String,
  #[serde(default)]
  mime_type: String,
  modified_time: Option<String>,
  thumbnail_link: Option<String>,
  image_media_metadata: Option<RawImageMeta>,
  permissions: Option<Vec<RawPermission>>,
}

#[derive(Deserialize)]
struct RawImageMeta {
  width: Option<u32>,
  height: Option<u32>,
  rotation: Option<u32>,
}

impl DriveAuthConfig {
  pub fn new(client_id: impl Into<String>, redirect_port: u16) -> Result<Self, DriveApiError> {
    Self::with_secret(client_id, None, redirect_port)
  }

  pub fn with_secret(
    client_id: impl Into<String>,
    client_secret: Option<String>,
    redirect_port: u16,
  ) -> Result<Self, DriveApiError> {
    let client_id = client_id.into().trim().to_string();
    if client_id.is_empty() {
      return Err(DriveApiError::MissingClientId);
    }
    let client_secret = client_secret.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    Ok(Self {
      client_id,
      client_secret,
      redirect_port,
      scope: DRIVE_FULL_SCOPE.to_string(),
    })
  }

  pub fn redirect_uri(&self) -> String {
    format!("http://127.0.0.1:{}/oauth/callback", self.redirect_port)
  }
}

impl PkcePair {
  /// Derives an RFC 7636 S256 challenge from a caller-provided high-entropy verifier.
  pub fn from_verifier_and_state(code_verifier: impl Into<String>, state: impl Into<String>) -> Self {
    let code_verifier = code_verifier.into();
    let hash = Sha256::digest(code_verifier.as_bytes());
    let code_challenge = URL_SAFE_NO_PAD.encode(hash);
    Self {
      code_verifier,
      code_challenge,
      state: state.into(),
    }
  }
}

pub fn build_oauth_authorize_url(config: &DriveAuthConfig, pkce: &PkcePair) -> String {
  let redirect = config.redirect_uri();
  format!(
    "{AUTH_ENDPOINT}?client_id={}&redirect_uri={}&response_type=code&scope={}&access_type=offline&code_challenge={}&code_challenge_method=S256&state={}",
    percent_encode(&config.client_id),
    percent_encode(&redirect),
    percent_encode(&config.scope),
    percent_encode(&pkce.code_challenge),
    percent_encode(&pkce.state),
  )
}

pub fn list_folders_url(page_size: u32) -> String {
  list_folders_url_with_token(page_size, None)
}

pub fn list_folders_url_with_token(page_size: u32, page_token: Option<&str>) -> String {
  let query = "mimeType='application/vnd.google-apps.folder' and trashed=false";
  let fields = "nextPageToken,files(id,name,modifiedTime,permissions(type))";
  let mut url = format!(
    "{DRIVE_FILES_ENDPOINT}?q={}&fields={}&orderBy=modifiedTime%20desc&pageSize={}",
    percent_encode(query),
    percent_encode(fields),
    page_size.clamp(1, 100),
  );
  if let Some(token) = page_token.filter(|t| !t.is_empty()) {
    url.push_str("&pageToken=");
    url.push_str(&percent_encode(token));
  }
  url
}

pub fn list_folder_images_url(folder_id: &str, page_size: u32) -> String {
  let query = format!("'{folder_id}' in parents and trashed=false and mimeType contains 'image/'");
  let fields = "files(id,name,mimeType,thumbnailLink,imageMediaMetadata(width,height,rotation))";
  format!(
    "{DRIVE_FILES_ENDPOINT}?q={}&fields={}&orderBy=name&pageSize={}",
    percent_encode(&query),
    percent_encode(fields),
    page_size.clamp(1, 200),
  )
}

pub fn parse_drive_folders_response(body: &str) -> Result<Vec<DriveFolder>, DriveApiError> {
  let (folders, _) = parse_drive_folders_page(body)?;
  Ok(folders)
}

pub fn parse_drive_folders_page(body: &str) -> Result<(Vec<DriveFolder>, Option<String>), DriveApiError> {
  let env: DriveFilesEnvelope =
    serde_json::from_str(body).map_err(|err| DriveApiError::InvalidResponse(err.to_string()))?;
  let folders = env
    .files
    .into_iter()
    .map(|file| {
      let is_public = file
        .permissions
        .as_ref()
        .map(|perms| perms.iter().any(|p| p.kind.as_deref() == Some("anyone")));
      DriveFolder {
        id: file.id,
        name: file.name,
        modified_time: file.modified_time,
        photo_count_hint: None,
        is_public,
      }
    })
    .collect();
  Ok((folders, env.next_page_token))
}

pub fn parse_drive_images_response(body: &str) -> Result<Vec<DriveImageItem>, DriveApiError> {
  let env: DriveFilesEnvelope =
    serde_json::from_str(body).map_err(|err| DriveApiError::InvalidResponse(err.to_string()))?;
  Ok(
    env
      .files
      .into_iter()
      .filter(|file| file.mime_type.is_empty() || file.mime_type.starts_with("image/"))
      .map(|file| {
        let (width, height) = file
          .image_media_metadata
          .map(|meta| {
            let raw_w = meta.width.unwrap_or(1600).max(1);
            let raw_h = meta.height.unwrap_or(1067).max(1);
            let rot = meta.rotation.unwrap_or(0);
            if matches!(rot, 90 | 270 | 1 | 3) {
              (raw_h, raw_w)
            } else {
              (raw_w, raw_h)
            }
          })
          .unwrap_or((1600, 1067));
        DriveImageItem {
          id: file.id,
          name: file.name,
          mime_type: file.mime_type,
          width,
          height,
          thumbnail_link: file.thumbnail_link,
        }
      })
      .collect(),
  )
}

/// Converts a Drive folder's image items into a `gallery.json` v1.0 manifest.
/// Strictly separates `thumb_url` (rate-limit-friendly) from `download_url`.
pub fn build_manifest_from_folder(
  folder: &DriveFolder,
  date_iso: &str,
  photographer: Option<String>,
  images: &[DriveImageItem],
) -> GalleryManifest {
  let photos: Vec<GalleryPhoto> = images
    .iter()
    .map(|img| GalleryPhoto {
      id: img.id.clone(),
      filename: img.name.clone(),
      // Always use our high-res lh3 thumbnail URL instead of Drive API's tiny `=s220` thumbnailLink.
      thumb_url: thumbnail_url(&img.id, 1200),
      download_url: download_url(&img.id),
      width: img.width,
      height: img.height,
      alt: Some(img.name.clone()),
    })
    .collect();

  let cover_id = photos
    .first()
    .map(|p| p.id.clone())
    .unwrap_or_else(|| folder.id.clone());

  GalleryManifest {
    version: MANIFEST_VERSION.to_string(),
    title: folder.name.clone(),
    date: date_iso.to_string(),
    provider: StorageProvider::Gdrive,
    cover_id,
    hero_layout: None,
    photographer,
    description: Some(format!("Imported from Google Drive folder {}", folder.name)),
    sections: vec![GallerySection {
      name: folder.name.clone(),
      photos,
    }],
  }
}

/// Generates the compact `?g=<token>` web URL for a selected Google Drive folder.
pub fn build_folder_share_link(web_base_url: &str, folder_id: &str) -> Result<String, DriveApiError> {
  let token = encode_shortlink(folder_id, ShortLinkKind::GdriveFolder)
    .map_err(|err| DriveApiError::ShortLinkFailed(err.to_string()))?;
  let trimmed_base = web_base_url.trim_end_matches('/');
  Ok(format!("{trimmed_base}/?g={token}"))
}

fn percent_encode(input: &str) -> String {
  let mut out = String::with_capacity(input.len());
  for &byte in input.as_bytes() {
    if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
      out.push(char::from(byte));
    } else {
      out.push('%');
      out.push(hex_nibble(byte >> 4));
      out.push(hex_nibble(byte & 0x0f));
    }
  }
  out
}

fn hex_nibble(val: u8) -> char {
  match val {
    0..=9 => char::from(b'0' + val),
    10..=15 => char::from(b'A' + (val - 10)),
    _ => '0',
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn builds_pkce_oauth_authorize_url() {
    let cfg = DriveAuthConfig::new("demo-client.apps.googleusercontent.com", 48123).expect("valid cfg");
    let pkce = PkcePair::from_verifier_and_state("verifier-1234567890", "state-xyz");
    let url = build_oauth_authorize_url(&cfg, &pkce);
    assert!(url.contains("code_challenge_method=S256"));
    assert!(url.contains("127.0.0.1%3A48123"));
    assert!(url.contains("auth%2Fdrive"));
  }

  #[test]
  fn parses_folders_and_builds_valid_manifest() {
    let json = r#"{"files":[{"id":"1FolderId1234567890123456","name":"Ceremonia","modifiedTime":"2026-10-18T12:00:00Z","permissions":[{"type":"anyone"}]}]}"#;
    let folders = parse_drive_folders_response(json).expect("parse folders");
    assert_eq!(folders.len(), 1);
    assert_eq!(folders[0].name, "Ceremonia");
    assert_eq!(folders[0].is_public, Some(true));

    let images = vec![DriveImageItem {
      id: "1TestImg010000000000000000001".to_string(),
      name: "IMG_001.jpg".to_string(),
      mime_type: "image/jpeg".to_string(),
      width: 4000,
      height: 2667,
      thumbnail_link: None,
    }];
    let manifest = build_manifest_from_folder(&folders[0], "2026-10-18", Some("Estudio".to_string()), &images);
    assert_eq!(manifest.validate(), Ok(()));
    assert!(manifest.sections[0].photos[0].thumb_url.contains("lh3.googleusercontent.com/d/"));
    assert!(manifest.sections[0].photos[0].download_url.contains("uc?export=download"));
  }

  #[test]
  fn swaps_dimensions_when_exif_rotation_is_portrait() {
    let json = r#"{"files":[{"id":"1PhotoRot1234567890123456","name":"DSC_01.JPG","mimeType":"image/jpeg","imageMediaMetadata":{"width":7008,"height":4672,"rotation":1}}]}"#;
    let items = parse_drive_images_response(json).expect("parse images");
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].width, 4672);
    assert_eq!(items[0].height, 7008);
  }

  #[test]
  fn generates_compact_folder_share_link() {
    let link = build_folder_share_link("https://gallerycraft.pages.dev", "1AbCdEfGhIjKlMnOpQrStUvWxYz012345").expect("share link");
    assert!(link.starts_with("https://gallerycraft.pages.dev/?g="));
    assert!(!link.contains("1AbCdEfGhIjKlMnOpQrStUvWxYz012345"));
  }
}
