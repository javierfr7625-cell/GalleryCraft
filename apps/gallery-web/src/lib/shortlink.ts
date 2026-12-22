/**
 * GalleryCraft Compact Link Codec (`?g=<token>`)
 *
 * Reversible, Zero-DB link compaction & light obfuscation shared byte-for-byte
 * between TypeScript (`apps/gallery-web`) and Rust (`crates/gallery-providers/src/shortlink.rs`).
 *
 * IMPORTANT: This is NOT cryptographic encryption. It removes boilerplate URL
 * segments (e.g. `https://drive.google.com/drive/folders/...`), packs 6-bit
 * Google Drive IDs, masks bytes so raw IDs are not visually exposed in shared
 * links, and appends a 1-byte integrity checksum to catch truncated links.
 *
 * Wire format (before unpadded base64url):
 *   byte[0]        : (VERSION << 4) | KIND   (VERSION = 1)
 *                    KIND = 1 (gdrive_file), 2 (gdrive_folder), 3 (https_url), 4 (http_url)
 *   bytes[1..N-1]  : payload (for kind 1/2: [char_len, ...6-bit packed chars];
 *                             for kind 3/4: UTF-8 bytes without scheme prefix)
 *   byte[N-1]      : checksum byte over bytes[0..N-1]
 *   masking        : bytes[1..N] XOR ((0xA7 + (i - 1) * 37) & 0xFF)
 */

export type ShortLinkKind = 'gdrive_file' | 'gdrive_folder' | 'https_url' | 'http_url';

export interface DecodedShortLink {
  kind: ShortLinkKind;
  value: string;
}

const VERSION = 1;
const MASK_SEED = 0xa7;
const MASK_STEP = 37;
const DRIVE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{16,80}$/;

const KIND_TO_CODE: Record<ShortLinkKind, number> = {
  gdrive_file: 1,
  gdrive_folder: 2,
  https_url: 3,
  http_url: 4,
};

const CODE_TO_KIND: Record<number, ShortLinkKind> = {
  1: 'gdrive_file',
  2: 'gdrive_folder',
  3: 'https_url',
  4: 'http_url',
};

function computeChecksum(bytes: Uint8Array): number {
  let acc = 0x5a;
  for (let i = 0; i < bytes.length; i += 1) {
    acc = (((acc << 3) | (acc >>> 5)) ^ bytes[i]!) & 0xff;
  }
  return acc;
}

function applyMaskInPlace(bytes: Uint8Array): void {
  for (let i = 1; i < bytes.length; i += 1) {
    const mask = (MASK_SEED + (i - 1) * MASK_STEP) & 0xff;
    bytes[i] = (bytes[i]! ^ mask) & 0xff;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}

function fromBase64Url(token: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const padded = token.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (token.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function packDriveId(id: string): Uint8Array {
  const byteLen = Math.ceil((id.length * 6) / 8);
  const out = new Uint8Array(1 + byteLen);
  out[0] = id.length;

  let bitBuf = 0;
  let bits = 0;
  let pos = 1;
  for (let i = 0; i < id.length; i += 1) {
    const idx = DRIVE_ALPHABET.indexOf(id[i]!);
    if (idx < 0) {
      throw new Error(`Invalid character in Google Drive ID: "${id[i]}"`);
    }
    bitBuf = (bitBuf << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[pos] = (bitBuf >>> bits) & 0xff;
      pos += 1;
    }
  }
  if (bits > 0) {
    out[pos] = (bitBuf << (8 - bits)) & 0xff;
  }
  return out;
}

function unpackDriveId(payload: Uint8Array): string | null {
  if (payload.length < 2) return null;
  const charLen = payload[0]!;
  const expectedBytes = Math.ceil((charLen * 6) / 8);
  if (charLen < 1 || charLen > 200 || payload.length !== 1 + expectedBytes) {
    return null;
  }

  let bitBuf = 0;
  let bits = 0;
  let pos = 1;
  let result = '';
  for (let i = 0; i < charLen; i += 1) {
    while (bits < 6) {
      if (pos >= payload.length) return null;
      bitBuf = (bitBuf << 8) | payload[pos]!;
      bits += 8;
      pos += 1;
    }
    bits -= 6;
    const idx = (bitBuf >>> bits) & 0x3f;
    result += DRIVE_ALPHABET[idx]!;
  }
  return result;
}

/**
 * Classifies a pasted Google Drive share URL, raw ID, or HTTPS/HTTP manifest URL
 * and returns a normalized compact target.
 */
export function classifySourceInput(input: string, defaultDriveKind: 'gdrive_file' | 'gdrive_folder' = 'gdrive_file'): DecodedShortLink {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Source input must not be empty.');
  }

  if (DRIVE_ID_RE.test(trimmed)) {
    return { kind: defaultDriveKind, value: trimmed };
  }

  try {
    const url = new URL(trimmed);
    const isDriveHost = url.hostname === 'drive.google.com' || url.hostname === 'docs.google.com';
    if (isDriveHost) {
      const folderMatch = url.pathname.match(/\/folders\/([A-Za-z0-9_-]{16,80})/);
      if (folderMatch?.[1]) {
        return { kind: 'gdrive_folder', value: folderMatch[1] };
      }
      const fileMatch = url.pathname.match(/\/d\/([A-Za-z0-9_-]{16,80})/);
      if (fileMatch?.[1]) {
        return { kind: 'gdrive_file', value: fileMatch[1] };
      }
      const idParam = url.searchParams.get('id');
      if (idParam && DRIVE_ID_RE.test(idParam)) {
        return { kind: defaultDriveKind, value: idParam };
      }
    }
    if (url.protocol === 'https:') {
      return { kind: 'https_url', value: trimmed.slice('https://'.length) };
    }
    if (url.protocol === 'http:') {
      return { kind: 'http_url', value: trimmed.slice('http://'.length) };
    }
  } catch {
    // Not a full URL — treat relative URLs as plain fallback only when explicitly valid
  }

  if (trimmed.startsWith('https://')) {
    return { kind: 'https_url', value: trimmed.slice('https://'.length) };
  }
  if (trimmed.startsWith('http://')) {
    return { kind: 'http_url', value: trimmed.slice('http://'.length) };
  }
  throw new Error('Unrecognized source. Provide a Google Drive link/ID or an http(s):// manifest URL.');
}

/**
 * Encodes a Google Drive file/folder link or manifest URL into a compact `?g=` token.
 */
export function encodeShortLink(input: string, defaultDriveKind: 'gdrive_file' | 'gdrive_folder' = 'gdrive_file'): string {
  const target = classifySourceInput(input, defaultDriveKind);
  const code = KIND_TO_CODE[target.kind];
  const header = (VERSION << 4) | code;

  const payload =
    target.kind === 'gdrive_file' || target.kind === 'gdrive_folder'
      ? packDriveId(target.value)
      : new TextEncoder().encode(target.value);

  const raw = new Uint8Array(1 + payload.length + 1);
  raw[0] = header;
  raw.set(payload, 1);
  raw[raw.length - 1] = computeChecksum(raw.subarray(0, raw.length - 1));
  applyMaskInPlace(raw);
  return toBase64Url(raw);
}

/**
 * Decodes and integrity-checks a `?g=` token back into its Drive ID or full URL.
 */
export function decodeShortLink(token: string): DecodedShortLink | null {
  const bytes = fromBase64Url(token.trim());
  if (!bytes || bytes.length < 3) return null;

  applyMaskInPlace(bytes);

  const expectedChecksum = computeChecksum(bytes.subarray(0, bytes.length - 1));
  if (bytes[bytes.length - 1] !== expectedChecksum) {
    return null;
  }

  const header = bytes[0]!;
  const version = header >>> 4;
  const kindCode = header & 0x0f;
  const kind = CODE_TO_KIND[kindCode];
  if (version !== VERSION || !kind) {
    return null;
  }

  const payload = bytes.subarray(1, bytes.length - 1);
  if (kind === 'gdrive_file' || kind === 'gdrive_folder') {
    const id = unpackDriveId(payload);
    if (!id) return null;
    return { kind, value: id };
  }

  const decoded = new TextDecoder().decode(payload);
  if (!decoded.trim()) return null;
  return {
    kind,
    value: kind === 'https_url' ? `https://${decoded}` : `http://${decoded}`,
  };
}
