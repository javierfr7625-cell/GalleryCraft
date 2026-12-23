//! GalleryCraft Desktop — Native Rust WebView2 shell (`tao` + `wry`)
//! rendering the exact CSS & React `/studio` experience from `apps/gallery-web/dist`.

#![windows_subsystem = "windows"]
#![forbid(unsafe_code)]
#![deny(
  clippy::unwrap_used,
  clippy::expect_used,
  clippy::panic,
  clippy::unimplemented,
  clippy::todo,
  clippy::unreachable
)]

mod server;
mod vault;

use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoop};
use tao::window::{Icon, WindowBuilder};
use wry::{NewWindowResponse, WebViewBuilder};

const LOGO_PNG: &[u8] = include_bytes!("../../../apps/gallery-web/public/gallerycraft-logo-120.png");

fn load_window_icon() -> Option<Icon> {
  let mut decoder = png::Decoder::new(LOGO_PNG);
  decoder.set_transformations(png::Transformations::EXPAND | png::Transformations::ALPHA);
  let mut reader = decoder.read_info().ok()?;
  let mut buf = vec![0u8; reader.output_buffer_size()];
  let info = reader.next_frame(&mut buf).ok()?;
  let rgba = buf[..info.buffer_size()].to_vec();
  Icon::from_rgba(rgba, info.width, info.height).ok()
}

fn main() {
  let port = match server::start_embedded_server() {
    Ok(p) => p,
    Err(err) => {
      log::error!("{err}");
      return;
    }
  };

  let studio_url = format!("http://127.0.0.1:{port}/studio/?desktop=1");
  let event_loop = EventLoop::new();

  let Ok(window) = WindowBuilder::new()
    .with_title("GalleryCraft Studio")
    .with_window_icon(load_window_icon())
    .with_inner_size(LogicalSize::new(1280.0, 820.0))
    .with_min_inner_size(LogicalSize::new(900.0, 600.0))
    .build(&event_loop)
  else {
    log::error!("failed to create desktop window");
    return;
  };

  let Ok(_webview) = WebViewBuilder::new()
    .with_url(&studio_url)
    .with_background_color((18, 19, 22, 255))
    .with_new_window_req_handler(|url, _features| {
      if url.starts_with("https://") || url.starts_with("http://") {
        server::open_in_system_browser(&url);
      }
      NewWindowResponse::Deny
    })
    .build(&window)
  else {
    log::error!("failed to initialize WebView2");
    return;
  };

  event_loop.run(move |event, _, control_flow| {
    *control_flow = ControlFlow::Wait;
    if let Event::WindowEvent {
      event: WindowEvent::CloseRequested,
      ..
    } = event
    {
      *control_flow = ControlFlow::Exit;
    }
  });
}
