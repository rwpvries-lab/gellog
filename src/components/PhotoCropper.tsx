"use client";

import {
  LOG_PHOTO_ASPECT,
  clampCropOffset,
  coverScale,
  cropImageToBlob,
} from "@/src/lib/imageUtils";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type PhotoCropperProps = {
  file: File;
  onCancel: () => void;
  onConfirm: (cropped: File) => void;
};

const MAX_ZOOM_FACTOR = 4;

/**
 * Pan/zoom crop sheet shown after picking a log photo. The frame matches the
 * aspect the feed and log detail render at, so the framing the user sees here
 * is the framing that ships.
 */
export function PhotoCropper({ file, onCancel, onConfirm }: PhotoCropperProps) {
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState<{ w: number; h: number } | null>(null);
  // null until the user zooms; the rendered scale then falls back to "cover",
  // which is the framing object-cover would have picked anyway.
  const [scaleOverride, setScaleOverride] = useState<number | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());

  const objectUrl = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(objectUrl), [objectUrl]);

  // Measure the frame so crop maths runs in the same pixel space the user sees.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setFrame({ w: rect.width, h: rect.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [objectUrl]);

  const minScale =
    natural && frame ? coverScale(natural.w, natural.h, frame.w, frame.h) : 1;
  const maxScale = minScale * MAX_ZOOM_FACTOR;
  const scale = scaleOverride ?? minScale;

  const applyOffset = useCallback(
    (x: number, y: number, atScale: number) => {
      if (!natural || !frame) return;
      const clamped = clampCropOffset(
        x,
        y,
        natural.w,
        natural.h,
        atScale,
        frame.w,
        frame.h,
      );
      setOffset({ x: clamped.offsetX, y: clamped.offsetY });
    },
    [natural, frame],
  );

  function handlePointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = {
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        scale,
      };
      dragRef.current = null;
    }
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pinchRef.current && pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchRef.current.distance > 0) {
        const next = Math.min(
          maxScale,
          Math.max(
            minScale,
            (pinchRef.current.scale * distance) / pinchRef.current.distance,
          ),
        );
        setScaleOverride(next);
        applyOffset(offset.x, offset.y, next);
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    applyOffset(offset.x + dx, offset.y + dy, scale);
  }

  function handlePointerUp(e: React.PointerEvent) {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (dragRef.current?.id === e.pointerId) dragRef.current = null;
    if (pointersRef.current.size === 1) {
      const [only] = [...pointersRef.current.entries()];
      dragRef.current = { id: only[0], x: only[1].x, y: only[1].y };
    }
  }

  function handleZoomSlider(value: number) {
    setScaleOverride(value);
    applyOffset(offset.x, offset.y, value);
  }

  async function handleConfirm() {
    if (!natural || !frame) return;
    setSaving(true);
    setError(null);
    try {
      const blob = await cropImageToBlob(file, {
        scale,
        offsetX: offset.x,
        offsetY: offset.y,
        frameWidth: frame.w,
        frameHeight: frame.h,
      });
      const name = file.name.replace(/\.[^.]+$/, "") || "photo";
      onConfirm(
        new File([blob], `${name}.webp`, {
          type: blob.type || "image/webp",
        }),
      );
    } catch {
      setError("We couldn't process that photo. Try another one.");
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95"
      role="dialog"
      aria-modal="true"
      aria-label="Crop photo"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="pressable rounded-xl px-3 py-2 font-sans text-sm font-medium text-white/90 disabled:opacity-50"
        >
          Cancel
        </button>
        <p className="font-sans text-sm font-semibold text-white">Position photo</p>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={saving || !natural || !frame}
          className="pressable rounded-xl bg-[color:var(--brand-primary)] px-3 py-2 font-sans text-sm font-semibold text-[color:var(--text-inverse)] disabled:opacity-50"
        >
          {saving ? "Saving…" : "Use photo"}
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center px-4">
        <div
          ref={frameRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ aspectRatio: String(LOG_PHOTO_ASPECT), touchAction: "none" }}
          className="relative w-full max-w-md overflow-hidden rounded-2xl bg-black"
        >
          {objectUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={objectUrl}
              alt=""
              draggable={false}
              onLoad={(e) =>
                setNatural({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight,
                })
              }
              style={
                natural
                  ? {
                      position: "absolute",
                      left: "50%",
                      top: "50%",
                      width: natural.w * scale,
                      height: natural.h * scale,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                      maxWidth: "none",
                    }
                  : { opacity: 0 }
              }
            />
          ) : null}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/25"
          />
        </div>
      </div>

      <div className="px-6 pb-8 pt-4">
        {error ? (
          <p className="mb-3 text-center font-sans text-sm text-white">{error}</p>
        ) : (
          <p className="mb-3 text-center font-sans text-xs text-white/70">
            Drag to reposition, pinch or use the slider to zoom.
          </p>
        )}
        <input
          type="range"
          min={minScale}
          max={maxScale}
          step={(maxScale - minScale) / 100 || 0.01}
          value={scale}
          onChange={(e) => handleZoomSlider(Number(e.target.value))}
          disabled={!natural}
          aria-label="Zoom"
          className="w-full accent-[color:var(--brand-primary)]"
        />
      </div>
    </div>
  );
}
