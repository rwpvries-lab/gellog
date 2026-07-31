"use client";

import { LOG_PHOTO_ASPECT } from "@/src/lib/imageUtils";
import Image from "next/image";
import { useState } from "react";

/**
 * Bounds on how tall or wide a log photo may render in the feed. Photos framed
 * in the cropper are always {@link LOG_PHOTO_ASPECT} and sit comfortably inside
 * these; the clamp exists for older logs uploaded before the cropper, which
 * kept whatever aspect the camera produced.
 */
const TALLEST_ASPECT = 3 / 4;
const WIDEST_ASPECT = 16 / 9;

type LogPhotoProps = {
  src: string;
  alt: string;
  sizes: string;
  onError: () => void;
  className?: string;
  priority?: boolean;
};

/**
 * Renders a log photo at its own aspect ratio instead of forcing every image
 * into one frame.
 *
 * Photos uploaded before the cropper existed are stored uncropped, so a fixed
 * frame plus `object-cover` silently cut the top and bottom off portrait shots
 * — the "zoomed in" look. Measuring the image and sizing the container to match
 * shows the whole thing. Cropper output already matches the target ratio, so
 * those render exactly as they were framed.
 */
export function LogPhoto({
  src,
  alt,
  sizes,
  onError,
  className = "",
  priority,
}: LogPhotoProps) {
  const [aspect, setAspect] = useState<number>(LOG_PHOTO_ASPECT);

  return (
    <div
      className={`relative w-full overflow-hidden bg-[color:var(--background-tertiary)] ${className}`}
      style={{ aspectRatio: String(aspect) }}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover"
        onLoad={(e) => {
          const { naturalWidth, naturalHeight } = e.currentTarget;
          if (!naturalWidth || !naturalHeight) return;
          const natural = naturalWidth / naturalHeight;
          setAspect(
            Math.min(WIDEST_ASPECT, Math.max(TALLEST_ASPECT, natural)),
          );
        }}
        onError={onError}
      />
    </div>
  );
}
