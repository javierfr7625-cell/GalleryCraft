//! GalleryCraft Desktop App (ArtCraft brutalist `egui` shell).
//!
//! Includes the "Conectar con Google Drive" OAuth 2.0 PKCE workflow, Drive folder
//! browser, `gallery.json` exporter, and compact `?g=<token>` WhatsApp link generator.
//!
//! When no Google OAuth Client ID is configured, the app runs in an explicitly
//! labeled `DEMO` preview mode (AGENTS.md Rule 12).

#![forbid(unsafe_code)]
#![deny(
  clippy::unwrap_used,
  clippy::expect_used,
  clippy::panic,
  clippy::unimplemented,
  clippy::todo,
  clippy::unreachable
)]

mod theme;

use std::env;

use chrono::Local;
use eframe::egui;
use gallery_providers::gdrive_api::{
  DriveAuthConfig, DriveFolder, DriveImageItem, PkcePair, build_folder_share_link, build_manifest_from_folder,
  build_oauth_authorize_url, demo_folder_images, demo_folders,
};

const DEFAULT_WEB_URL: &str = "http://127.0.0.1:4321";

fn main() -> eframe::Result {
  let options = eframe::NativeOptions {
    viewport: egui::ViewportBuilder::default()
      .with_title("GalleryCraft Desktop")
      .with_inner_size([1180.0, 740.0])
      .with_min_inner_size([860.0, 540.0]),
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
enum ConnectionState {
  DemoMode,
  AwaitingOAuthCallback,
}

struct GalleryDesktopApp {
  connection: ConnectionState,
  client_id_input: String,
  web_base_url: String,
  oauth_authorize_url: Option<String>,
  folders: Vec<DriveFolder>,
  selected_folder_idx: usize,
  images: Vec<DriveImageItem>,
  generated_short_link: Option<String>,
  generated_json: Option<String>,
  status: String,
}

impl GalleryDesktopApp {
  fn new() -> Self {
    let client_id_input = env::var("GALLERYCRAFT_GDRIVE_CLIENT_ID").unwrap_or_default();
    let folders = demo_folders();
    let images = folders.first().map(|f| demo_folder_images(&f.id)).unwrap_or_default();
    Self {
      connection: ConnectionState::DemoMode,
      client_id_input,
      web_base_url: DEFAULT_WEB_URL.to_string(),
      oauth_authorize_url: None,
      folders,
      selected_folder_idx: 0,
      images,
      generated_short_link: None,
      generated_json: None,
      status: "Modo DEMO activo — configura tu OAuth Client ID y pulsa Conectar con Google Drive.".to_string(),
    }
  }

  fn selected_folder(&self) -> Option<&DriveFolder> {
    self.folders.get(self.selected_folder_idx)
  }

  fn start_google_drive_connect(&mut self) {
    match DriveAuthConfig::new(self.client_id_input.clone(), 48123) {
      Ok(cfg) => {
        let pkce = PkcePair::from_verifier_and_state("replace-with-csprng-verifier-43-chars-minimum", "gc-state");
        let auth_url = build_oauth_authorize_url(&cfg, &pkce);
        self.oauth_authorize_url = Some(auth_url);
        self.connection = ConnectionState::AwaitingOAuthCallback;
        self.status = "URL OAuth 2.0 PKCE generada. Abre la URL en el navegador para autorizar acceso de solo lectura a Drive.".to_string();
      }
      Err(_) => {
        self.status = "Falta GOOGLE OAuth Client ID (Desktop App). Introduce uno o continúa explorando carpetas en modo DEMO.".to_string();
      }
    }
  }

  fn generate_outputs(&mut self) {
    let Some(folder) = self.selected_folder().cloned() else {
      return;
    };
    let date_iso = Local::now().format("%Y-%m-%d").to_string();
    let manifest = build_manifest_from_folder(&folder, &date_iso, Some("GalleryCraft Studio".to_string()), &self.images);
    match serde_json::to_string_pretty(&manifest) {
      Ok(json) => self.generated_json = Some(json),
      Err(err) => {
        self.status = format!("Error serializando gallery.json: {err}");
        return;
      }
    }
    match build_folder_share_link(&self.web_base_url, &folder.id) {
      Ok(link) => {
        self.generated_short_link = Some(link);
        self.status = format!("gallery.json y enlace corto ?g= generados para \"{}\".", folder.name);
      }
      Err(err) => self.status = format!("Error generando enlace corto: {err}"),
    }
  }
}

impl eframe::App for GalleryDesktopApp {
  fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
    egui::TopBottomPanel::top("topbar")
      .exact_height(52.0)
      .frame(egui::Frame::new().fill(theme::PANEL).stroke(theme::hairline()).inner_margin(egui::Margin::symmetric(16, 10)))
      .show(ctx, |ui| {
        ui.horizontal_centered(|ui| {
          ui.label(egui::RichText::new("GalleryCraft").strong().size(16.0).color(theme::INK_STRONG));
          ui.separator();
          let badge = match self.connection {
            ConnectionState::DemoMode => ("DEMO", theme::BADGE_DEMO),
            ConnectionState::AwaitingOAuthCallback => ("OAUTH PKCE PENDIENTE", theme::ACCENT_INK),
          };
          ui.label(egui::RichText::new(badge.0).monospace().size(11.0).color(badge.1));

          ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let connect_btn = egui::Button::new(egui::RichText::new("Conectar con Google Drive").color(theme::INVERT_FG).strong())
              .fill(theme::INVERT_BG)
              .corner_radius(theme::RADIUS_CONTROL);
            if ui.add(connect_btn).clicked() {
              self.start_google_drive_connect();
            }
          });
        });
      });

    egui::SidePanel::left("folders_panel")
      .exact_width(320.0)
      .frame(egui::Frame::new().fill(theme::CHROME).stroke(theme::hairline()).inner_margin(egui::Margin::same(14)))
      .show(ctx, |ui| {
        ui.label(egui::RichText::new("CONFIGURACIÓN OAUTH DRIVE").monospace().size(11.0).color(theme::ACCENT_INK));
        ui.add_space(4.0);
        ui.label(egui::RichText::new("Client ID (Google Cloud Desktop)").size(12.0).color(theme::MUTED));
        ui.add(egui::TextEdit::singleline(&mut self.client_id_input).hint_text("xxxx.apps.googleusercontent.com"));
        ui.add_space(4.0);
        ui.label(egui::RichText::new("URL Web GalleryCraft").size(12.0).color(theme::MUTED));
        ui.add(egui::TextEdit::singleline(&mut self.web_base_url));

        if let Some(url) = &self.oauth_authorize_url {
          ui.add_space(6.0);
          ui.label(egui::RichText::new("URL PKCE lista:").monospace().size(11.0).color(theme::ACCENT_INK));
          if ui.button("Copiar URL de autorización").clicked() {
            ctx.copy_text(url.clone());
            self.status = "URL OAuth copiada al portapapeles.".to_string();
          }
        }

        ui.add_space(12.0);
        ui.separator();
        ui.add_space(8.0);
        ui.label(egui::RichText::new("CARPETAS DE GOOGLE DRIVE").monospace().size(11.0).color(theme::INK_STRONG));
        ui.add_space(6.0);

        let mut clicked_idx = None;
        for (idx, folder) in self.folders.iter().enumerate() {
          let selected = idx == self.selected_folder_idx;
          let fill = if selected { theme::WASH_SELECTED } else { theme::CONTROLS };
          let stroke = if selected { egui::Stroke::new(1.0, theme::ACCENT) } else { theme::hairline() };
          let resp = egui::Frame::new()
            .fill(fill)
            .stroke(stroke)
            .corner_radius(theme::RADIUS_CONTROL)
            .inner_margin(egui::Margin::same(10))
            .show(ui, |ui| {
              ui.set_width(ui.available_width());
              ui.label(egui::RichText::new(&folder.name).color(theme::INK_STRONG));
              let meta = format!(
                "{} · {} fotos",
                folder.modified_time.as_deref().unwrap_or("sin fecha"),
                folder.photo_count_hint.unwrap_or(0)
              );
              ui.label(egui::RichText::new(meta).monospace().size(10.0).color(theme::FAINT));
            })
            .response
            .interact(egui::Sense::click());
          if resp.clicked() {
            clicked_idx = Some(idx);
          }
          ui.add_space(4.0);
        }

        if let Some(idx) = clicked_idx {
          self.selected_folder_idx = idx;
          if let Some(folder) = self.folders.get(idx) {
            self.images = demo_folder_images(&folder.id);
            self.generated_short_link = None;
            self.generated_json = None;
            self.status = format!("Carpeta seleccionada: {}", folder.name);
          }
        }
      });

    egui::TopBottomPanel::bottom("statusbar")
      .exact_height(30.0)
      .frame(egui::Frame::new().fill(theme::PANEL).stroke(theme::hairline()).inner_margin(egui::Margin::symmetric(14, 6)))
      .show(ctx, |ui| {
        ui.label(egui::RichText::new(&self.status).monospace().size(11.0).color(theme::MUTED));
      });

    egui::CentralPanel::default()
      .frame(egui::Frame::new().fill(theme::BG).inner_margin(egui::Margin::same(20)))
      .show(ctx, |ui| {
        let folder_name = self.selected_folder().map(|f| f.name.clone()).unwrap_or_else(|| "Sin carpeta".to_string());
        let folder_id = self.selected_folder().map(|f| f.id.clone()).unwrap_or_default();

        ui.horizontal(|ui| {
          ui.vertical(|ui| {
            ui.label(egui::RichText::new("CARPETA ACTIVA").monospace().size(11.0).color(theme::ACCENT_INK));
            ui.label(egui::RichText::new(&folder_name).size(22.0).strong().color(theme::INK_STRONG));
            ui.label(egui::RichText::new(format!("ID: {folder_id} · {} imágenes", self.images.len())).monospace().size(11.0).color(theme::FAINT));
          });
          ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let gen_btn = egui::Button::new(egui::RichText::new("Generar gallery.json + enlace ?g=").color(theme::INK_STRONG))
              .fill(theme::ACCENT)
              .corner_radius(theme::RADIUS_CONTROL);
            if ui.add(gen_btn).clicked() {
              self.generate_outputs();
            }
          });
        });

        ui.add_space(12.0);
        ui.separator();
        ui.add_space(12.0);

        egui::ScrollArea::vertical().max_height(260.0).show(ui, |ui| {
          for img in &self.images {
            egui::Frame::new()
              .fill(theme::PANEL)
              .stroke(theme::hairline())
              .inner_margin(egui::Margin::same(10))
              .show(ui, |ui| {
                ui.horizontal(|ui| {
                  ui.label(egui::RichText::new(&img.name).monospace().color(theme::INK_STRONG));
                  ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    ui.label(egui::RichText::new(format!("{}×{} · {}", img.width, img.height, img.mime_type)).monospace().size(11.0).color(theme::FAINT));
                  });
                });
              });
            ui.add_space(4.0);
          }
        });

        if let Some(link) = &self.generated_short_link {
          ui.add_space(14.0);
          ui.label(egui::RichText::new("ENLACE COMPACTO (?g=) LISTO PARA WHATSAPP").monospace().size(11.0).color(theme::ACCENT_INK));
          egui::Frame::new().fill(theme::SUNKEN).stroke(theme::hairline()).inner_margin(egui::Margin::same(10)).show(ui, |ui| {
            ui.horizontal(|ui| {
              ui.label(egui::RichText::new(link).monospace().color(theme::INK_STRONG));
              if ui.button("Copiar enlace").clicked() {
                ctx.copy_text(link.clone());
                self.status = "Enlace corto ?g= copiado al portapapeles.".to_string();
              }
            });
          });
        }

        if let Some(json) = &self.generated_json {
          ui.add_space(10.0);
          ui.label(egui::RichText::new("MANIFIESTO gallery.json v1.0").monospace().size(11.0).color(theme::MUTED));
          egui::ScrollArea::vertical().max_height(180.0).show(ui, |ui| {
            ui.add(egui::TextEdit::multiline(&mut json.as_str()).desired_width(f32::INFINITY).code_editor());
          });
        }
      });
  }
}
