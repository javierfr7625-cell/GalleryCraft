//! Reversible, zero-DB compact link codec (`?g=<token>`) matching
//! `apps/gallery-web/src/lib/shortlink.ts` byte-for-byte.
//!
//! NOTE: This provides compaction and light obfuscation (hiding raw Drive URLs
//! and IDs in shared links) with a 1-byte integrity checksum. It is NOT
//! cryptographic encryption.

use thiserror::Error;

use crate::gdrive::extract_drive_id;

const VERSION: u8 = 1;
const MASK_SEED: u8 = 0xa7;
const MASK_STEP: u8 = 37;
const DRIVE_ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ShortLinkKind {
  GdriveFile = 1,
  GdriveFolder = 2,
  HttpsUrl = 3,
  HttpUrl = 4,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DecodedShortLink {
  pub kind: ShortLinkKind,
  pub value: String,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum ShortLinkError {
  #[error("source input must not be empty")]
  EmptyInput,
  #[error("invalid character in Google Drive ID")]
  InvalidDriveChar,
  #[error("unrecognized source URL or Drive ID")]
  UnrecognizedSource,
}

pub fn encode_shortlink(input: &str, default_drive_kind: ShortLinkKind) -> Result<String, ShortLinkError> {
  let trimmed = input.trim();
  if trimmed.is_empty() {
    return Err(ShortLinkError::EmptyInput);
  }

  let (kind, payload) = if trimmed.contains("/folders/") {
    let id = extract_drive_id(trimmed).ok_or(ShortLinkError::UnrecognizedSource)?;
    (ShortLinkKind::GdriveFolder, pack_drive_id(id)?)
  } else if trimmed.starts_with("https://drive.google.com/") || trimmed.starts_with("https://docs.google.com/") {
    let id = extract_drive_id(trimmed).ok_or(ShortLinkError::UnrecognizedSource)?;
    (default_drive_kind, pack_drive_id(id)?)
  } else if let Some(rest) = trimmed.strip_prefix("https://") {
    (ShortLinkKind::HttpsUrl, rest.as_bytes().to_vec())
  } else if let Some(rest) = trimmed.strip_prefix("http://") {
    (ShortLinkKind::HttpUrl, rest.as_bytes().to_vec())
  } else if let Some(id) = extract_drive_id(trimmed) {
    (default_drive_kind, pack_drive_id(id)?)
  } else {
    return Err(ShortLinkError::UnrecognizedSource);
  };

  let mut raw = Vec::with_capacity(1 + payload.len() + 1);
  raw.push((VERSION << 4) | (kind as u8));
  raw.extend_from_slice(&payload);
  let checksum = compute_checksum(&raw);
  raw.push(checksum);
  apply_mask_in_place(&mut raw);
  Ok(encode_base64url(&raw))
}

pub fn decode_shortlink(token: &str) -> Option<DecodedShortLink> {
  let mut bytes = decode_base64url(token.trim())?;
  if bytes.len() < 3 {
    return None;
  }

  apply_mask_in_place(&mut bytes);

  let (body, check_slice) = bytes.split_at(bytes.len() - 1);
  if compute_checksum(body) != *check_slice.first()? {
    return None;
  }

  let header = *body.first()?;
  if (header >> 4) != VERSION {
    return None;
  }

  let kind = match header & 0x0f {
    1 => ShortLinkKind::GdriveFile,
    2 => ShortLinkKind::GdriveFolder,
    3 => ShortLinkKind::HttpsUrl,
    4 => ShortLinkKind::HttpUrl,
    _ => return None,
  };

  let payload = body.get(1..)?;
  match kind {
    ShortLinkKind::GdriveFile | ShortLinkKind::GdriveFolder => {
      let value = unpack_drive_id(payload)?;
      Some(DecodedShortLink { kind, value })
    }
    ShortLinkKind::HttpsUrl => {
      let rest = std::str::from_utf8(payload).ok()?;
      if rest.trim().is_empty() {
        return None;
      }
      Some(DecodedShortLink { kind, value: format!("https://{rest}") })
    }
    ShortLinkKind::HttpUrl => {
      let rest = std::str::from_utf8(payload).ok()?;
      if rest.trim().is_empty() {
        return None;
      }
      Some(DecodedShortLink { kind, value: format!("http://{rest}") })
    }
  }
}

fn compute_checksum(bytes: &[u8]) -> u8 {
  let mut acc: u8 = 0x5a;
  for &byte in bytes {
    acc = acc.rotate_left(3) ^ byte;
  }
  acc
}

fn apply_mask_in_place(bytes: &mut [u8]) {
  for (i, byte) in bytes.iter_mut().enumerate().skip(1) {
    let offset = ((i - 1) as u8).wrapping_mul(MASK_STEP);
    *byte ^= MASK_SEED.wrapping_add(offset);
  }
}

fn pack_drive_id(id: &str) -> Result<Vec<u8>, ShortLinkError> {
  let byte_len = (id.len() * 6).div_ceil(8);
  let mut out = Vec::with_capacity(1 + byte_len);
  out.push(id.len() as u8);

  let mut bit_buf: u32 = 0;
  let mut bits: u32 = 0;
  for &ch in id.as_bytes() {
    let idx = DRIVE_ALPHABET.iter().position(|&c| c == ch).ok_or(ShortLinkError::InvalidDriveChar)? as u32;
    bit_buf = (bit_buf << 6) | idx;
    bits += 6;
    if bits >= 8 {
      bits -= 8;
      out.push(((bit_buf >> bits) & 0xff) as u8);
    }
  }
  if bits > 0 {
    out.push(((bit_buf << (8 - bits)) & 0xff) as u8);
  }
  Ok(out)
}

fn unpack_drive_id(payload: &[u8]) -> Option<String> {
  let char_len = *payload.first()? as usize;
  let expected = (char_len * 6).div_ceil(8);
  if char_len == 0 || char_len > 200 || payload.len() != 1 + expected {
    return None;
  }

  let mut bit_buf: u32 = 0;
  let mut bits: u32 = 0;
  let mut pos: usize = 1;
  let mut out = String::with_capacity(char_len);
  for _ in 0..char_len {
    while bits < 6 {
      let next = *payload.get(pos)?;
      bit_buf = (bit_buf << 8) | u32::from(next);
      bits += 8;
      pos += 1;
    }
    bits -= 6;
    let idx = ((bit_buf >> bits) & 0x3f) as usize;
    out.push(char::from(*DRIVE_ALPHABET.get(idx)?));
  }
  Some(out)
}

fn encode_base64url(bytes: &[u8]) -> String {
  let mut out = String::with_capacity((bytes.len() * 4).div_ceil(3));
  let mut i = 0;
  while i < bytes.len() {
    let b0 = u32::from(bytes[i]);
    let b1 = bytes.get(i + 1).copied().map(u32::from);
    let b2 = bytes.get(i + 2).copied().map(u32::from);
    let triple = (b0 << 16) | (b1.unwrap_or(0) << 8) | b2.unwrap_or(0);
    out.push(char::from(DRIVE_ALPHABET[((triple >> 18) & 0x3f) as usize]));
    out.push(char::from(DRIVE_ALPHABET[((triple >> 12) & 0x3f) as usize]));
    if b1.is_some() {
      out.push(char::from(DRIVE_ALPHABET[((triple >> 6) & 0x3f) as usize]));
    }
    if b2.is_some() {
      out.push(char::from(DRIVE_ALPHABET[(triple & 0x3f) as usize]));
    }
    i += 3;
  }
  out
}

fn decode_base64url(token: &str) -> Option<Vec<u8>> {
  let bytes = token.as_bytes();
  if bytes.is_empty() || bytes.len() % 4 == 1 {
    return None;
  }
  let mut out = Vec::with_capacity((bytes.len() * 3) / 4);
  let mut bit_buf: u32 = 0;
  let mut bits: u32 = 0;
  for &ch in bytes {
    let idx = DRIVE_ALPHABET.iter().position(|&c| c == ch)? as u32;
    bit_buf = (bit_buf << 6) | idx;
    bits += 6;
    if bits >= 8 {
      bits -= 8;
      out.push(((bit_buf >> bits) & 0xff) as u8);
    }
  }
  Some(out)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn roundtrips_drive_folder_and_compacts_url() {
    let id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
    let full_url = format!("https://drive.google.com/drive/folders/{id}?usp=drive_link");
    let token = encode_shortlink(&full_url, ShortLinkKind::GdriveFolder).expect("encode folder");
    assert!(token.len() < full_url.len());
    assert!(!token.contains(id));

    let decoded = decode_shortlink(&token).expect("decode token");
    assert_eq!(decoded.kind, ShortLinkKind::GdriveFolder);
    assert_eq!(decoded.value, id);
  }

  #[test]
  fn rejects_corrupted_token() {
    let id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
    let mut token = encode_shortlink(id, ShortLinkKind::GdriveFile).expect("encode");
    let last = token.pop().expect("non-empty");
    token.push(if last == 'A' { 'B' } else { 'A' });
    assert_eq!(decode_shortlink(&token), None);
  }
}
