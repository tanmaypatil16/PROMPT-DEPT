import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST, DELETE } from "./route";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  requireAdmin: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/admin/audit", () => ({
  logAdminAction: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/storage/r2", () => ({
  deleteFromR2: vi.fn(),
  getR2Config: vi.fn(),
  getR2Usage: vi.fn(),
  uploadToR2: vi.fn(),
  verifyR2Object: vi.fn(),
  R2_LIMIT_BYTES: 10_000_000_000,
}));

import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteFromR2, getR2Config, getR2Usage, uploadToR2, verifyR2Object } from "@/lib/storage/r2";

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

function imageRequest() {
  const formData = new FormData();
  formData.append("file", new Blob([png], { type: "image/png" }));
  formData.append("assetType", "image");
  return new NextRequest("http://localhost/api/admin/prompts/test-id/upload", { method: "POST", body: formData });
}

describe("Admin Prompt Media Upload Route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAdmin).mockResolvedValue({ user: { id: "admin-1", email: "admin@example.com" } } as unknown as Awaited<ReturnType<typeof requireAdmin>>);
    vi.mocked(getR2Usage).mockResolvedValue(null);
  });

  function r2Db(updateError: { code?: string; message: string } | null = null, oldProvider = "r2") {
    const update = {
      eq: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: updateError ? null : { id: "test-id" },
            error: updateError,
          }),
        }),
      }),
    };
    return {
      storage: { from: vi.fn() },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: "test-id", preview_image_url: "https://old.example/image.png", preview_image_storage_path: "prompt-previews/test-id/image/old.png", preview_image_provider: oldProvider, preview_type: null },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue(update),
      }),
    };
  }

  it("returns a sanitized failure when R2 upload fails and preserves old media", async () => {
    vi.mocked(getR2Config).mockReturnValue({} as never);
    vi.mocked(uploadToR2).mockRejectedValue(new Error("akid=SECRET metadata"));
    vi.mocked(createAdminClient).mockReturnValue(r2Db() as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Media upload failed. Please try again." });
    expect(vi.mocked(deleteFromR2)).not.toHaveBeenCalled();
  });

  it("prevents database updates when R2 HeadObject verification fails", async () => {
    vi.mocked(getR2Config).mockReturnValue({} as never);
    vi.mocked(uploadToR2).mockResolvedValue({ url: "https://media.example/new.png", storagePath: "", usage: null });
    vi.mocked(verifyR2Object).mockResolvedValue(false);
    vi.mocked(deleteFromR2).mockResolvedValue(undefined);
    const db = r2Db();
    vi.mocked(createAdminClient).mockReturnValue(db as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(502);
    expect(db.from().update).not.toHaveBeenCalled();
    expect(deleteFromR2).toHaveBeenCalledOnce();
  });

  it("preserves the old object and cleans the new object when database update fails", async () => {
    vi.mocked(getR2Config).mockReturnValue({} as never);
    vi.mocked(uploadToR2).mockResolvedValue({ url: "https://media.example/new.png", storagePath: "", usage: null });
    vi.mocked(verifyR2Object).mockResolvedValue(true);
    vi.mocked(deleteFromR2).mockResolvedValue(undefined);
    vi.mocked(createAdminClient).mockReturnValue(r2Db({ code: "23505", message: "database secret" }) as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(500);
    expect(deleteFromR2).toHaveBeenCalledOnce();
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });

  it("does not mask database failure when new-object cleanup fails", async () => {
    vi.mocked(getR2Config).mockReturnValue({} as never);
    vi.mocked(uploadToR2).mockResolvedValue({ url: "https://media.example/new.png", storagePath: "", usage: null });
    vi.mocked(verifyR2Object).mockResolvedValue(true);
    vi.mocked(deleteFromR2).mockRejectedValue(new Error("request metadata"));
    vi.mocked(createAdminClient).mockReturnValue(r2Db({ code: "23505", message: "database secret" }) as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Media was uploaded, but the prompt could not be updated.");
  });

  it("updates the database before cleaning the old object on successful replacement", async () => {
    vi.mocked(getR2Config).mockReturnValue({} as never);
    vi.mocked(uploadToR2).mockResolvedValue({ url: "https://media.example/new.png", storagePath: "", usage: null });
    vi.mocked(verifyR2Object).mockResolvedValue(true);
    vi.mocked(deleteFromR2).mockResolvedValue(undefined);
    vi.mocked(createAdminClient).mockReturnValue(r2Db() as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(200);
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(deleteFromR2).toHaveBeenCalledWith("prompt-previews/test-id/image/old.png");
  });

  it("returns a sanitized failure for Supabase upload errors without overwriting old media", async () => {
    vi.mocked(getR2Config).mockReturnValue(null);
    const upload = vi.fn().mockResolvedValue({ data: null, error: { message: "secret bucket detail" } });
    const db = r2Db();
    db.storage.from = vi.fn().mockReturnValue({ upload });
    vi.mocked(createAdminClient).mockReturnValue(db as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(500);
    expect(upload.mock.calls[0][2]).toMatchObject({ upsert: false });
    expect(JSON.stringify(await res.json())).not.toContain("secret bucket detail");
  });

  it("does not update the database when Supabase replacement verification fails and preserves old media", async () => {
    vi.mocked(getR2Config).mockReturnValue(null);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const upload = vi.fn().mockResolvedValue({ data: { path: "new" }, error: null });
    const list = vi.fn().mockResolvedValue({ data: [], error: null });
    const remove = vi.fn().mockResolvedValue({ data: null, error: null });
    const db = r2Db();
    db.storage.from = vi.fn().mockReturnValue({ upload, list, remove });
    vi.mocked(createAdminClient).mockReturnValue(db as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    const update = db.from.mock.results[0].value.update;
    expect(res.status).toBe(502);
    expect(update).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledOnce();
    expect(JSON.stringify(await res.json())).not.toContain("SECRET");
  });

  it("does not rollback the database when old-object cleanup fails", async () => {
    vi.mocked(getR2Config).mockReturnValue({} as never);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(uploadToR2).mockResolvedValue({ url: "https://media.example/new.png", storagePath: "", usage: null });
    vi.mocked(verifyR2Object).mockResolvedValue(true);
    vi.mocked(deleteFromR2)
      .mockRejectedValueOnce(new Error("old object storage credentials"))
      .mockResolvedValue(undefined);
    vi.mocked(createAdminClient).mockReturnValue(r2Db() as never);
    const res = await POST(imageRequest(), { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(200);
    expect(revalidatePath).toHaveBeenCalledWith("/");
    const calls = vi.mocked(deleteFromR2).mock.calls;
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe("prompt-previews/test-id/image/old.png");
  });

  it("rejects unauthorized requests with 403", async () => {
    vi.mocked(requireAdmin).mockResolvedValue(null);

    const req = new NextRequest("http://localhost:3000/api/admin/prompts/test-id/upload", {
      method: "POST",
    });

    const res = await POST(req, { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toBe("Forbidden");
  });

  it("rejects invalid file content that does not match media format", async () => {
    vi.mocked(requireAdmin).mockResolvedValue({
      user: { id: "admin-1", email: "admin@example.com" },
    } as unknown as Awaited<ReturnType<typeof requireAdmin>>);

    const mockDb = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: "test-id", preview_image_url: null, preview_type: null },
              error: null,
            }),
          }),
        }),
      }),
    };
    vi.mocked(createAdminClient).mockReturnValue(mockDb as unknown as ReturnType<typeof createAdminClient>);

    const formData = new FormData();
    formData.append("file", new Blob(["not a real image"], { type: "image/jpeg" }));
    formData.append("assetType", "image");

    const req = new NextRequest("http://localhost:3000/api/admin/prompts/test-id/upload", {
      method: "POST",
      body: formData,
    });

    const res = await POST(req, { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("Unsupported or corrupted file format");
  });

  it("rejects mismatched media types (e.g. PNG uploaded as video)", async () => {
    vi.mocked(requireAdmin).mockResolvedValue({
      user: { id: "admin-1", email: "admin@example.com" },
    } as unknown as Awaited<ReturnType<typeof requireAdmin>>);

    const mockDb = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { id: "test-id", preview_image_url: null, preview_type: null },
              error: null,
            }),
          }),
        }),
      }),
    };
    vi.mocked(createAdminClient).mockReturnValue(mockDb as unknown as ReturnType<typeof createAdminClient>);

    // Valid PNG header
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const formData = new FormData();
    formData.append("file", new Blob([pngHeader], { type: "image/png" }));
    formData.append("assetType", "video"); // Intentionally mismatched

    const req = new NextRequest("http://localhost:3000/api/admin/prompts/test-id/upload", {
      method: "POST",
      body: formData,
    });

    const res = await POST(req, { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("Uploaded file content is a image, but expected a video");
  });

  it("handles DELETE requests and removes previews", async () => {
    vi.mocked(requireAdmin).mockResolvedValue({
      user: { id: "admin-1", email: "admin@example.com" },
    } as unknown as Awaited<ReturnType<typeof requireAdmin>>);

    const mockStorage = {
      remove: vi.fn().mockResolvedValue({ data: null, error: null }),
    };

    const mockDb = {
      storage: {
        from: vi.fn().mockReturnValue(mockStorage),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: "test-id",
                preview_image_url: "https://example.com/test.png",
                preview_image_storage_path: "prompt-previews/test-id/image.png",
                preview_image_provider: "supabase",
                preview_type: "image",
              },
              error: null,
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { id: "test-id", preview_image_url: null, preview_type: null },
                error: null,
              }),
            }),
          }),
        }),
      }),
    };
    vi.mocked(createAdminClient).mockReturnValue(mockDb as unknown as ReturnType<typeof createAdminClient>);

    const req = new NextRequest("http://localhost:3000/api/admin/prompts/test-id/upload?assetType=image", {
      method: "DELETE",
    });

    const res = await DELETE(req, { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(200);
    expect(revalidatePath).toHaveBeenCalledWith("/");
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(mockStorage.remove).toHaveBeenCalledWith(["prompt-previews/test-id/image.png"]);
  });
});
