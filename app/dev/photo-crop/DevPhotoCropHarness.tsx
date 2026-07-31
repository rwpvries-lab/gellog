"use client";

import { PhotoCropper } from "@/src/components/PhotoCropper";
import { LogPhoto } from "@/src/components/LogPhoto";
import { LOG_PHOTO_ASPECT } from "@/src/lib/imageUtils";
import Image from "next/image";
import { useState } from "react";

/** Stand-ins for pre-cropper logs, which kept whatever aspect the camera gave. */
const LEGACY_PHOTOS = [
  { src: "/screenshot-feed.png", label: "1169×1680 portrait" },
  { src: "/icon-1024.png", label: "1024×1024 square" },
] as const;

/**
 * Builds a tall portrait test image with labelled bands, so the crop result
 * shows which region survived — the exact failure mode object-cover had.
 */
function makePortraitTestFile(): Promise<File> {
  const w = 800;
  const h = 1600;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const bands = [
    ["#A85530", "TOP"],
    ["#1B5E52", "UPPER"],
    ["#FBF5E8", "MIDDLE"],
    ["#D97706", "LOWER"],
    ["#333333", "BOTTOM"],
  ] as const;

  bands.forEach(([colour, label], i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, (h / bands.length) * i, w, h / bands.length);
    ctx.fillStyle = colour === "#FBF5E8" ? "#333333" : "#FFFFFF";
    ctx.font = "bold 64px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, w / 2, (h / bands.length) * i + h / bands.length / 2);
  });

  return new Promise((resolve) => {
    canvas.toBlob((b) => {
      resolve(new File([b!], "portrait-test.png", { type: "image/png" }));
    }, "image/png");
  });
}

export function DevPhotoCropHarness() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<{
    url: string;
    width: number;
    height: number;
    bytes: number;
    type: string;
  } | null>(null);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h1 className="font-serif text-xl font-semibold">PhotoCropper harness</h1>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => void makePortraitTestFile().then(setFile)}
          className="rounded-xl bg-[color:var(--brand-primary)] px-4 py-2 font-medium text-white"
          data-testid="open-portrait"
        >
          Crop a 800×1600 portrait
        </button>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>

      {result ? (
        <div className="flex flex-col gap-2">
          <p data-testid="result-meta" className="font-mono text-xs">
            {result.width}×{result.height} · {result.type} ·{" "}
            {(result.bytes / 1024).toFixed(1)}kB · ratio{" "}
            {(result.width / result.height).toFixed(4)} (target{" "}
            {LOG_PHOTO_ASPECT.toFixed(4)})
          </p>
          <div
            style={{ aspectRatio: String(LOG_PHOTO_ASPECT) }}
            className="w-full overflow-hidden rounded-2xl bg-zinc-200"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={result.url}
              alt="crop result"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      ) : null}

      <section className="mt-6 flex flex-col gap-4 border-t pt-6">
        <h2 className="font-serif text-lg font-semibold">
          Legacy log photos — old frame vs LogPhoto
        </h2>
        {LEGACY_PHOTOS.map((p) => (
          <div key={p.src} className="flex flex-col gap-2">
            <p className="font-mono text-xs">{p.label}</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="mb-1 text-xs">before (fixed 4:3)</p>
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl">
                  <Image src={p.src} alt="" fill sizes="200px" className="object-cover" />
                </div>
              </div>
              <div>
                <p className="mb-1 text-xs">after</p>
                <LogPhoto src={p.src} alt="" sizes="200px" onError={() => {}} className="rounded-xl" />
              </div>
            </div>
          </div>
        ))}
      </section>

      {file ? (
        <PhotoCropper
          file={file}
          onCancel={() => setFile(null)}
          onConfirm={(cropped) => {
            const url = URL.createObjectURL(cropped);
            // Not `new Image()` — the next/image import shadows the global.
            const probe = document.createElement("img");
            probe.onload = () =>
              setResult({
                url,
                width: probe.naturalWidth,
                height: probe.naturalHeight,
                bytes: cropped.size,
                type: cropped.type,
              });
            probe.src = url;
            setFile(null);
          }}
        />
      ) : null}
    </main>
  );
}
