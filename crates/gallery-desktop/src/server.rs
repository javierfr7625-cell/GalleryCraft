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

use crate::vault::{VaultGallery, load_vault, remove_vault_entry, upsert_vault_entry};

static DIST_DIR: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../apps/gallery-web/dist");
const UPSTREAM_ORIGIN: &str = "https://gallerycraft.pages.dev";
const PREFERRED_PORT: u16 = 4321;
const OAUTH_LOOPBACK_PORT: u16 = 48123;
const BUILTIN_CLIENT_ID: Option<&str> = option_env!("GALLERYCRAFT_GDRIVE_CLIENT_ID");
const BUILTIN_CLIENT_SECRET: Option<&str> = option_env!("GALLERYCRAFT_GDRIVE_CLIENT_SECRET");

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

  if target.starts_with("/local/oauth/start") && method == "POST" {
    handle_local_oauth(&mut stream);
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

fn handle_local_oauth(stream: &mut TcpStream) {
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
