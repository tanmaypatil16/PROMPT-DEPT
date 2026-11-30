import { describe, expect, it } from "vitest";
import { detectMedia } from "./media-validator";

describe("detectMedia", () => {
  it("detects JPEG from magic bytes", () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(detectMedia(buf)).toEqual({ mimeType: "image/jpeg", extension: "jpg", type: "image" });
  });

  it("detects PNG from magic bytes", () => {
    const buf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(detectMedia(buf)).toEqual({ mimeType: "image/png", extension: "png", type: "image" });
  });

  it("detects WebP from RIFF header", () => {
    const buf = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
    expect(detectMedia(buf)).toEqual({ mimeType: "image/webp", extension: "webp", type: "image" });
  });

  it("detects WebM from EBML header", () => {
    const buf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    expect(detectMedia(buf)).toEqual({ mimeType: "video/webm", extension: "webm", type: "video" });
  });

  it("detects MP4 from ftyp box", () => {
    const buf = Buffer.from([
      0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02, 0x00,
    ]);
    expect(detectMedia(buf)).toEqual({ mimeType: "video/mp4", extension: "mp4", type: "video" });
  });

  it("rejects unknown or invalid buffers", () => {
    expect(detectMedia(Buffer.from("not a media file"))).toBeNull();
    expect(detectMedia(Buffer.from([0x00, 0x01]))).toBeNull();
  });
});
