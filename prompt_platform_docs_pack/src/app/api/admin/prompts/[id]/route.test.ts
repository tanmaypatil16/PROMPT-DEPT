import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "./route";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/admin/audit", () => ({ logAdminAction: vi.fn() }));
vi.mock("@/lib/storage/r2", () => ({ deleteFromR2: vi.fn() }));

import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteFromR2 } from "@/lib/storage/r2";

describe("full prompt deletion media cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAdmin).mockResolvedValue({ user: { id: "admin" } } as never);
  });

  function dbFor(prompt: Record<string, unknown>) {
    const remove = vi.fn().mockResolvedValue({ data: null, error: null });
    const db = {
      storage: { from: vi.fn().mockReturnValue({ remove }) },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockResolvedValue({ data: prompt, error: null }) }),
        }),
        delete: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
      }),
    };
    vi.mocked(createAdminClient).mockReturnValue(db as never);
    return { db, remove };
  }

  it("deletes explicitly provisioned R2 media", async () => {
    const { remove } = dbFor({ preview_image_provider: "r2", preview_image_storage_path: "prompt-previews/id/image/new.png" });
    vi.mocked(deleteFromR2).mockResolvedValue(undefined);
    const res = await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(res.status).toBe(200);
    expect(deleteFromR2).toHaveBeenCalledWith("prompt-previews/id/image/new.png");
    expect(remove).not.toHaveBeenCalled();
  });

  it("deletes explicitly provisioned Supabase media", async () => {
    const { remove } = dbFor({ preview_image_provider: "supabase", preview_image_storage_path: "prompt-previews/id/image.png" });
    const res = await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(res.status).toBe(200);
    expect(remove).toHaveBeenCalledWith(["prompt-previews/id/image.png"]);
  });

  it("does not delete external media with provider metadata", async () => {
    const { remove } = dbFor({ preview_image_provider: "external", preview_image_storage_path: "untrusted/path.png", preview_image_url: "https://cdn.example/image.png" });
    await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(remove).not.toHaveBeenCalled();
    expect(deleteFromR2).not.toHaveBeenCalled();
  });

  it("does not delete media when provider metadata is missing and URL is external", async () => {
    const { remove } = dbFor({ preview_video_provider: null, preview_video_storage_path: "external-video.mp4", preview_video_url: "https://cdn.example/video.mp4" });
    await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(remove).not.toHaveBeenCalled();
  });

  it("is safe to repeat deletion", async () => {
    dbFor({ preview_image_provider: "r2", preview_image_storage_path: "prompt-previews/id/image/new.png" });
    vi.mocked(deleteFromR2).mockResolvedValue(undefined);
    await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    const res = await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(res.status).toBe(200);
  });

  it("cleans R2 video with an explicit provider and valid path", async () => {
    const { remove } = dbFor({ preview_video_provider: "r2", preview_video_storage_path: "prompt-previews/id/video/preview.mp4" });
    vi.mocked(deleteFromR2).mockResolvedValue(undefined);
    await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(deleteFromR2).toHaveBeenCalledWith("prompt-previews/id/video/preview.mp4");
    expect(remove).not.toHaveBeenCalled();
  });

  it("cleans Supabase video with an explicit provider and valid path", async () => {
    const { remove } = dbFor({ preview_video_provider: "supabase", preview_video_storage_path: "prompt-previews/id/video/preview.mp4" });
    await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(remove).toHaveBeenCalledWith(["prompt-previews/id/video/preview.mp4"]);
    expect(deleteFromR2).not.toHaveBeenCalled();
  });

  it("does not clean video with external provider or missing ownership proof", async () => {
    const { remove } = dbFor({ preview_video_provider: "external", preview_video_storage_path: "video.mp4", preview_video_url: "https://cdn.example/video.mp4" });
    await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(remove).not.toHaveBeenCalled();
    expect(deleteFromR2).not.toHaveBeenCalled();
  });

  it("does not clean video when URL exists without a verified storage path", async () => {
    const { remove } = dbFor({ preview_video_provider: null, preview_video_storage_path: null, preview_video_url: "https://project.supabase.co/storage/v1/object/public/prompt-previews/id/video.mp4" });
    await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(remove).not.toHaveBeenCalled();
    expect(deleteFromR2).not.toHaveBeenCalled();
  });

  it("reports partial storage cleanup failure and retry does not delete unrelated objects", async () => {
    const remove = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "private storage detail" } }).mockResolvedValue({ data: null, error: null });
    let databaseRecordPresent = true;
    const db = {
      storage: { from: vi.fn().mockReturnValue({ remove }) },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockImplementation(async () => ({ data: databaseRecordPresent ? { preview_image_provider: "supabase", preview_image_storage_path: "prompt-previews/id/image.png" } : null, error: null })) }),
        }),
        delete: vi.fn().mockReturnValue({ eq: vi.fn().mockImplementation(async () => {
          databaseRecordPresent = false;
          return { error: null };
        }) }),
      }),
    };
    vi.mocked(createAdminClient).mockReturnValue(db as never);
    const first = await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(first.status).toBe(207);
    expect(await first.json()).not.toHaveProperty("message", expect.stringContaining("private"));
    const second = await DELETE(new Request("http://localhost"), { params: Promise.resolve({ id: "id" }) });
    expect(second.status).toBe(200);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
