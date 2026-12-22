//! GalleryCraft Desktop App (ArtCraft brutalist `egui` shell).
//!
//! Guided step-by-step photographer onboarding:
//!   Step 1: Connect Google Drive (or paste a public folder link / unlock existing gallery).
//!   Step 2: Pick a Google Drive folder (with public-access reminder & duplicate check).
//!   Step 3: Name the gallery and set an edit password (clients never need a password or API Key).
//!   Step 4: Ready to deliver — copy link, open gallery, share on WhatsApp, or save gallery.json.

#![forbid(unsafe_code)]
#![deny(
  clippy::unwrap_used,
  clippy::expect_used,
  clippy::panic,
  clippy::unimplemented,
  clippy::todo,
  clippy::unreachable
)]

mod config;
mod recents;
mod theme;

use std::process::Command;
use std::sync::mpsc::{Receiver, channel};
use std::thread;

use chrono::Local;
use config::{AppConfig, has_builtin_oauth, load_config, save_config};
use eframe::egui;
use gallery_providers::gdrive::extract_drive_id;
use gallery_providers::gdrive_api::{
  DriveAuthConfig, DriveFolder, DriveImageItem, build_manifest_from_folder,
  build_oauth_authorize_url,
};
use gallery_providers::gdrive_client::{
  FolderLookup, PublishedGallery, UnlockedGallery, delete_gallery_in_d1, exchange_code_for_token,
  fetch_drive_folder_images, fetch_drive_folders, fetch_public_folder_images_with_key,
  find_gallery_by_folder, generate_random_pkce, publish_gallery_to_d1, unlock_gallery_in_d1,
  update_gallery_in_d1, wait_for_oauth_code,
};
use recents::{RecentGallery, load_recent, save_recent, upsert_recent};

const OAUTH_PORT: u16 = 48123;

fn main() -> eframe::Result {
  let options = eframe::NativeOptions {
    viewport: egui::ViewportBuilder::default()
      .with_title("GalleryCraft Desktop")
      .with_inner_size([1080.0, 720.0])
      .with_min_inner_size([840.0, 560.0]),
    ..Default::default()
  };

  eframe::run_native(
    "GalleryCraft Desktop",
    options,
    Box::new(|cc| {
      theme::apply(&cc.egui_ctx);
      Ok(Box::new(GalleryDesktopApp::new()))
    }),
  )
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum WizardStep {
  Connect,
  PickFolder,
  Details,
  Done,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ConnectionState {
  Disconnected,
  ConnectingOAuth,
  Connected,
}

enum BgEvent {
  OAuthFinished(Result<String, String>),
  FoldersLoaded(Result<Vec<DriveFolder>, String>),
  ImagesLoaded { folder_id: String, result: Result<Vec<DriveImageItem>, String> },
  FolderChecked { folder_id: String, lookup: Result<FolderLookup, String> },
  Unlocked(Result<UnlockedGallery, String>),
  Published { title: String, date: String, count: usize, result: Result<PublishedGallery, String> },
  Updated { title: String, date: String, count: usize, result: Result<PublishedGallery, String> },
  Deleted { slug: String, result: Result<(), String> },
}

struct GalleryDesktopApp {
  step: WizardStep,
  cfg: AppConfig,
  show_dev_settings: bool,
  connection: ConnectionState,
  access_token: Option<String>,
  oauth_authorize_url: Option<String>,

  drive_url_input: String,
  active_folder_id: Option<String>,
  folders: Vec<DriveFolder>,
  selected_folder_idx: Option<usize>,
  images: Vec<DriveImageItem>,
  duplicate_slug: Option<String>,

  gallery_title: String,
  gallery_date: String,
  photographer: String,
  custom_slug: String,
  edit_password: String,
  editing_slug: Option<String>,
  confirm_delete: bool,

  show_unlock: bool,
  unlock_input: String,
  unlock_password: String,

  recent: Vec<RecentGallery>,
  generated_short_link: Option<String>,
  busy: bool,
  status: String,
  rx: Option<Receiver<BgEvent>>,
}

impl GalleryDesktopApp {
  fn new() -> Self {
    let cfg = load_config();
    let show_dev_settings = !has_builtin_oauth() && cfg.client_id.trim().is_empty() && cfg.drive_api_key.trim().is_empty();
    Self {
      step: WizardStep::Connect,
      cfg,
      show_dev_settings,
      connection: ConnectionState::Disconnected,
      access_token: None,
      oauth_authorize_url: None,
      drive_url_input: String::new(),
      active_folder_id: None,
      folders: Vec::new(),
      selected_folder_idx: None,
      images: Vec::new(),
      duplicate_slug: None,
      gallery_title: String::new(),
      gallery_date: Local::now().format("%Y-%m-%d").to_string(),
      photographer: String::new(),
      custom_slug: String::new(),
      edit_password: String::new(),
      editing_slug: None,
      confirm_delete: false,
      show_unlock: false,
      unlock_input: String::new(),
      unlock_password: String::new(),
      recent: load_recent(),
      generated_short_link: None,
      busy: false,
      status: "Paso 1 de 4 — Conecta tu cuenta de Google Drive para empezar.".to_string(),
      rx: None,
    }
  }

  fn poll_bg_events(&mut self, ctx: &egui::Context) {
    let mut events = Vec::new();
    if let Some(rx) = &self.rx {
      while let Ok(ev) = rx.try_recv() {
        events.push(ev);
      }
      ctx.request_repaint_after(std::time::Duration::from_millis(120));
    }
    for ev in events {
      match ev {
        BgEvent::OAuthFinished(Ok(token)) => {
          self.busy = false;
          self.access_token = Some(token.clone());
          self.connection = ConnectionState::Connected;
          self.oauth_authorize_url = None;
          self.step = WizardStep::PickFolder;
          self.status = "Conectado. Cargando tus carpetas de Google Drive...".to_string();
          self.spawn_load_folders(token);
        }
        BgEvent::OAuthFinished(Err(err)) => {
          self.busy = false;
          self.connection = ConnectionState::Disconnected;
          self.status = format!("No se pudo iniciar sesión en Google Drive: {err}");
        }
        BgEvent::FoldersLoaded(Ok(list)) => {
          self.busy = false;
          self.folders = list;
          self.status = format!("{} carpetas listas. Elige la que quieras entregar.", self.folders.len());
        }
        BgEvent::FoldersLoaded(Err(err)) => {
          self.busy = false;
          self.status = format!("Error cargando carpetas: {err}");
        }
        BgEvent::ImagesLoaded { folder_id, result } => {
          self.busy = false;
          if self.active_folder_id.as_deref() == Some(folder_id.as_str()) {
            match result {
              Ok(imgs) => {
                self.images = imgs;
                self.status = format!("{} fotos detectadas en esta carpeta.", self.images.len());
              }
              Err(err) => {
                self.status = format!("Error leyendo fotos de Drive: {err}");
              }
            }
          }
        }
        BgEvent::FolderChecked { folder_id, lookup } => {
          if self.editing_slug.is_none() && self.active_folder_id.as_deref() == Some(folder_id.as_str()) {
            if let Ok(found) = lookup {
              if found.exists {
                if let Some(slug) = found.slug {
                  self.duplicate_slug = Some(slug.clone());
                  self.unlock_input = slug.clone();
                  self.status = format!("Esta carpeta ya está publicada como /g/{slug}. Puedes desbloquearla con tu contraseña.");
                }
              } else {
                self.duplicate_slug = None;
              }
            }
          }
        }
        BgEvent::Unlocked(Ok(unlocked)) => {
          self.busy = false;
          let photos: Vec<DriveImageItem> = unlocked
            .manifest
            .sections
            .into_iter()
            .flat_map(|s| s.photos)
            .map(|p| DriveImageItem {
              id: p.id,
              name: p.filename,
              mime_type: "image/jpeg".to_string(),
              width: p.width,
              height: p.height,
              thumbnail_link: Some(p.thumb_url),
            })
            .collect();
          self.gallery_title = unlocked.manifest.title.clone();
          self.gallery_date = unlocked.manifest.date.clone();
          self.photographer = unlocked.manifest.photographer.unwrap_or_default();
          self.images = photos;
          self.editing_slug = Some(unlocked.slug.clone());
          self.edit_password = self.unlock_password.clone();
          self.generated_short_link = Some(unlocked.url.clone());
          self.show_unlock = false;
          self.duplicate_slug = None;
          self.confirm_delete = false;
          self.step = WizardStep::Details;
          upsert_recent(
            &mut self.recent,
            RecentGallery {
              slug: unlocked.slug.clone(),
              title: self.gallery_title.clone(),
              date: self.gallery_date.clone(),
              url: unlocked.url,
              photo_count: self.images.len(),
            },
          );
          self.status = format!("Galería /g/{} desbloqueada. Edita los datos y pulsa Guardar cambios.", unlocked.slug);
        }
        BgEvent::Unlocked(Err(err)) => {
          self.busy = false;
          self.status = format!("Contraseña incorrecta o galería no encontrada: {err}");
        }
        BgEvent::Published { title, date, count, result } => {
          self.busy = false;
          match result {
            Ok(pub_res) => {
              self.editing_slug = Some(pub_res.slug.clone());
              self.generated_short_link = Some(pub_res.url.clone());
              self.step = WizardStep::Done;
              upsert_recent(
                &mut self.recent,
                RecentGallery {
                  slug: pub_res.slug,
                  title,
                  date,
                  url: pub_res.url.clone(),
                  photo_count: count,
                },
              );
              self.status = format!("Lista para entregar: {}", pub_res.url);
            }
            Err(err) => {
              self.status = format!("Error publicando: {err}");
            }
          }
        }
        BgEvent::Updated { title, date, count, result } => {
          self.busy = false;
          match result {
            Ok(pub_res) => {
              self.generated_short_link = Some(pub_res.url.clone());
              self.step = WizardStep::Done;
              upsert_recent(
                &mut self.recent,
                RecentGallery {
                  slug: pub_res.slug.clone(),
                  title,
                  date,
                  url: pub_res.url,
                  photo_count: count,
                },
              );
              self.status = format!("Cambios guardados en /g/{}.", pub_res.slug);
            }
            Err(err) => {
              self.status = format!("Error guardando cambios: {err}");
            }
          }
        }
        BgEvent::Deleted { slug, result } => {
          self.busy = false;
          match result {
            Ok(()) => {
              self.recent.retain(|item| item.slug != slug);
              save_recent(&self.recent);
              self.editing_slug = None;
              self.edit_password.clear();
              self.images.clear();
              self.gallery_title.clear();
              self.generated_short_link = None;
              self.confirm_delete = false;
              self.step = WizardStep::PickFolder;
              self.status = format!("Galería /g/{slug} eliminada.");
            }
            Err(err) => {
              self.status = format!("Error eliminando galería: {err}");
            }
          }
        }
      }
    }
  }

  fn ensure_channel(&mut self) -> std::sync::mpsc::Sender<BgEvent> {
    let (tx, rx) = channel();
    self.rx = Some(rx);
    tx
  }

  fn start_google_drive_connect(&mut self) {
    save_config(&self.cfg);
    let cfg = match DriveAuthConfig::with_secret(
      self.cfg.client_id.clone(),
      Some(self.cfg.client_secret.clone()),
      OAUTH_PORT,
    ) {
      Ok(c) => c,
      Err(_) => {
        self.show_dev_settings = true;
        self.status = "Falta OAuth Desktop Client ID en la configuración de desarrollador.".to_string();
        return;
      }
    };
    let pkce = match generate_random_pkce() {
      Ok(p) => p,
      Err(err) => {
        self.status = format!("Error generando PKCE: {err}");
        return;
      }
    };

    let auth_url = build_oauth_authorize_url(&cfg, &pkce);
    self.oauth_authorize_url = Some(auth_url.clone());
    self.connection = ConnectionState::ConnectingOAuth;
    self.busy = true;
    self.status = "Se ha abierto el navegador para iniciar sesión en Google Drive...".to_string();
    open_in_browser(&auth_url);

    let tx = self.ensure_channel();
    thread::spawn(move || {
      let res = wait_for_oauth_code(OAUTH_PORT, &pkce.state)
        .and_then(|code| exchange_code_for_token(&cfg, &pkce, &code))
        .map(|tok| tok.access_token)
        .map_err(|err| err.to_string());
      let _ = tx.send(BgEvent::OAuthFinished(res));
    });
  }

  fn spawn_load_folders(&mut self, token: String) {
    self.busy = true;
    let tx = self.ensure_channel();
    thread::spawn(move || {
      let res = fetch_drive_folders(&token, 50).map_err(|e| e.to_string());
      let _ = tx.send(BgEvent::FoldersLoaded(res));
    });
  }

  fn select_folder(&mut self, folder: DriveFolder) {
    self.active_folder_id = Some(folder.id.clone());
    self.gallery_title = folder.name.clone();
    self.duplicate_slug = None;
    self.images.clear();
    let web_url = self.cfg.web_base_url.clone();
    let check_id = folder.id.clone();
    let tx = self.ensure_channel();
    let tx_check = tx.clone();
    thread::spawn(move || {
      let lookup = find_gallery_by_folder(&web_url, &check_id).map_err(|e| e.to_string());
      let _ = tx_check.send(BgEvent::FolderChecked { folder_id: check_id, lookup });
    });

    if let Some(tok) = self.access_token.clone() {
      self.busy = true;
      self.status = format!("Leyendo fotos de \"{}\"...", folder.name);
      let fid = folder.id;
      thread::spawn(move || {
        let res = fetch_drive_folder_images(&tok, &fid, 200).map_err(|e| e.to_string());
        let _ = tx.send(BgEvent::ImagesLoaded { folder_id: fid, result: res });
      });
    }
  }

  fn load_from_drive_url(&mut self) {
    let raw = self.drive_url_input.trim().to_string();
    let Some(folder_id) = extract_drive_id(&raw).map(ToOwned::to_owned) else {
      self.status = "Pega un enlace válido de carpeta de Google Drive.".to_string();
      return;
    };

    self.active_folder_id = Some(folder_id.clone());
    self.duplicate_slug = None;
    self.images.clear();
    let web_url = self.cfg.web_base_url.clone();
    let check_id = folder_id.clone();

    if let Some(tok) = self.access_token.clone() {
      self.busy = true;
      self.status = "Leyendo fotos de la carpeta de Google Drive...".to_string();
      let tx = self.ensure_channel();
      let tx_check = tx.clone();
      thread::spawn(move || {
        let lookup = find_gallery_by_folder(&web_url, &check_id).map_err(|e| e.to_string());
        let _ = tx_check.send(BgEvent::FolderChecked { folder_id: check_id, lookup });
      });
      thread::spawn(move || {
        let res = fetch_drive_folder_images(&tok, &folder_id, 200).map_err(|e| e.to_string());
        let _ = tx.send(BgEvent::ImagesLoaded { folder_id, result: res });
      });
      return;
    }

    if !self.cfg.drive_api_key.trim().is_empty() {
      save_config(&self.cfg);
      let api_key = self.cfg.drive_api_key.trim().to_string();
      self.busy = true;
      self.status = "Leyendo carpeta pública de Google Drive...".to_string();
      let tx = self.ensure_channel();
      let tx_check = tx.clone();
      thread::spawn(move || {
        let lookup = find_gallery_by_folder(&web_url, &check_id).map_err(|e| e.to_string());
        let _ = tx_check.send(BgEvent::FolderChecked { folder_id: check_id, lookup });
      });
      thread::spawn(move || {
        let res = fetch_public_folder_images_with_key(&api_key, &folder_id, 200).map_err(|e| e.to_string());
        let _ = tx.send(BgEvent::ImagesLoaded { folder_id, result: res });
      });
      return;
    }

    self.show_dev_settings = true;
    self.step = WizardStep::Connect;
    self.status = "Para leer carpetas sin API Key, usa Conectar con Google Drive (OAuth) o pega una API Key en configuración.".to_string();
  }

  fn unlock_existing(&mut self) {
    let Some(slug) = extract_slug(&self.unlock_input) else {
      self.status = "Pega un enlace /g/<alias> válido o escribe el alias.".to_string();
      return;
    };
    if self.unlock_password.len() < 4 {
      self.status = "Introduce la contraseña (mín. 4 caracteres).".to_string();
      return;
    }
    let web_url = self.cfg.web_base_url.clone();
    let pwd = self.unlock_password.clone();
    self.busy = true;
    self.status = format!("Desbloqueando /g/{slug}...");
    let tx = self.ensure_channel();
    thread::spawn(move || {
      let res = unlock_gallery_in_d1(&web_url, &slug, &pwd).map_err(|e| e.to_string());
      let _ = tx.send(BgEvent::Unlocked(res));
    });
  }

  fn build_current_manifest(&self) -> (String, gallery_schema::GalleryManifest) {
    let folder_id = self.active_folder_id.clone().unwrap_or_else(|| "gdrive-folder".to_string());
    let title = if self.gallery_title.trim().is_empty() {
      "Mi Galería".to_string()
    } else {
      self.gallery_title.trim().to_string()
    };
    let folder = DriveFolder {
      id: folder_id.clone(),
      name: title,
      modified_time: None,
      photo_count_hint: Some(self.images.len()),
    };
    let date_iso = if self.gallery_date.trim().len() == 10 {
      self.gallery_date.trim().to_string()
    } else {
      Local::now().format("%Y-%m-%d").to_string()
    };
    let photographer = Some(self.photographer.trim().to_string()).filter(|s| !s.is_empty());
    let manifest = build_manifest_from_folder(&folder, &date_iso, photographer, &self.images);
    (folder_id, manifest)
  }

  fn publish_or_update(&mut self) {
    if self.images.is_empty() {
      self.status = "Primero elige una carpeta con fotos.".to_string();
      return;
    }
    if self.edit_password.len() < 4 {
      self.status = "Asigna una contraseña de edición (mín. 4 caracteres).".to_string();
      return;
    }
    let (folder_id, manifest) = self.build_current_manifest();
    let web_url = self.cfg.web_base_url.clone();
    let pwd = self.edit_password.clone();
    let title = manifest.title.clone();
    let date = manifest.date.clone();
    let count = self.images.len();

    self.busy = true;
    let tx = self.ensure_channel();
    if let Some(slug) = self.editing_slug.clone() {
      self.status = format!("Guardando cambios en /g/{slug}...");
      thread::spawn(move || {
        let res = update_gallery_in_d1(&web_url, &slug, &manifest, &pwd).map_err(|e| e.to_string());
        let _ = tx.send(BgEvent::Updated { title, date, count, result: res });
      });
    } else {
      let slug = Some(self.custom_slug.clone()).filter(|s| !s.trim().is_empty());
      let f_id = if folder_id == "gdrive-folder" { None } else { Some(folder_id) };
      self.status = format!("Publicando \"{title}\"...");
      thread::spawn(move || {
        let res = publish_gallery_to_d1(&web_url, &manifest, &pwd, slug.as_deref(), f_id.as_deref())
          .map_err(|e| e.to_string());
        let _ = tx.send(BgEvent::Published { title, date, count, result: res });
      });
    }
  }

  fn delete_current(&mut self) {
    let Some(slug) = self.editing_slug.clone() else {
      return;
    };
    let web_url = self.cfg.web_base_url.clone();
    let pwd = self.edit_password.clone();
    self.busy = true;
    self.status = format!("Eliminando /g/{slug}...");
    let tx = self.ensure_channel();
    thread::spawn(move || {
      let res = delete_gallery_in_d1(&web_url, &slug, &pwd).map_err(|e| e.to_string());
      let _ = tx.send(BgEvent::Deleted { slug, result: res });
    });
  }

  fn render_stepper(&self, ui: &mut egui::Ui) {
    let steps = [
      (WizardStep::Connect, "01", "Conectar"),
      (WizardStep::PickFolder, "02", "Carpeta"),
      (WizardStep::Details, "03", "Título y clave"),
      (WizardStep::Done, "04", "Entregar"),
    ];
    ui.horizontal(|ui| {
      for (i, (s, num, label)) in steps.iter().enumerate() {
        let active = self.step == *s;
        let color = if active { theme::ACCENT_INK } else { theme::FAINT };
        let bg = if active { theme::WASH_SELECTED } else { egui::Color32::TRANSPARENT };
        let stroke = if active { egui::Stroke::new(1.0_f32, theme::ACCENT) } else { theme::hairline() };
        egui::Frame::new()
          .fill(bg)
          .stroke(stroke)
          .corner_radius(theme::RADIUS_CONTROL)
          .inner_margin(egui::Margin::symmetric(10, 5))
          .show(ui, |ui| {
            ui.label(egui::RichText::new(format!("{num}  {label}")).monospace().size(11.0).color(color));
          });
        if i + 1 < steps.len() {
          ui.label(egui::RichText::new("—").color(theme::LINE_STRONG));
        }
      }
    });
  }
}

impl eframe::App for GalleryDesktopApp {
  fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
    self.poll_bg_events(ctx);

    egui::TopBottomPanel::top("topbar")
      .exact_height(56.0)
      .frame(egui::Frame::new().fill(theme::PANEL).stroke(theme::hairline()).inner_margin(egui::Margin::symmetric(20, 10)))
      .show(ctx, |ui| {
        ui.horizontal_centered(|ui| {
          ui.label(egui::RichText::new("GalleryCraft").strong().size(16.0).color(theme::INK_STRONG));
          ui.add_space(16.0);
          self.render_stepper(ui);

          ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if ui.button("¿Ya tienes una galería?").clicked() {
              self.show_unlock = !self.show_unlock;
            }
          });
        });
      });

    egui::TopBottomPanel::bottom("statusbar")
      .exact_height(32.0)
      .frame(egui::Frame::new().fill(theme::PANEL).stroke(theme::hairline()).inner_margin(egui::Margin::symmetric(20, 6)))
      .show(ctx, |ui| {
        ui.label(egui::RichText::new(&self.status).monospace().size(11.0).color(theme::MUTED));
      });

    egui::CentralPanel::default()
      .frame(egui::Frame::new().fill(theme::BG).inner_margin(egui::Margin::same(28)))
      .show(ctx, |ui| {
        egui::ScrollArea::vertical().show(ui, |ui| {
          ui.vertical_centered(|ui| {
            ui.set_max_width(680.0);

            if self.show_unlock {
              self.render_unlock_card(ui);
              ui.add_space(18.0);
            }

            match self.step {
              WizardStep::Connect => self.render_step_connect(ctx, ui),
              WizardStep::PickFolder => self.render_step_pick_folder(ui),
              WizardStep::Details => self.render_step_details(ui),
              WizardStep::Done => self.render_step_done(ctx, ui),
            }
          });
        });
      });
  }
}

impl GalleryDesktopApp {
  fn render_unlock_card(&mut self, ui: &mut egui::Ui) {
    egui::Frame::new()
      .fill(theme::PANEL)
      .stroke(egui::Stroke::new(1.0_f32, theme::ACCENT))
      .inner_margin(egui::Margin::same(18))
      .show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.label(egui::RichText::new("EDITAR GALERÍA EXISTENTE").monospace().size(11.0).color(theme::ACCENT_INK));
        ui.add_space(6.0);
        ui.label(egui::RichText::new("Pega el enlace de tu galería y la contraseña que elegiste al crearla.").size(13.0).color(theme::MUTED));
        ui.add_space(10.0);
        ui.horizontal(|ui| {
          ui.add(egui::TextEdit::singleline(&mut self.unlock_input).hint_text("https://gallerycraft.pages.dev/g/...").desired_width(300.0));
          ui.add(egui::TextEdit::singleline(&mut self.unlock_password).password(true).hint_text("Contraseña").desired_width(180.0));
          if ui.add_enabled(!self.busy, egui::Button::new("Abrir")).clicked() {
            self.unlock_existing();
          }
          if ui.button("Cerrar").clicked() {
            self.show_unlock = false;
          }
        });
      });
  }

  fn render_step_connect(&mut self, ctx: &egui::Context, ui: &mut egui::Ui) {
    egui::Frame::new()
      .fill(theme::PANEL)
      .stroke(theme::hairline())
      .inner_margin(egui::Margin::same(32))
      .show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.label(egui::RichText::new("PASO 1 DE 4").monospace().size(11.0).color(theme::ACCENT_INK));
        ui.add_space(8.0);
        ui.label(egui::RichText::new("Conecta tu Google Drive").strong().size(28.0).color(theme::INK_STRONG));
        ui.add_space(8.0);
        ui.label(
          egui::RichText::new("Inicia sesión con tu cuenta de Google para elegir directamente tu carpeta de fotos y crear un enlace corto para tu cliente. Tus fotos nunca salen de tu Drive.")
            .size(14.0)
            .color(theme::MUTED),
        );
        ui.add_space(22.0);

        ui.horizontal(|ui| {
          let label = if self.connection == ConnectionState::ConnectingOAuth {
            "Esperando inicio de sesión..."
          } else {
            "Conectar con Google Drive"
          };
          let btn = egui::Button::new(egui::RichText::new(label).strong().size(14.0).color(theme::INVERT_FG))
            .fill(theme::INVERT_BG)
            .min_size(egui::vec2(240.0, 42.0))
            .corner_radius(theme::RADIUS_CONTROL);
          if ui.add_enabled(!self.busy, btn).clicked() {
            self.start_google_drive_connect();
          }

          let alt_btn = egui::Button::new("Ya tengo el enlace de la carpeta →")
            .min_size(egui::vec2(220.0, 42.0))
            .corner_radius(theme::RADIUS_CONTROL);
          if ui.add(alt_btn).clicked() {
            self.step = WizardStep::PickFolder;
            self.status = "Paso 2 de 4 — Pega el enlace de tu carpeta pública de Google Drive.".to_string();
          }
        });

        if let Some(url) = &self.oauth_authorize_url {
          ui.add_space(12.0);
          if ui.button("Volver a copiar enlace de Google Sign-In").clicked() {
            ctx.copy_text(url.clone());
          }
        }

        ui.add_space(20.0);
        ui.separator();
        ui.add_space(10.0);

        if ui.small_button(if self.show_dev_settings { "Ocultar configuración de desarrollador" } else { "Configuración de desarrollador (solo 1 vez)" }).clicked() {
          self.show_dev_settings = !self.show_dev_settings;
        }
        if self.show_dev_settings {
          ui.add_space(8.0);
          ui.label(egui::RichText::new("OAuth Desktop Client ID (Google Cloud)").size(11.0).color(theme::MUTED));
          ui.add(egui::TextEdit::singleline(&mut self.cfg.client_id).desired_width(f32::INFINITY).hint_text("xxxx.apps.googleusercontent.com"));
          ui.add_space(4.0);
          ui.label(egui::RichText::new("OAuth Client Secret (Desktop App)").size(11.0).color(theme::MUTED));
          ui.add(egui::TextEdit::singleline(&mut self.cfg.client_secret).password(true).desired_width(f32::INFINITY).hint_text("GOCSPX-..."));
          ui.add_space(4.0);
          ui.label(egui::RichText::new("API Key (opcional, para pegar enlaces públicos sin OAuth)").size(11.0).color(theme::MUTED));
          ui.add(egui::TextEdit::singleline(&mut self.cfg.drive_api_key).password(true).desired_width(f32::INFINITY).hint_text("AIzaSy..."));
          ui.add_space(6.0);
          if ui.button("Guardar configuración").clicked() {
            save_config(&self.cfg);
            self.show_dev_settings = false;
            self.status = "Configuración guardada localmente.".to_string();
          }
        }

        if !self.recent.is_empty() {
          ui.add_space(18.0);
          ui.separator();
          ui.add_space(10.0);
          ui.label(egui::RichText::new("TUS GALERÍAS RECIENTES").monospace().size(11.0).color(theme::MUTED));
          ui.add_space(6.0);
          let recent_copy = self.recent.clone();
          for item in &recent_copy {
            ui.horizontal(|ui| {
              ui.label(egui::RichText::new(&item.title).color(theme::INK_STRONG));
              ui.label(egui::RichText::new(format!("/g/{}", item.slug)).monospace().size(11.0).color(theme::ACCENT_INK));
              ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui.small_button("Editar").clicked() {
                  self.show_unlock = true;
                  self.unlock_input = item.slug.clone();
                  self.unlock_password.clear();
                }
                if ui.small_button("Ver").clicked() {
                  open_in_browser(&item.url);
                }
              });
            });
          }
        }
      });
  }

  fn render_step_pick_folder(&mut self, ui: &mut egui::Ui) {
    egui::Frame::new()
      .fill(theme::PANEL)
      .stroke(theme::hairline())
      .inner_margin(egui::Margin::same(28))
      .show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.label(egui::RichText::new("PASO 2 DE 4").monospace().size(11.0).color(theme::ACCENT_INK));
        ui.add_space(6.0);
        ui.label(egui::RichText::new("Elige tu carpeta de fotos").strong().size(24.0).color(theme::INK_STRONG));
        ui.add_space(8.0);
        ui.label(
          egui::RichText::new("Importante: en Google Drive comparte la carpeta como \"Cualquier persona con el enlace\" (Lector) para que tus clientes puedan ver y descargar las fotos.")
            .size(12.0)
            .color(theme::INK),
        );
        ui.add_space(16.0);

        ui.label(egui::RichText::new("Pega el enlace de tu carpeta pública de Drive:").size(12.0).color(theme::MUTED));
        ui.add_space(4.0);
        ui.horizontal(|ui| {
          ui.add(egui::TextEdit::singleline(&mut self.drive_url_input).hint_text("https://drive.google.com/drive/folders/...").desired_width(470.0));
          let btn = egui::Button::new(egui::RichText::new("Cargar").color(theme::INVERT_FG).strong())
            .fill(theme::INVERT_BG)
            .corner_radius(theme::RADIUS_CONTROL);
          if ui.add_enabled(!self.busy, btn).clicked() {
            self.load_from_drive_url();
          }
        });

        if !self.folders.is_empty() {
          ui.add_space(16.0);
          ui.label(egui::RichText::new("O elige una carpeta de tu cuenta:").size(12.0).color(theme::MUTED));
          ui.add_space(6.0);
          let mut clicked = None;
          egui::ScrollArea::vertical().max_height(220.0).show(ui, |ui| {
            for (idx, folder) in self.folders.iter().enumerate() {
              let selected = self.selected_folder_idx == Some(idx);
              let stroke = if selected { egui::Stroke::new(1.0_f32, theme::ACCENT) } else { theme::hairline() };
              let resp = egui::Frame::new()
                .fill(if selected { theme::WASH_SELECTED } else { theme::CONTROLS })
                .stroke(stroke)
                .inner_margin(egui::Margin::same(10))
                .show(ui, |ui| {
                  ui.set_width(ui.available_width());
                  ui.label(egui::RichText::new(&folder.name).color(theme::INK_STRONG));
                })
                .response
                .interact(egui::Sense::click());
              if resp.clicked() {
                clicked = Some(idx);
              }
              ui.add_space(4.0);
            }
          });
          if let Some(idx) = clicked {
            self.selected_folder_idx = Some(idx);
            if let Some(folder) = self.folders.get(idx).cloned() {
              self.select_folder(folder);
            }
          }
        }

        if let Some(slug) = self.duplicate_slug.clone() {
          ui.add_space(12.0);
          egui::Frame::new()
            .fill(theme::SUNKEN)
            .stroke(egui::Stroke::new(1.0_f32, theme::ACCENT))
            .inner_margin(egui::Margin::same(12))
            .show(ui, |ui| {
              ui.label(egui::RichText::new(format!("Esta carpeta ya está publicada como /g/{slug}.")).color(theme::ACCENT_INK));
              if ui.button("Desbloquear con mi contraseña para editarla").clicked() {
                self.show_unlock = true;
                self.unlock_input = slug;
              }
            });
        }

        if !self.images.is_empty() {
          ui.add_space(12.0);
          ui.label(egui::RichText::new(format!("✓ {} fotos listas para publicar", self.images.len())).strong().color(theme::ACCENT_INK));
        }

        ui.add_space(20.0);
        ui.horizontal(|ui| {
          if ui.button("← Atrás").clicked() {
            self.step = WizardStep::Connect;
          }
          ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let next_btn = egui::Button::new(egui::RichText::new("Siguiente →").strong().color(theme::INK_STRONG))
              .fill(theme::ACCENT)
              .min_size(egui::vec2(140.0, 38.0))
              .corner_radius(theme::RADIUS_CONTROL);
            if ui.add_enabled(!self.images.is_empty(), next_btn).clicked() {
              self.step = WizardStep::Details;
              self.status = "Paso 3 de 4 — Ponle título y una contraseña de edición.".to_string();
            }
          });
        });
      });
  }

  fn render_step_details(&mut self, ui: &mut egui::Ui) {
    egui::Frame::new()
      .fill(theme::PANEL)
      .stroke(theme::hairline())
      .inner_margin(egui::Margin::same(28))
      .show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.label(egui::RichText::new("PASO 3 DE 4").monospace().size(11.0).color(theme::ACCENT_INK));
        ui.add_space(6.0);
        let heading = match &self.editing_slug {
          Some(slug) => format!("Editar /g/{slug}"),
          None => "Personaliza y protege tu galería".to_string(),
        };
        ui.label(egui::RichText::new(heading).strong().size(24.0).color(theme::INK_STRONG));
        ui.add_space(4.0);
        ui.label(
          egui::RichText::new(format!("{} fotos cargadas · Tus clientes entrarán SIN contraseña y SIN API Key.", self.images.len()))
            .size(13.0)
            .color(theme::MUTED),
        );
        ui.add_space(18.0);

        ui.label(egui::RichText::new("Título de la galería").size(12.0).color(theme::MUTED));
        ui.add(egui::TextEdit::singleline(&mut self.gallery_title).desired_width(f32::INFINITY).hint_text("Ej. Boda Valeria & Mateo"));
        ui.add_space(10.0);

        ui.horizontal(|ui| {
          ui.vertical(|ui| {
            ui.label(egui::RichText::new("Fecha (YYYY-MM-DD)").size(12.0).color(theme::MUTED));
            ui.add(egui::TextEdit::singleline(&mut self.gallery_date).desired_width(180.0));
          });
          ui.vertical(|ui| {
            ui.label(egui::RichText::new("Fotógrafo o estudio (opcional)").size(12.0).color(theme::MUTED));
            ui.add(egui::TextEdit::singleline(&mut self.photographer).desired_width(260.0));
          });
        });
        ui.add_space(10.0);

        if self.editing_slug.is_none() {
          ui.label(egui::RichText::new("Enlace corto opcional (alias)").size(12.0).color(theme::MUTED));
          ui.add(egui::TextEdit::singleline(&mut self.custom_slug).desired_width(260.0).hint_text("ej. motos-domingo (vacío = automático)"));
          ui.add_space(10.0);
        }

        ui.label(egui::RichText::new("Contraseña de edición (solo para ti)").size(12.0).color(theme::MUTED));
        ui.add(egui::TextEdit::singleline(&mut self.edit_password).password(true).desired_width(260.0).hint_text("Mínimo 4 caracteres"));
        ui.label(egui::RichText::new("Guárdala bien — te servirá para cambiar el título, fotos o borrarla más adelante.").size(11.0).color(theme::FAINT));

        ui.add_space(22.0);
        ui.horizontal(|ui| {
          if ui.button("← Atrás").clicked() {
            self.step = WizardStep::PickFolder;
          }
          if self.editing_slug.is_some() {
            if self.confirm_delete {
              if ui.button("Confirmar eliminar").clicked() {
                self.delete_current();
              }
              if ui.button("Cancelar").clicked() {
                self.confirm_delete = false;
              }
            } else if ui.button("Eliminar galería").clicked() {
              self.confirm_delete = true;
            }
          }
          ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let label = if self.editing_slug.is_some() { "Guardar cambios →" } else { "Publicar galería →" };
            let btn = egui::Button::new(egui::RichText::new(label).strong().color(theme::INK_STRONG))
              .fill(theme::ACCENT)
              .min_size(egui::vec2(170.0, 40.0))
              .corner_radius(theme::RADIUS_CONTROL);
            if ui.add_enabled(!self.busy, btn).clicked() {
              self.publish_or_update();
            }
          });
        });
      });
  }

  fn render_step_done(&mut self, ctx: &egui::Context, ui: &mut egui::Ui) {
    egui::Frame::new()
      .fill(theme::PANEL)
      .stroke(egui::Stroke::new(1.0_f32, theme::ACCENT))
      .inner_margin(egui::Margin::same(32))
      .show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.label(egui::RichText::new("PASO 4 DE 4 · COMPLETADO").monospace().size(11.0).color(theme::ACCENT_INK));
        ui.add_space(8.0);
        ui.label(egui::RichText::new("Tu galería está lista para entregar").strong().size(26.0).color(theme::INK_STRONG));
        ui.add_space(6.0);
        ui.label(
          egui::RichText::new("Envía este enlace a tu cliente por WhatsApp o correo. Lo abrirá al instante sin cuenta y sin API Key.")
            .size(13.0)
            .color(theme::MUTED),
        );

        if let Some(link) = self.generated_short_link.clone() {
          ui.add_space(16.0);
          egui::Frame::new().fill(theme::SUNKEN).stroke(theme::hairline()).inner_margin(egui::Margin::same(14)).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(egui::RichText::new(&link).monospace().size(15.0).color(theme::INK_STRONG));
          });
          ui.add_space(14.0);
          ui.horizontal(|ui| {
            let copy_btn = egui::Button::new(egui::RichText::new("Copiar enlace").strong().color(theme::INVERT_FG))
              .fill(theme::INVERT_BG)
              .min_size(egui::vec2(140.0, 38.0))
              .corner_radius(theme::RADIUS_CONTROL);
            if ui.add(copy_btn).clicked() {
              ctx.copy_text(link.clone());
              self.status = "Enlace copiado al portapapeles.".to_string();
            }
            if ui.add(egui::Button::new("Abrir galería").min_size(egui::vec2(130.0, 38.0))).clicked() {
              open_in_browser(&link);
            }
          });
        }

        ui.add_space(22.0);
        ui.separator();
        ui.add_space(12.0);
        ui.horizontal(|ui| {
          if ui.button("← Seguir editando esta galería").clicked() {
            self.step = WizardStep::Details;
          }
          ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if ui.button("+ Crear otra galería").clicked() {
              self.editing_slug = None;
              self.custom_slug.clear();
              self.edit_password.clear();
              self.gallery_title.clear();
              self.images.clear();
              self.generated_short_link = None;
              self.step = WizardStep::PickFolder;
            }
          });
        });
      });
  }
}

fn extract_slug(input: &str) -> Option<String> {
  let trimmed = input.trim();
  if trimmed.is_empty() {
    return None;
  }
  if let Some(after) = trimmed.split("/g/").nth(1) {
    let candidate = after.split(['/', '?', '#']).next()?;
    if candidate.len() >= 3 {
      return Some(candidate.to_string());
    }
  }
  if let Some(after) = trimmed.split("s=").nth(1) {
    let candidate = after.split(['&', '#']).next()?;
    if candidate.len() >= 3 {
      return Some(candidate.to_string());
    }
  }
  if trimmed.len() >= 3 && trimmed.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') {
    return Some(trimmed.to_string());
  }
  None
}

fn open_in_browser(url: &str) {
  #[cfg(target_os = "windows")]
  {
    // Use rundll32 directly so cmd.exe never splits '&' query parameters in OAuth URLs.
    let _ = Command::new("rundll32")
      .args(["url.dll,FileProtocolHandler", url])
      .spawn();
  }
  #[cfg(target_os = "macos")]
  {
    let _ = Command::new("open").arg(url).spawn();
  }
  #[cfg(target_os = "linux")]
  {
    let _ = Command::new("xdg-open").arg(url).spawn();
  }
}
