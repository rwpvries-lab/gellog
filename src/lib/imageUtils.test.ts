import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clampCropOffset,
  coverScale,
  cropImageToBlob,
  resizeImageBeforeUpload,
} from "./imageUtils";

describe("coverScale", () => {
  it("scales a portrait photo up until it covers a landscape frame", () => {
    // 1000x2000 into a 400x300 frame: width is the binding side.
    expect(coverScale(1000, 2000, 400, 300)).toBeCloseTo(0.4);
  });

  it("scales a landscape photo by its height", () => {
    expect(coverScale(2000, 1000, 400, 300)).toBeCloseTo(0.3);
  });

  it("falls back to 1 for a zero-sized image", () => {
    expect(coverScale(0, 0, 400, 300)).toBe(1);
  });
});

describe("clampCropOffset", () => {
  // 1000x2000 at 0.4 renders 400x800 inside a 400x300 frame: no horizontal
  // slack, 250px of vertical slack each way.
  it("pins an axis with no slack to zero", () => {
    expect(clampCropOffset(120, 0, 1000, 2000, 0.4, 400, 300).offsetX).toBe(0);
  });

  it("allows panning within the overflow and clamps beyond it", () => {
    expect(clampCropOffset(0, 100, 1000, 2000, 0.4, 400, 300).offsetY).toBe(100);
    expect(clampCropOffset(0, 900, 1000, 2000, 0.4, 400, 300).offsetY).toBe(250);
    expect(clampCropOffset(0, -900, 1000, 2000, 0.4, 400, 300).offsetY).toBe(-250);
  });
});

describe("cropImageToBlob", () => {
  let drawImage: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 2000, height: 1000, close: vi.fn() })),
    );
    drawImage = vi.fn();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage })) as never;
    HTMLCanvasElement.prototype.toBlob = vi.fn(function (
      this: HTMLCanvasElement,
      callback: BlobCallback,
    ) {
      callback(new Blob(["webp"], { type: "image/webp" }));
    }) as never;
  });

  it("maps the on-screen framing onto the output canvas", async () => {
    const file = new File(["x"], "photo.jpg", { type: "image/jpeg" });
    await cropImageToBlob(
      file,
      { scale: 0.5, offsetX: 0, offsetY: 0, frameWidth: 400, frameHeight: 300 },
      1200,
    );

    // Output is 1200x900 (4:3), so frame pixels scale up by k=3.
    // The image renders 3000x1500 and is centred: x = 600-1500, y = 450-750.
    expect(drawImage).toHaveBeenCalledWith(
      expect.anything(),
      -900,
      -300,
      3000,
      1500,
    );
  });

  it("shifts the drawn image by the user's pan, scaled to the output", () => {
    // offsetY of +50 frame px must become +150 output px at k=3.
    const file = new File(["x"], "photo.jpg", { type: "image/jpeg" });
    return cropImageToBlob(
      file,
      { scale: 0.5, offsetX: 0, offsetY: 50, frameWidth: 400, frameHeight: 300 },
      1200,
    ).then(() => {
      expect(drawImage).toHaveBeenCalledWith(
        expect.anything(),
        -900,
        -150,
        3000,
        1500,
      );
    });
  });
});

describe("resizeImageBeforeUpload", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({
        width: 2400,
        height: 1200,
        close: vi.fn(),
      })),
    );

    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      drawImage: vi.fn(),
    })) as never;

    HTMLCanvasElement.prototype.toBlob = vi.fn(function (
      this: HTMLCanvasElement,
      callback: BlobCallback,
    ) {
      callback(new Blob(["webp"], { type: "image/webp" }));
    }) as never;
  });

  it("returns a WebP blob and scales down large images", async () => {
    const file = new File(["image"], "photo.jpg", { type: "image/jpeg" });
    const blob = await resizeImageBeforeUpload(file, 1200, 0.85);

    expect(blob.type).toBe("image/webp");
    expect(createImageBitmap).toHaveBeenCalledWith(file);
  });
});
