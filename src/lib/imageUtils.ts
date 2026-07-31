/** Aspect ratio every log photo is stored and displayed at. */
export const LOG_PHOTO_ASPECT = 4 / 3;

/**
 * How the user positioned the image inside the cropper frame.
 *
 * `offsetX/offsetY` are the image centre's displacement from the frame centre,
 * measured in the same on-screen pixels as `frameWidth/frameHeight`, so the
 * export can scale the whole arrangement up to the output resolution.
 */
export type CropTransform = {
  scale: number;
  offsetX: number;
  offsetY: number;
  frameWidth: number;
  frameHeight: number;
};

/** Smallest scale that still covers the frame — the cropper's zoom floor. */
export function coverScale(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
): number {
  if (!naturalWidth || !naturalHeight) return 1;
  return Math.max(frameWidth / naturalWidth, frameHeight / naturalHeight);
}

/**
 * Clamp the pan so the image can never be dragged away from the frame edges,
 * which would otherwise leave blank bars in the exported crop.
 */
export function clampCropOffset(
  offsetX: number,
  offsetY: number,
  naturalWidth: number,
  naturalHeight: number,
  scale: number,
  frameWidth: number,
  frameHeight: number,
): { offsetX: number; offsetY: number } {
  const maxX = Math.max(0, (naturalWidth * scale - frameWidth) / 2);
  const maxY = Math.max(0, (naturalHeight * scale - frameHeight) / 2);
  return {
    offsetX: Math.min(maxX, Math.max(-maxX, offsetX)),
    offsetY: Math.min(maxY, Math.max(-maxY, offsetY)),
  };
}

/**
 * Render the user's chosen crop to a WebP blob at a fixed aspect ratio, so what
 * they framed is exactly what the feed and log detail render — no `object-cover`
 * guessing at which part of a portrait photo mattered.
 */
export async function cropImageToBlob(
  file: File,
  transform: CropTransform,
  maxWidth: number = 1200,
  quality: number = 0.85,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { frameWidth, frameHeight, scale, offsetX, offsetY } = transform;
    const outW = Math.max(1, Math.round(Math.min(maxWidth, frameWidth * 4)));
    const outH = Math.max(1, Math.round((outW * frameHeight) / frameWidth));
    // Frame pixels -> output pixels.
    const k = outW / frameWidth;

    const drawW = bitmap.width * scale * k;
    const drawH = bitmap.height * scale * k;
    const drawX = outW / 2 - drawW / 2 + offsetX * k;
    const drawY = outH / 2 - drawH / 2 + offsetY * k;

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D not available");
    ctx.drawImage(bitmap, drawX, drawY, drawW, drawH);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error("Could not encode image as WebP"));
        },
        "image/webp",
        quality,
      );
    });
  } finally {
    bitmap.close();
  }
}

/**
 * Resize an image in the browser before upload (WebP for smaller payloads).
 */
export async function resizeImageBeforeUpload(
  file: File,
  maxDimension: number,
  quality: number = 0.85,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    const maxSide = Math.max(width, height);
    const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D not available");
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error("Could not encode image as WebP"));
        },
        "image/webp",
        quality,
      );
    });
    return blob;
  } finally {
    bitmap.close();
  }
}
