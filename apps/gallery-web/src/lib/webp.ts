export interface GeneratedThumbnail {
  dataUrl: string;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
  blobBytes: number;
}

/**
 * Generates an optimized WebP thumbnail in-browser using Canvas.
 * Keeps original aspect ratio and bounds the longest edge to maxEdgePx.
 */
export async function generateWebpThumbnail(
  file: File,
  maxEdgePx = 1280,
  quality = 0.82
): Promise<GeneratedThumbnail> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const width = img.naturalWidth || 1;
    const height = img.naturalHeight || 1;
    const scale = Math.min(1, maxEdgePx / Math.max(width, height));
    const thumbWidth = Math.max(1, Math.round(width * scale));
    const thumbHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = thumbWidth;
    canvas.height = thumbHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context for WebP encoding.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, thumbWidth, thumbHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/webp', quality);
    });

    const dataUrl = canvas.toDataURL('image/webp', quality);
    return {
      dataUrl,
      width,
      height,
      thumbWidth,
      thumbHeight,
      blobBytes: blob ? blob.size : dataUrl.length,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode selected image file.'));
    img.src = src;
  });
}
