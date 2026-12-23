//! L1 storage provider URL builders and ID parsers (Google Drive & R2/S3).

#![forbid(unsafe_code)]
#![deny(
  clippy::unwrap_used,
  clippy::expect_used,
  clippy::panic,
  clippy::unimplemented,
  clippy::todo,
  clippy::unreachable
)]

pub mod dropbox;
pub mod gdrive;
pub mod gdrive_api;
pub mod gdrive_client;
pub mod onedrive;
pub mod pcloud;
pub mod r2;
pub mod shortlink;
pub mod webdav;
