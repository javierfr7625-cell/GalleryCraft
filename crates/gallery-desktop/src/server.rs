//! Embedded static asset server (`apps/gallery-web/dist`) + `/api/*` proxy
//! to Cloudflare D1 (`https://gallerycraft.pages.dev`).

use std::env;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::Command;
use std::thread;
use std::time::Duration;

use gallery_providers::gdrive_api::{DriveAuthConfig, build_oauth_authorize_url};
use gallery_providers::gdrive_client::{
  exchange_code_for_token, generate_random_pkce, wait_for_oauth_code,
};
use include_dir::{Dir, include_dir};
use reqwest::Method;
use reqwest::blocking::Client;
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::vault::{VaultGallery, load_vault, remove_vault_entry, upsert_vault_entry};

static DIST_DIR: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../apps/gallery-web/dist");
const UPSTREAM_ORIGIN: &str = "https://gallerycraft.pages.dev";
const PREFERRED_PORT: u16 = 4321;
const OAUTH_LOOPBACK_PORT: u16 = 48123;
const BUILTIN_CLIENT_ID: Option<&str> = option_env!("GALLERYCRAFT_GDRIVE_CLIENT_ID");
const BUILTIN_CLIENT_SECRET: Option<&str> = option_env!("GALLERYCRAFT_GDRIVE_CLIENT_SECRET");
const BUILTIN_DROPBOX_APP_KEY: Option<&str> = option_env!("GALLERYCRAFT_DROPBOX_APP_KEY");

pub fn start_embedded_server() -> Result<u16, String> {
  let listener = TcpListener::bind(("127.0.0.1", PREFERRED_PORT))
    .or_else(|_| TcpListener::bind(("127.0.0.1", 0)))
    .map_err(|err| format!("failed to bind local UI server: {err}"))?;
  let port = listener
    .local_addr()
    .map_err(|err| format!("failed to read local port: {err}"))?
    .port();

  let client = Client::builder()
    .timeout(Duration::from_secs(20))
    .user_agent("GalleryCraft-Desktop/0.1")
    .build()
    .map_err(|err| format!("failed to build HTTP client: {err}"))?;

  thread::spawn(move || {
    for stream in listener.incoming().flatten() {
      let client = client.clone();
      thread::spawn(move || {
        handle_connection(stream, &client);
      });
    }
  });

  Ok(port)
}

fn handle_connection(mut stream: TcpStream, client: &Client) {
  let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
  let mut reader = match stream.try_clone() {
    Ok(cloned) => BufReader::new(cloned),
    Err(_) => return,
  };

  let mut request_line = String::new();
  if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
    return;
  }
  let mut parts = request_line.split_whitespace();
  let method = parts.next().unwrap_or("GET").to_string();
  let target = parts.next().unwrap_or("/").to_string();

  let mut content_length: usize = 0;
  let mut content_type: Option<String> = None;
  loop {
    let mut line = String::new();
    if reader.read_line(&mut line).unwrap_or(0) == 0 {
      break;
    }
    let trimmed = line.trim_end_matches(['\r', '\n']);
    if trimmed.is_empty() {
      break;
    }
    if let Some((k, v)) = trimmed.split_once(':') {
      if k.eq_ignore_ascii_case("content-length") {
        content_length = v.trim().parse::<usize>().unwrap_or(0);
      } else if k.eq_ignore_ascii_case("content-type") {
        content_type = Some(v.trim().to_string());
      }
    }
  }

  let mut body = vec![0u8; content_length.min(4 * 1024 * 1024)];
  if !body.is_empty() && reader.read_exact(&mut body).is_err() {
    return;
  }

  if target.starts_with("/api/") {
    proxy_api(&mut stream, client, &method, &target, content_type.as_deref(), body);
    return;
  }

  if target.starts_with("/local/vault") {
    handle_local_vault(&mut stream, &method, &target, &body);
    return;
  }

  if target.starts_with("/local/oauth/dropbox/start") && method == "POST" {
    handle_local_dropbox_oauth(&mut stream, client);
    return;
  }

  if target.starts_with("/local/oauth/dropbox/refresh") && method == "POST" {
    handle_local_dropbox_refresh(&mut stream, client);
    return;
  }

  if target.starts_with("/local/oauth/dropbox/session") && method == "DELETE" {
    save_desktop_dropbox_refresh_token(None);
    write_http_response(&mut stream, 200, "application/json; charset=utf-8", br#"{"ok":true}"#);
    return;
  }

  if target.starts_with("/local/oauth/start") && method == "POST" {
    handle_local_oauth(&mut stream);
    return;
  }

  if target.starts_with("/local/update/check") && method == "GET" {
    handle_local_update_check(&mut stream, client);
    return;
  }

  if target.starts_with("/local/update/install") && method == "POST" {
    handle_local_update_install(&mut stream, client, &body);
    return;
  }

  if target.starts_with("/local/thumb") && method == "GET" {
    handle_local_thumb(&mut stream, client, &target);
    return;
  }

  serve_static(&mut stream, &target);
}

#[derive(Default, Deserialize)]
struct DesktopOAuthFile {
  #[serde(default)]
  client_id: String,
  #[serde(default)]
  client_secret: String,
  #[serde(default)]
  dropbox_app_key: String,
}

fn config_json_path() -> Option<PathBuf> {
  env::var_os("APPDATA")
    .or_else(|| env::var_os("HOME"))
    .map(PathBuf::from)
    .map(|base| base.join("GalleryCraft").join("config.json"))
}

fn load_desktop_dropbox_refresh_token() -> Option<String> {
  let path = config_json_path()?;
  let text = fs::read_to_string(path).ok()?;
  let val: serde_json::Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
  val
    .get("dropbox_refresh_token")
    .and_then(|v| v.as_str())
    .map(str::trim)
    .filter(|s| !s.is_empty())
    .map(ToString::to_string)
}

fn save_desktop_dropbox_refresh_token(refresh_token: Option<&str>) {
  let Some(path) = config_json_path() else {
    return;
  };
  let mut root = fs::read_to_string(&path)
    .ok()
    .and_then(|t| serde_json::from_str::<serde_json::Value>(t.trim_start_matches('\u{feff}')).ok())
    .and_then(|v| v.as_object().cloned())
    .unwrap_or_default();

  match refresh_token.map(str::trim).filter(|s| !s.is_empty()) {
    Some(tok) => {
      root.insert("dropbox_refresh_token".to_string(), serde_json::Value::String(tok.to_string()));
    }
    None => {
      root.remove("dropbox_refresh_token");
    }
  }
  if let Some(parent) = path.parent() {
    let _ = fs::create_dir_all(parent);
  }
  if let Ok(json) = serde_json::to_string_pretty(&serde_json::Value::Object(root)) {
    let _ = fs::write(path, json);
  }
}

fn load_desktop_dropbox_key() -> String {
  let mut key = BUILTIN_DROPBOX_APP_KEY.unwrap_or_default().trim().to_string();
  if key.is_empty() {
    if let Some(base) = env::var_os("APPDATA").or_else(|| env::var_os("HOME")).map(PathBuf::from) {
      let path = base.join("GalleryCraft").join("config.json");
      if let Ok(text) = fs::read_to_string(path) {
        if let Ok(parsed) = serde_json::from_str::<DesktopOAuthFile>(text.trim_start_matches('\u{feff}')) {
          if !parsed.dropbox_app_key.trim().is_empty() {
            key = parsed.dropbox_app_key.trim().to_string();
          }
        }
      }
    }
  }
  key
}

fn load_desktop_oauth_creds() -> (String, Option<String>) {
  let mut cid = BUILTIN_CLIENT_ID.unwrap_or_default().trim().to_string();
  let mut sec = BUILTIN_CLIENT_SECRET.unwrap_or_default().trim().to_string();

  if let Some(base) = env::var_os("APPDATA").or_else(|| env::var_os("HOME")).map(PathBuf::from) {
    let path = base.join("GalleryCraft").join("config.json");
    if let Ok(text) = fs::read_to_string(path) {
      if let Ok(parsed) = serde_json::from_str::<DesktopOAuthFile>(&text) {
        if cid.is_empty() && !parsed.client_id.trim().is_empty() {
          cid = parsed.client_id.trim().to_string();
        }
        if sec.is_empty() && !parsed.client_secret.trim().is_empty() {
          sec = parsed.client_secret.trim().to_string();
        }
      }
    }
  }

  let secret_opt = if sec.is_empty() { None } else { Some(sec) };
  (cid, secret_opt)
}

pub fn open_in_system_browser(url: &str) {
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let escaped = url.replace('\'', "''");
    let script = format!("Start-Process -FilePath '{escaped}'");
    let spawned = Command::new("powershell")
      .args(["-NoProfile", "-NonInteractive", "-Command", &script])
      .creation_flags(CREATE_NO_WINDOW)
      .spawn();
    if spawned.is_err() {
      let _ = Command::new("cmd")
        .args(["/C", "start", "", url])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
    }
  }
  #[cfg(target_os = "macos")]
  {
    let _ = Command::new("open").arg(url).spawn();
  }
  #[cfg(all(unix, not(target_os = "macos")))]
  {
    let _ = Command::new("xdg-open").arg(url).spawn();
  }
}

fn cancel_pending_oauth_loopback() {
  if let Ok(addr) = format!("127.0.0.1:{OAUTH_LOOPBACK_PORT}").parse() {
    if let Ok(mut conn) = TcpStream::connect_timeout(&addr, Duration::from_millis(120)) {
      let _ = conn.write_all(b"GET /cancel HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
      let _ = conn.flush();
      drop(conn);
      thread::sleep(Duration::from_millis(80));
    }
  }
}

fn handle_local_oauth(stream: &mut TcpStream) {
  cancel_pending_oauth_loopback();
  let (client_id, client_secret) = load_desktop_oauth_creds();
  let Ok(cfg) = DriveAuthConfig::with_secret(client_id, client_secret, OAUTH_LOOPBACK_PORT) else {
    write_http_response(
      stream,
      400,
      "application/json; charset=utf-8",
      br#"{"error":"Falta Desktop OAuth Client ID en %APPDATA%\\GalleryCraft\\config.json"}"#,
    );
    return;
  };
  let Ok(pkce) = generate_random_pkce() else {
    write_http_response(
      stream,
      500,
      "application/json; charset=utf-8",
      br#"{"error":"Failed to generate PKCE challenge"}"#,
    );
    return;
  };

  let auth_url = build_oauth_authorize_url(&cfg, &pkce);
  open_in_system_browser(&auth_url);

  match wait_for_oauth_code(OAUTH_LOOPBACK_PORT, &pkce.state)
    .and_then(|code| exchange_code_for_token(&cfg, &pkce, &code))
  {
    Ok(token) => {
      let json = serde_json::json!({
        "accessToken": token.access_token,
        "expiresIn": token.expires_in.unwrap_or(3500),
      })
      .to_string();
      write_http_response(stream, 200, "application/json; charset=utf-8", json.as_bytes());
    }
    Err(err) => {
      let json = serde_json::json!({ "error": err.to_string() }).to_string();
      write_http_response(stream, 400, "application/json; charset=utf-8", json.as_bytes());
    }
  }
}

fn handle_local_dropbox_oauth(stream: &mut TcpStream, client: &Client) {
  cancel_pending_oauth_loopback();
  let app_key = load_desktop_dropbox_key();
  if app_key.is_empty() {
    write_http_response(
      stream,
      400,
      "application/json; charset=utf-8",
      br#"{"error":"Missing dropbox_app_key in %APPDATA%\\GalleryCraft\\config.json"}"#,
    );
    return;
  }
  let Ok(pkce) = generate_random_pkce() else {
    write_http_response(
      stream,
      500,
      "application/json; charset=utf-8",
      br#"{"error":"Failed to generate PKCE challenge"}"#,
    );
    return;
  };

  let redirect_uri = format!("http://127.0.0.1:{OAUTH_LOOPBACK_PORT}/callback");
  let auth_url = format!(
    "https://www.dropbox.com/oauth2/authorize?client_id={app_key}&response_type=code&code_challenge={}&code_challenge_method=S256&redirect_uri={}&state={}&token_access_type=offline",
    pkce.code_challenge,
    redirect_uri.replace(':', "%3A").replace('/', "%2F"),
    pkce.state
  );
  open_in_system_browser(&auth_url);

  let code = match wait_for_oauth_code(OAUTH_LOOPBACK_PORT, &pkce.state) {
    Ok(c) => c,
    Err(err) => {
      let json = serde_json::json!({ "error": err.to_string() }).to_string();
      write_http_response(stream, 400, "application/json; charset=utf-8", json.as_bytes());
      return;
    }
  };

  let params = [
    ("code", code.as_str()),
    ("grant_type", "authorization_code"),
    ("client_id", app_key.as_str()),
    ("redirect_uri", redirect_uri.as_str()),
    ("code_verifier", pkce.code_verifier.as_str()),
  ];

  match client.post("https://api.dropboxapi.com/oauth2/token").form(&params).send() {
    Ok(resp) if resp.status().is_success() => {
      if let Ok(parsed) = resp.json::<serde_json::Value>() {
        if let Some(tok) = parsed.get("access_token").and_then(|v| v.as_str()) {
          let expires_in = parsed.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(14_400);
          if let Some(rt) = parsed.get("refresh_token").and_then(|v| v.as_str()) {
            save_desktop_dropbox_refresh_token(Some(rt));
          }
          let json = serde_json::json!({
            "accessToken": tok,
            "expiresIn": expires_in,
          })
          .to_string();
          write_http_response(stream, 200, "application/json; charset=utf-8", json.as_bytes());
          return;
        }
      }
      write_http_response(
        stream,
        400,
        "application/json; charset=utf-8",
        br#"{"error":"Dropbox did not return access_token"}"#,
      );
    }
    Ok(resp) => {
      let msg = format!("{{\"error\":\"Dropbox token exchange failed ({})\"}}", resp.status());
      write_http_response(stream, 400, "application/json; charset=utf-8", msg.as_bytes());
    }
    Err(err) => {
      let json = serde_json::json!({ "error": err.to_string() }).to_string();
      write_http_response(stream, 502, "application/json; charset=utf-8", json.as_bytes());
    }
  }
}

fn handle_local_dropbox_refresh(stream: &mut TcpStream, client: &Client) {
  let app_key = load_desktop_dropbox_key();
  let Some(refresh_token) = load_desktop_dropbox_refresh_token() else {
    write_http_response(stream, 404, "application/json; charset=utf-8", br#"{"error":"No saved Dropbox refresh token"}"#);
    return;
  };
  if app_key.is_empty() {
    write_http_response(stream, 400, "application/json; charset=utf-8", br#"{"error":"Missing dropbox_app_key"}"#);
    return;
  }

  let params = [
    ("grant_type", "refresh_token"),
    ("refresh_token", refresh_token.as_str()),
    ("client_id", app_key.as_str()),
  ];

  match client.post("https://api.dropboxapi.com/oauth2/token").form(&params).send() {
    Ok(resp) if resp.status().is_success() => {
      if let Ok(parsed) = resp.json::<serde_json::Value>() {
        if let Some(tok) = parsed.get("access_token").and_then(|v| v.as_str()) {
          let expires_in = parsed.get("expires_in").and_then(|v| v.as_u64()).unwrap_or(14_400);
          let json = serde_json::json!({
            "accessToken": tok,
            "expiresIn": expires_in,
          })
          .to_string();
          write_http_response(stream, 200, "application/json; charset=utf-8", json.as_bytes());
          return;
        }
      }
      write_http_response(stream, 400, "application/json; charset=utf-8", br#"{"error":"Invalid refresh response"}"#);
    }
    Ok(resp) => {
      if resp.status().as_u16() == 400 || resp.status().as_u16() == 401 {
        save_desktop_dropbox_refresh_token(None);
      }
      let msg = format!("{{\"error\":\"Dropbox refresh failed ({})\"}}", resp.status());
      write_http_response(stream, 400, "application/json; charset=utf-8", msg.as_bytes());
    }
    Err(err) => {
      let json = serde_json::json!({ "error": err.to_string() }).to_string();
      write_http_response(stream, 502, "application/json; charset=utf-8", json.as_bytes());
    }
  }
}

fn handle_local_vault(stream: &mut TcpStream, method: &str, target: &str, body: &[u8]) {
  match method {
    "GET" => {
      let list = load_vault();
      let json = serde_json::to_string(&list).unwrap_or_else(|_| "[]".to_string());
      write_http_response(stream, 200, "application/json; charset=utf-8", json.as_bytes());
    }
    "POST" => {
      let Ok(entry) = serde_json::from_slice::<VaultGallery>(body) else {
        write_http_response(
          stream,
          400,
          "application/json; charset=utf-8",
          br#"{"error":"Invalid vault entry"}"#,
        );
        return;
      };
      let list = upsert_vault_entry(entry);
      let json = serde_json::to_string(&list).unwrap_or_else(|_| "[]".to_string());
      write_http_response(stream, 200, "application/json; charset=utf-8", json.as_bytes());
    }
    "DELETE" => {
      let slug = target
        .split("slug=")
        .nth(1)
        .and_then(|s| s.split('&').next())
        .unwrap_or("");
      let list = remove_vault_entry(slug);
      let json = serde_json::to_string(&list).unwrap_or_else(|_| "[]".to_string());
      write_http_response(stream, 200, "application/json; charset=utf-8", json.as_bytes());
    }
    _ => {
      write_http_response(stream, 405, "application/json; charset=utf-8", br#"{"error":"Method not allowed"}"#);
    }
  }
}

fn proxy_api(
  stream: &mut TcpStream,
  client: &Client,
  method_str: &str,
  target: &str,
  content_type: Option<&str>,
  body: Vec<u8>,
) {
  let method = Method::from_bytes(method_str.as_bytes()).unwrap_or(Method::GET);
  let url = format!("{UPSTREAM_ORIGIN}{target}");
  let mut req = client.request(method, &url);
  if let Some(ct) = content_type {
    req = req.header("Content-Type", ct);
  }
  if !body.is_empty() {
    req = req.body(body);
  }

  match req.send() {
    Ok(resp) => {
      let status = resp.status().as_u16();
      let ct = resp
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("application/json; charset=utf-8")
        .to_string();
      let bytes = resp.bytes().map(|b| b.to_vec()).unwrap_or_default();
      write_http_response(stream, status, &ct, &bytes);
    }
    Err(err) => {
      let msg = format!("{{\"error\":\"Upstream request failed: {err}\"}}");
      write_http_response(stream, 502, "application/json; charset=utf-8", msg.as_bytes());
    }
  }
}

fn serve_static(stream: &mut TcpStream, target: &str) {
  let path_only = target.split(['?', '#']).next().unwrap_or("/");
  let rel = path_only.trim_start_matches('/');

  let candidates = if rel.is_empty() {
    vec!["index.html".to_string()]
  } else {
    vec![
      rel.to_string(),
      format!("{}/index.html", rel.trim_end_matches('/')),
    ]
  };

  for candidate in &candidates {
    if let Some(file) = DIST_DIR.get_file(candidate) {
      let mime = mime_for_path(candidate);
      write_http_response(stream, 200, mime, file.contents());
      return;
    }
  }

  // Fallback for dynamic `/g/<slug>` routes: redirect cleanly to `/?s=<slug>`
  if let Some(slug) = rel.strip_prefix("g/").map(|s| s.trim_end_matches('/')) {
    if !slug.is_empty() {
      let loc = format!("/?s={slug}");
      let resp = format!(
        "HTTP/1.1 302 Found\r\nLocation: {loc}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
      );
      let _ = stream.write_all(resp.as_bytes());
      return;
    }
  }

  if let Some(index) = DIST_DIR.get_file("index.html") {
    write_http_response(stream, 200, "text/html; charset=utf-8", index.contents());
  } else {
    write_http_response(stream, 404, "text/plain; charset=utf-8", b"Not Found");
  }
}

fn write_http_response(stream: &mut TcpStream, status: u16, content_type: &str, body: &[u8]) {
  let reason = match status {
    200 => "OK",
    404 => "Not Found",
    502 => "Bad Gateway",
    _ => "OK",
  };
  let header = format!(
    "HTTP/1.1 {status} {reason}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
    body.len()
  );
  let _ = stream.write_all(header.as_bytes());
  let _ = stream.write_all(body);
  let _ = stream.flush();
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
  let cleaned = raw.trim().trim_start_matches(['v', 'V']);
  let core = cleaned.split(['-', '+']).next()?;
  let mut parts = core.split('.');
  let major = parts.next()?.parse::<u64>().ok()?;
  let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
  let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
  Some((major, minor, patch))
}

fn handle_local_update_check(stream: &mut TcpStream, client: &Client) {
  let current = env!("CARGO_PKG_VERSION");
  let api_url = "https://api.github.com/repos/javierfr7625-cell/GalleryCraft/releases/latest";

  let resp = match client
    .get(api_url)
    .header("Accept", "application/vnd.github+json")
    .header("User-Agent", format!("GalleryCraft-Desktop/{current}"))
    .send()
  {
    Ok(r) if r.status().is_success() => r,
    _ => {
      let body = serde_json::json!({
        "currentVersion": current,
        "updateAvailable": false,
        "error": "No se pudo comprobar actualizaciones ahora mismo."
      });
      write_http_response(stream, 200, "application/json; charset=utf-8", body.to_string().as_bytes());
      return;
    }
  };

  let Ok(json) = resp.json::<serde_json::Value>() else {
    let body = serde_json::json!({
      "currentVersion": current,
      "updateAvailable": false
    });
    write_http_response(stream, 200, "application/json; charset=utf-8", body.to_string().as_bytes());
    return;
  };

  let latest_tag = json.get("tag_name").and_then(|v| v.as_str()).unwrap_or(current);
  let release_url = json
    .get("html_url")
    .and_then(|v| v.as_str())
    .unwrap_or("https://github.com/javierfr7625-cell/GalleryCraft/releases/latest");

  let mut installer_url: Option<String> = None;
  let mut portable_url: Option<String> = None;
  if let Some(assets) = json.get("assets").and_then(|v| v.as_array()) {
    for asset in assets {
      let name = asset.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
      let dl = asset.get("browser_download_url").and_then(|v| v.as_str()).unwrap_or("");
      if name.ends_with(".exe") && name.contains("setup") {
        installer_url = Some(dl.to_string());
      } else if name.ends_with(".zip") && name.contains("desktop") {
        portable_url = Some(dl.to_string());
      }
    }
  }

  let update_available = match (parse_semver(latest_tag), parse_semver(current)) {
    (Some(latest), Some(cur)) => latest > cur,
    _ => false,
  };

  let body = serde_json::json!({
    "currentVersion": current,
    "latestVersion": latest_tag.trim_start_matches(['v', 'V']),
    "updateAvailable": update_available,
    "releaseUrl": release_url,
    "installerUrl": installer_url,
    "portableUrl": portable_url,
  });
  write_http_response(stream, 200, "application/json; charset=utf-8", body.to_string().as_bytes());
}

fn handle_local_update_install(stream: &mut TcpStream, client: &Client, body: &[u8]) {
  #[derive(Deserialize)]
  struct InstallReq {
    url: String,
  }

  let Ok(req) = serde_json::from_slice::<InstallReq>(body) else {
    write_http_response(stream, 400, "application/json; charset=utf-8", br#"{"error":"Solicitud invalida."}"#);
    return;
  };

  let allowed_prefix = "https://github.com/javierfr7625-cell/GalleryCraft/releases/download/";
  if !req.url.starts_with(allowed_prefix) || !req.url.to_lowercase().ends_with(".exe") {
    write_http_response(stream, 400, "application/json; charset=utf-8", br#"{"error":"URL de instalador no permitida."}"#);
    return;
  }

  let bytes = match client
    .get(&req.url)
    .header("User-Agent", format!("GalleryCraft-Desktop/{}", env!("CARGO_PKG_VERSION")))
    .send()
    .and_then(|r| r.error_for_status())
    .and_then(|r| r.bytes())
  {
    Ok(b) => b,
    Err(_) => {
      write_http_response(stream, 502, "application/json; charset=utf-8", br#"{"error":"No se pudo descargar el instalador."}"#);
      return;
    }
  };

  let installer_path = env::temp_dir().join("GalleryCraft-Desktop-Setup.exe");
  if fs::write(&installer_path, &bytes).is_err() {
    write_http_response(stream, 500, "application/json; charset=utf-8", br#"{"error":"No se pudo guardar el instalador."}"#);
    return;
  }

  if Command::new(&installer_path).arg("/SILENT").spawn().is_err() {
    write_http_response(stream, 500, "application/json; charset=utf-8", br#"{"error":"No se pudo iniciar el instalador."}"#);
    return;
  }

  write_http_response(stream, 200, "application/json; charset=utf-8", br#"{"ok":true}"#);
  thread::spawn(|| {
    thread::sleep(Duration::from_millis(600));
    std::process::exit(0);
  });
}

const THUMB_CACHE_MAX_BYTES: u64 = 150 * 1024 * 1024;
const THUMB_CACHE_TARGET_BYTES: u64 = 135 * 1024 * 1024;
const THUMB_MAX_SINGLE_BYTES: usize = 8 * 1024 * 1024;

fn thumb_cache_dir() -> Option<PathBuf> {
  env::var_os("APPDATA")
    .or_else(|| env::var_os("HOME"))
    .map(PathBuf::from)
    .map(|base| base.join("GalleryCraft").join("thumb-cache"))
}

fn is_allowed_thumb_url(url: &str) -> bool {
  let Some(rest) = url.strip_prefix("https://") else {
    return false;
  };
  let host = rest
    .split(['/', '?', '#'])
    .next()
    .unwrap_or("")
    .split(':')
    .next()
    .unwrap_or("")
    .to_ascii_lowercase();
  if host.is_empty() {
    return false;
  }
  matches!(
    host.as_str(),
    "lh3.googleusercontent.com"
      | "drive.google.com"
      | "www.dropbox.com"
      | "gallerycraft.pages.dev"
  ) || host.ends_with(".googleusercontent.com")
    || host.ends_with(".dropboxusercontent.com")
    || host.ends_with(".r2.dev")
    || host.ends_with(".r2.cloudflarestorage.com")
    || host.ends_with(".pcloud.com")
}

fn detect_image_mime(bytes: &[u8]) -> &'static str {
  if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
    "image/jpeg"
  } else if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
    "image/png"
  } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
    "image/webp"
  } else if bytes.starts_with(b"GIF8") {
    "image/gif"
  } else {
    "application/octet-stream"
  }
}

fn percent_decode_simple(input: &str) -> String {
  let bytes = input.as_bytes();
  let mut out = Vec::with_capacity(bytes.len());
  let mut i = 0;
  while i < bytes.len() {
    if bytes[i] == b'%' && i + 2 < bytes.len() {
      let hi = (bytes[i + 1] as char).to_digit(16);
      let lo = (bytes[i + 2] as char).to_digit(16);
      if let (Some(h), Some(l)) = (hi, lo) {
        out.push((h * 16 + l) as u8);
        i += 3;
        continue;
      }
    } else if bytes[i] == b'+' {
      out.push(b' ');
      i += 1;
      continue;
    }
    out.push(bytes[i]);
    i += 1;
  }
  String::from_utf8_lossy(&out).into_owned()
}

fn prune_thumb_cache(dir: &PathBuf) {
  let Ok(entries) = fs::read_dir(dir) else {
    return;
  };
  let mut files = Vec::new();
  let mut total: u64 = 0;
  for entry in entries.flatten() {
    let path = entry.path();
    if path.extension().and_then(|e| e.to_str()) != Some("bin") {
      continue;
    }
    if let Ok(meta) = entry.metadata() {
      let len = meta.len();
      let mtime = meta.modified().unwrap_or(std::time::SystemTime::UNIX_EPOCH);
      total = total.saturating_add(len);
      files.push((path, len, mtime));
    }
  }
  if total <= THUMB_CACHE_MAX_BYTES {
    return;
  }
  files.sort_by_key(|f| f.2);
  for (path, len, _) in files {
    if total <= THUMB_CACHE_TARGET_BYTES {
      break;
    }
    if fs::remove_file(&path).is_ok() {
      total = total.saturating_sub(len);
    }
  }
}

fn handle_local_thumb(stream: &mut TcpStream, client: &Client, target: &str) {
  let query = target.split_once('?').map(|(_, q)| q).unwrap_or("");
  let raw_url = query
    .split('&')
    .find_map(|pair| pair.strip_prefix("url="))
    .map(percent_decode_simple)
    .unwrap_or_default();

  if !is_allowed_thumb_url(&raw_url) {
    write_http_response(stream, 400, "text/plain; charset=utf-8", b"Disallowed thumbnail URL");
    return;
  }

  let Some(cache_dir) = thumb_cache_dir() else {
    write_http_response(stream, 500, "text/plain; charset=utf-8", b"Cache dir unavailable");
    return;
  };

  let mut hasher = Sha256::new();
  hasher.update(raw_url.as_bytes());
  let digest = hasher.finalize();
  let mut hex = String::with_capacity(digest.len() * 2);
  for b in digest {
    use std::fmt::Write as _;
    let _ = write!(hex, "{b:02x}");
  }
  let file_path = cache_dir.join(format!("{hex}.bin"));

  if let Ok(cached) = fs::read(&file_path) {
    if !cached.is_empty() {
      write_cached_image_response(stream, detect_image_mime(&cached), &cached);
      return;
    }
  }

  let resp = match client
    .get(&raw_url)
    .header("Referer", "")
    .header("User-Agent", format!("GalleryCraft-Desktop/{}", env!("CARGO_PKG_VERSION")))
    .send()
  {
    Ok(r) if r.status().is_success() => r,
    Ok(r) => {
      let status = r.status().as_u16();
      write_http_response(stream, status, "text/plain; charset=utf-8", b"Upstream thumbnail error");
      return;
    }
    Err(_) => {
      write_http_response(stream, 502, "text/plain; charset=utf-8", b"Failed to fetch thumbnail");
      return;
    }
  };

  let Ok(bytes) = resp.bytes() else {
    write_http_response(stream, 502, "text/plain; charset=utf-8", b"Failed to read thumbnail");
    return;
  };
  let mime = detect_image_mime(&bytes);

  if bytes.len() <= THUMB_MAX_SINGLE_BYTES {
    let _ = fs::create_dir_all(&cache_dir);
    if fs::write(&file_path, &bytes).is_ok() {
      prune_thumb_cache(&cache_dir);
    }
  }

  write_cached_image_response(stream, mime, &bytes);
}

fn write_cached_image_response(stream: &mut TcpStream, content_type: &str, body: &[u8]) {
  let header = format!(
    "HTTP/1.1 200 OK\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: public, max-age=604800\r\nConnection: close\r\n\r\n",
    body.len()
  );
  let _ = stream.write_all(header.as_bytes());
  let _ = stream.write_all(body);
  let _ = stream.flush();
}

fn mime_for_path(path: &str) -> &'static str {
  if path.ends_with(".html") {
    "text/html; charset=utf-8"
  } else if path.ends_with(".js") || path.ends_with(".mjs") {
    "application/javascript; charset=utf-8"
  } else if path.ends_with(".css") {
    "text/css; charset=utf-8"
  } else if path.ends_with(".svg") {
    "image/svg+xml"
  } else if path.ends_with(".png") {
    "image/png"
  } else if path.ends_with(".jpg") || path.ends_with(".jpeg") {
    "image/jpeg"
  } else if path.ends_with(".json") || path.ends_with(".webmanifest") {
    "application/json; charset=utf-8"
  } else {
    "application/octet-stream"
  }
}
