//! Live blocking HTTP + OAuth 2.0 loopback client for Google Drive and GalleryCraft D1 API.
//!
//! Uses `reqwest` with `rustls-tls` (pure Rust TLS, zero OpenSSL) and `getrandom`
//! for CSPRNG PKCE verifiers. Zero `unsafe`, zero hardcoded secrets.

use std::io::{ErrorKind, Read, Write};
use std::net::TcpListener;
use std::thread;
use std::time::{Duration, Instant};

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use gallery_schema::GalleryManifest;
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::gdrive_api::{
  DRIVE_FILES_ENDPOINT, DriveAuthConfig, DriveFolder, DriveImageItem, PkcePair, TOKEN_ENDPOINT,
  list_folder_images_url, list_folders_url_with_token, parse_drive_folders_page,
  parse_drive_images_response,
};

const CALLBACK_TIMEOUT_SECS: u64 = 180;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OAuthToken {
  pub access_token: String,
  pub expires_in: Option<u64>,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct PublishedGallery {
  pub slug: String,
  pub url: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct FolderLookup {
  pub exists: bool,
  pub slug: Option<String>,
  pub title: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct UnlockedGallery {
  pub slug: String,
  pub url: String,
  pub manifest: GalleryManifest,
}

#[derive(Debug, Error)]
pub enum ClientError {
  #[error("random generator failed: {0}")]
  Random(String),
  #[error("loopback callback listener failed: {0}")]
  Loopback(String),
  #[error("OAuth state mismatch — possible CSRF attempt")]
  StateMismatch,
  #[error("OAuth error returned by Google: {0}")]
  OAuthDenied(String),
  #[error("HTTP request failed: {0}")]
  Http(String),
  #[error("API error ({status}): {message}")]
  Api { status: u16, message: String },
  #[error("invalid JSON response: {0}")]
  InvalidJson(String),
}

#[derive(Deserialize)]
struct TokenEnvelope {
  access_token: String,
  expires_in: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PublishRequest<'a> {
  manifest: &'a GalleryManifest,
  edit_password: &'a str,
  #[serde(skip_serializing_if = "Option::is_none")]
  slug: Option<&'a str>,
  #[serde(skip_serializing_if = "Option::is_none")]
  drive_folder_id: Option<&'a str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateRequest<'a> {
  manifest: &'a GalleryManifest,
  edit_password: &'a str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PasswordRequest<'a> {
  edit_password: &'a str,
}

/// Generates a cryptographically random RFC 7636 PKCE verifier and CSRF state token.
pub fn generate_random_pkce() -> Result<PkcePair, ClientError> {
  let mut verifier_bytes = [0u8; 32];
  let mut state_bytes = [0u8; 16];
  getrandom::fill(&mut verifier_bytes).map_err(|err| ClientError::Random(err.to_string()))?;
  getrandom::fill(&mut state_bytes).map_err(|err| ClientError::Random(err.to_string()))?;
  Ok(PkcePair::from_verifier_and_state(
    URL_SAFE_NO_PAD.encode(verifier_bytes),
    URL_SAFE_NO_PAD.encode(state_bytes),
  ))
}

/// Waits for a single OAuth loopback callback on `127.0.0.1:<port>`, validates `state`,
/// renders a clean ArtCraft HTML confirmation page, and returns the authorization `code`.
pub fn wait_for_oauth_code(port: u16, expected_state: &str) -> Result<String, ClientError> {
  let listener = TcpListener::bind(("127.0.0.1", port))
    .map_err(|err| ClientError::Loopback(format!("bind 127.0.0.1:{port}: {err}")))?;
  listener
    .set_nonblocking(true)
    .map_err(|err| ClientError::Loopback(format!("nonblocking loopback: {err}")))?;

  let deadline = Instant::now() + Duration::from_secs(CALLBACK_TIMEOUT_SECS);
  loop {
    match listener.accept() {
      Ok((mut stream, _)) => {
        let _ = stream.set_nonblocking(false);
        let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
        let mut buf = [0u8; 4096];
        let read = stream.read(&mut buf).unwrap_or(0);
        let request_text = String::from_utf8_lossy(&buf[..read]);
        let first_line = request_text.lines().next().unwrap_or("");
        let target = first_line.split_whitespace().nth(1).unwrap_or("");

        if target.starts_with("/cancel") {
          let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
          return Err(ClientError::OAuthDenied("cancelled".to_string()));
        }

        if !target.starts_with("/callback") && !target.starts_with("/oauth/callback") {
          let _ = stream.write_all(b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
          continue;
        }

        let result = parse_oauth_callback_request(&request_text, expected_state);
        let html = match &result {
          Ok(_) => callback_html("Conectado", "Puedes cerrar esta pestaña y volver a GalleryCraft Desktop."),
          Err(err) => callback_html("Error de autorización", &err.to_string()),
        };
        let response = format!(
          "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
          html.len()
        );
        let _ = stream.write_all(response.as_bytes());
        let _ = stream.flush();
        return result;
      }
      Err(err) if err.kind() == ErrorKind::WouldBlock => {
        if Instant::now() >= deadline {
          return Err(ClientError::Loopback("Timed out waiting for OAuth callback".to_string()));
        }
        thread::sleep(Duration::from_millis(50));
      }
      Err(err) => {
        return Err(ClientError::Loopback(format!("accept callback: {err}")));
      }
    }
  }
}

/// Extracts and validates `code` and `state` from the raw HTTP GET callback line.
pub fn parse_oauth_callback_request(request_text: &str, expected_state: &str) -> Result<String, ClientError> {
  let first_line = request_text
    .lines()
    .next()
    .ok_or_else(|| ClientError::Loopback("empty HTTP callback request".to_string()))?;
  let target = first_line
    .split_whitespace()
    .nth(1)
    .ok_or_else(|| ClientError::Loopback("malformed HTTP request target".to_string()))?;
  let query = target.split('?').nth(1).unwrap_or("");

  let mut code = None;
  let mut state = None;
  let mut oauth_error = None;
  for pair in query.split('&') {
    let Some((k, v)) = pair.split_once('=') else {
      continue;
    };
    let decoded = percent_decode(v);
    match k {
      "code" => code = Some(decoded),
      "state" => state = Some(decoded),
      "error" => oauth_error = Some(decoded),
      _ => {}
    }
  }

  if let Some(err) = oauth_error {
    return Err(ClientError::OAuthDenied(err));
  }
  if state.as_deref() != Some(expected_state) {
    return Err(ClientError::StateMismatch);
  }
  code.filter(|c| !c.is_empty())
    .ok_or_else(|| ClientError::OAuthDenied("missing authorization code".to_string()))
}

pub fn exchange_code_for_token(
  config: &DriveAuthConfig,
  pkce: &PkcePair,
  code: &str,
) -> Result<OAuthToken, ClientError> {
  let client = build_http_client()?;
  let redirect = config.redirect_uri();
  let mut form: Vec<(&str, &str)> = vec![
    ("client_id", config.client_id.as_str()),
    ("code", code),
    ("code_verifier", pkce.code_verifier.as_str()),
    ("grant_type", "authorization_code"),
    ("redirect_uri", redirect.as_str()),
  ];
  if let Some(secret) = config.client_secret.as_deref() {
    form.push(("client_secret", secret));
  }

  let resp = client
    .post(TOKEN_ENDPOINT)
    .form(&form)
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: body,
    });
  }

  let parsed: TokenEnvelope =
    serde_json::from_str(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))?;
  Ok(OAuthToken {
    access_token: parsed.access_token,
    expires_in: parsed.expires_in,
  })
}

pub fn fetch_drive_folders(access_token: &str, page_size: u32) -> Result<Vec<DriveFolder>, ClientError> {
  let client = build_http_client()?;
  let mut all = Vec::new();
  let mut page_token: Option<String> = None;

  for _ in 0..3 {
    let url = list_folders_url_with_token(page_size, page_token.as_deref());
    let resp = client
      .get(url)
      .bearer_auth(access_token)
      .send()
      .map_err(|err| ClientError::Http(err.to_string()))?;
    let status = resp.status();
    let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
    if !status.is_success() {
      return Err(ClientError::Api {
        status: status.as_u16(),
        message: extract_api_error(&body),
      });
    }
    let (mut page, next) = parse_drive_folders_page(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))?;
    all.append(&mut page);
    page_token = next;
    if page_token.is_none() {
      break;
    }
  }
  Ok(all)
}

#[derive(Serialize)]
struct AnyonePermission<'a> {
  role: &'a str,
  #[serde(rename = "type")]
  kind: &'a str,
}

pub fn make_drive_folder_public(access_token: &str, folder_id: &str) -> Result<(), ClientError> {
  let client = build_http_client()?;
  let url = format!("{DRIVE_FILES_ENDPOINT}/{}/permissions", folder_id.trim());
  let resp = client
    .post(url)
    .bearer_auth(access_token)
    .json(&AnyonePermission {
      role: "reader",
      kind: "anyone",
    })
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  if !status.is_success() {
    let body = resp.text().unwrap_or_default();
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: extract_api_error(&body),
    });
  }
  Ok(())
}

pub fn fetch_thumbnail_bytes(url: &str) -> Result<Vec<u8>, ClientError> {
  let client = build_http_client()?;
  let resp = client
    .get(url)
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: "thumbnail fetch failed".to_string(),
    });
  }
  resp
    .bytes()
    .map(|b| b.to_vec())
    .map_err(|err| ClientError::Http(err.to_string()))
}

pub fn fetch_drive_folder_images(
  access_token: &str,
  folder_id: &str,
  page_size: u32,
) -> Result<Vec<DriveImageItem>, ClientError> {
  let client = build_http_client()?;
  let resp = client
    .get(list_folder_images_url(folder_id, page_size))
    .bearer_auth(access_token)
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: body,
    });
  }
  parse_drive_images_response(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))
}

pub fn fetch_public_folder_images_with_key(
  api_key: &str,
  folder_id: &str,
  page_size: u32,
) -> Result<Vec<DriveImageItem>, ClientError> {
  let client = build_http_client()?;
  let url = format!("{}&key={}", list_folder_images_url(folder_id, page_size), api_key.trim());
  let resp = client
    .get(url)
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: extract_api_error(&body),
    });
  }
  parse_drive_images_response(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))
}

pub fn find_gallery_by_folder(web_base_url: &str, folder_id: &str) -> Result<FolderLookup, ClientError> {
  let client = build_http_client()?;
  let endpoint = format!(
    "{}/api/galleries/by-folder?id={}",
    web_base_url.trim_end_matches('/'),
    folder_id.trim()
  );
  let resp = client
    .get(endpoint)
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  if !resp.status().is_success() {
    return Ok(FolderLookup {
      exists: false,
      slug: None,
      title: None,
    });
  }
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  serde_json::from_str(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))
}

pub fn unlock_gallery_in_d1(
  web_base_url: &str,
  slug: &str,
  edit_password: &str,
) -> Result<UnlockedGallery, ClientError> {
  let client = build_http_client()?;
  let endpoint = format!(
    "{}/api/galleries/{}/unlock",
    web_base_url.trim_end_matches('/'),
    slug.trim()
  );
  let resp = client
    .post(endpoint)
    .json(&PasswordRequest { edit_password })
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: extract_api_error(&body),
    });
  }
  serde_json::from_str(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))
}

pub fn update_gallery_in_d1(
  web_base_url: &str,
  slug: &str,
  manifest: &GalleryManifest,
  edit_password: &str,
) -> Result<PublishedGallery, ClientError> {
  let client = build_http_client()?;
  let endpoint = format!(
    "{}/api/galleries/{}",
    web_base_url.trim_end_matches('/'),
    slug.trim()
  );
  let resp = client
    .put(endpoint)
    .json(&UpdateRequest { manifest, edit_password })
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: extract_api_error(&body),
    });
  }
  serde_json::from_str(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))
}

pub fn delete_gallery_in_d1(
  web_base_url: &str,
  slug: &str,
  edit_password: &str,
) -> Result<(), ClientError> {
  let client = build_http_client()?;
  let endpoint = format!(
    "{}/api/galleries/{}",
    web_base_url.trim_end_matches('/'),
    slug.trim()
  );
  let resp = client
    .delete(endpoint)
    .json(&PasswordRequest { edit_password })
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: extract_api_error(&body),
    });
  }
  Ok(())
}

pub fn publish_gallery_to_d1(
  web_base_url: &str,
  manifest: &GalleryManifest,
  edit_password: &str,
  custom_slug: Option<&str>,
  drive_folder_id: Option<&str>,
) -> Result<PublishedGallery, ClientError> {
  let client = build_http_client()?;
  let endpoint = format!("{}/api/galleries", web_base_url.trim_end_matches('/'));
  let slug = custom_slug.map(str::trim).filter(|s| !s.is_empty());
  let payload = PublishRequest {
    manifest,
    edit_password,
    slug,
    drive_folder_id,
  };

  let resp = client
    .post(endpoint)
    .json(&payload)
    .send()
    .map_err(|err| ClientError::Http(err.to_string()))?;
  let status = resp.status();
  let body = resp.text().map_err(|err| ClientError::Http(err.to_string()))?;
  if !status.is_success() {
    return Err(ClientError::Api {
      status: status.as_u16(),
      message: extract_api_error(&body),
    });
  }

  serde_json::from_str::<PublishedGallery>(&body).map_err(|err| ClientError::InvalidJson(err.to_string()))
}

fn build_http_client() -> Result<Client, ClientError> {
  Client::builder()
    .timeout(Duration::from_secs(30))
    .build()
    .map_err(|err| ClientError::Http(err.to_string()))
}

fn extract_api_error(body: &str) -> String {
  serde_json::from_str::<serde_json::Value>(body)
    .ok()
    .and_then(|v| v.get("error").and_then(|e| e.as_str()).map(ToOwned::to_owned))
    .unwrap_or_else(|| body.chars().take(240).collect())
}

fn percent_decode(input: &str) -> String {
  let bytes = input.as_bytes();
  let mut out = Vec::with_capacity(bytes.len());
  let mut i = 0;
  while i < bytes.len() {
    match bytes[i] {
      b'+' => {
        out.push(b' ');
        i += 1;
      }
      b'%' if i + 2 < bytes.len() => {
        if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
          out.push((hi << 4) | lo);
          i += 3;
        } else {
          out.push(bytes[i]);
          i += 1;
        }
      }
      b => {
        out.push(b);
        i += 1;
      }
    }
  }
  String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
  match b {
    b'0'..=b'9' => Some(b - b'0'),
    b'a'..=b'f' => Some(b - b'a' + 10),
    b'A'..=b'F' => Some(b - b'A' + 10),
    _ => None,
  }
}

fn callback_html(heading: &str, message: &str) -> String {
  format!(
    "<!doctype html><html lang='es'><head><meta charset='utf-8'><title>GalleryCraft</title>\
     <style>body{{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;\
     background:#121316;color:#f2f1ee;font-family:Inter,system-ui,sans-serif;}}\
     main{{border:1px solid rgba(255,255,255,0.15);background:#101014;padding:32px;max-width:440px;}}\
     h1{{margin:0 0 8px;font-size:20px;}}p{{margin:0;color:rgba(242,241,238,0.65);font-size:14px;}}\
     </style></head><body><main><h1>{heading}</h1><p>{message}</p></main></body></html>"
  )
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn parses_valid_oauth_callback_and_rejects_bad_state() {
    let req = "GET /oauth/callback?code=4%2F0AbCd&state=my-state HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
    let code = parse_oauth_callback_request(req, "my-state").expect("valid callback");
    assert_eq!(code, "4/0AbCd");

    let err = parse_oauth_callback_request(req, "wrong-state");
    assert!(matches!(err, Err(ClientError::StateMismatch)));
  }

  #[test]
  fn parses_denied_oauth_callback() {
    let req = "GET /oauth/callback?error=access_denied&state=s1 HTTP/1.1\r\n\r\n";
    let err = parse_oauth_callback_request(req, "s1");
    assert!(matches!(err, Err(ClientError::OAuthDenied(_))));
  }

  #[test]
  fn generates_unique_pkce_pairs() {
    let a = generate_random_pkce().expect("pkce a");
    let b = generate_random_pkce().expect("pkce b");
    assert_ne!(a.code_verifier, b.code_verifier);
    assert_ne!(a.state, b.state);
    assert!(a.code_challenge.len() >= 40);
  }
}
