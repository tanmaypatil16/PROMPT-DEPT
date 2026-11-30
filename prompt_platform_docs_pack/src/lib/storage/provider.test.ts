import { describe, expect, it } from "vitest";
import { inferLegacyMediaProvider, isSupabaseStorageUrl, shouldDeleteOwnedStorageObject } from "./provider";

describe("media storage provider detection", () => {
  it("recognizes configured Supabase custom-domain storage URLs", () => {
    const url = "https://media.example.com/storage/v1/object/public/prompt-previews/test/image.png";
    expect(isSupabaseStorageUrl(url, "https://media.example.com")).toBe(true);
    expect(inferLegacyMediaProvider(url, "prompt-previews/test/image.png", "https://media.example.com")).toBe("supabase");
  });

  it("recognizes standard Supabase storage URLs", () => {
    expect(isSupabaseStorageUrl(
      "https://project.supabase.co/storage/v1/object/public/prompt-previews/test/image.png",
    )).toBe(true);
  });

  it("does not classify an arbitrary external URL as Supabase", () => {
    expect(inferLegacyMediaProvider("https://cdn.example.com/image.png", "prompt-previews/test/image.png", "https://media.example.com")).toBe("external");
  });

  it("does not delete media with no confident provider", () => {
    expect(inferLegacyMediaProvider("https://cdn.example.com/image.png", null, undefined)).toBe("external");
  });

  it("requires a path before storage deletion", () => {
    expect(shouldDeleteOwnedStorageObject("supabase", null, "supabase", "supabase")).toBe(false);
  });

  it("allows deletion only for confirmed R2 ownership", () => {
    expect(shouldDeleteOwnedStorageObject("r2", "prompt-previews/id/video/test.mp4", null, "r2")).toBe(true);
    expect(shouldDeleteOwnedStorageObject("external", "prompt-previews/id/video/test.mp4", null, "external")).toBe(false);
    expect(shouldDeleteOwnedStorageObject(null, "prompt-previews/id/video/test.mp4", null, null)).toBe(false);
  });
});
