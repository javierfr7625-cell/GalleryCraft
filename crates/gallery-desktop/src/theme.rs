//! ArtCraft brutalist visual tokens mirrored from
//! `storytold/artcraft/artcraft-native/src/theme.rs`.

use egui::{Color32, CornerRadius, Stroke, Visuals};

const fn hex(rgb: u32) -> Color32 {
  let [_, r, g, b] = rgb.to_be_bytes();
  Color32::from_rgb(r, g, b)
}

const fn alpha(rgb: u32, a: u8) -> Color32 {
  let [_, r, g, b] = rgb.to_be_bytes();
  let pr = ((r as u16 * a as u16) / 255) as u8;
  let pg = ((g as u16 * a as u16) / 255) as u8;
  let pb = ((b as u16 * a as u16) / 255) as u8;
  Color32::from_rgba_premultiplied(pr, pg, pb, a)
}

pub const BG: Color32 = hex(0x121316);
pub const PANEL: Color32 = hex(0x101014);
pub const CONTROLS: Color32 = hex(0x1e1f22);
pub const SUNKEN: Color32 = hex(0x060607);

pub const INK: Color32 = hex(0xf2f1ee);
pub const INK_STRONG: Color32 = Color32::WHITE;
pub const MUTED: Color32 = alpha(0xf2f1ee, 153);
pub const FAINT: Color32 = alpha(0xf2f1ee, 102);

pub const LINE: Color32 = alpha(0xffffff, 38);
pub const LINE_STRONG: Color32 = alpha(0xf2f1ee, 102);
pub const WASH_SELECTED: Color32 = alpha(0xffffff, 20);
pub const WASH_HOVER: Color32 = alpha(0xffffff, 26);

pub const ACCENT: Color32 = hex(0x2d81ff);
pub const ACCENT_INK: Color32 = hex(0x74aaff);
pub const INVERT_BG: Color32 = Color32::WHITE;
pub const INVERT_FG: Color32 = hex(0x0b0b0c);

pub const RADIUS_CONTROL: CornerRadius = CornerRadius::same(3);

pub fn hairline() -> Stroke {
  Stroke::new(1.0_f32, LINE)
}

pub fn apply(ctx: &egui::Context) {
  let mut v = Visuals::dark();
  v.panel_fill = BG;
  v.window_fill = PANEL;
  v.extreme_bg_color = SUNKEN;
  v.faint_bg_color = CONTROLS;
  v.code_bg_color = SUNKEN;
  v.window_stroke = hairline();
  v.window_corner_radius = RADIUS_CONTROL;
  v.override_text_color = Some(INK);
  v.hyperlink_color = ACCENT_INK;
  v.selection.bg_fill = ACCENT;
  v.selection.stroke = Stroke::new(1.0_f32, INK_STRONG);
  for (w, fill, stroke, fg) in [
    (&mut v.widgets.noninteractive, CONTROLS, LINE, MUTED),
    (&mut v.widgets.inactive, CONTROLS, LINE, INK),
    (&mut v.widgets.hovered, WASH_HOVER, LINE_STRONG, INK_STRONG),
    (&mut v.widgets.active, WASH_HOVER, LINE_STRONG, INK_STRONG),
  ] {
    w.bg_fill = fill;
    w.weak_bg_fill = fill;
    w.bg_stroke = Stroke::new(1.0_f32, stroke);
    w.corner_radius = RADIUS_CONTROL;
    w.fg_stroke = Stroke::new(1.0_f32, fg);
    w.expansion = 0.0;
  }
  ctx.set_visuals_of(egui::Theme::Dark, v);
  ctx.set_theme(egui::ThemePreference::Dark);
  ctx.all_styles_mut(|style| {
    style.spacing.item_spacing = egui::vec2(8.0, 6.0);
    style.spacing.button_padding = egui::vec2(12.0, 6.0);
    style.spacing.interact_size.y = 32.0;
  });
}
