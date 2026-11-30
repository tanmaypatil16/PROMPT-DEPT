import { describe, expect, it } from "vitest";
import { resolvePreviewPoster } from "./media-fallback";

describe("preview poster fallback", () => {
  it("renders successfully when poster metadata is missing", () => {
    expect(resolvePreviewPoster(null, "/figma-assets/gallery-study.svg")).toBe("/figma-assets/gallery-study.svg");
    expect(resolvePreviewPoster(undefined, "/media/image.webp")).toBe("/media/image.webp");
  });
});
