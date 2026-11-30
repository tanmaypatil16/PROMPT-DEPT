import { afterEach, describe, expect, it, vi } from "vitest";
import { saveWithMedia } from "./save-with-media";
afterEach(() => vi.unstubAllGlobals());
function setup(failUpload = false) {
 const fetcher = vi.fn(async (url: string, init: RequestInit) => {
   void init;
   if (url.endsWith("/upload")) return Response.json(failUpload ? { error: "Storage unavailable" } : { prompt: { id: "saved", slug: "test", preview_image_url: "https://example.com/image.png" } }, { status: failUpload ? 503 : 200 });
   return Response.json({ prompt: { id: "saved", slug: "test" } });
 });
 vi.stubGlobal("fetch", fetcher);
 const onCreated = vi.fn(), onUploaded = vi.fn();
 return { fetcher, onCreated, onUploaded, options: { body: { status: "published", title: "Test" }, files: { image: new File(["image"], "test.png", { type: "image/png" }) }, onCreated, onUploaded, onProgress: vi.fn() } };
}
describe("save prompt with media", () => {
 it("creates a draft, uploads media, then publishes", async () => {
   const { fetcher, onCreated, onUploaded, options } = setup();
   await saveWithMedia(options);
   expect(JSON.parse(fetcher.mock.calls[0][1].body as string).status).toBe("draft");
   expect(fetcher.mock.calls[1][0]).toBe("/api/admin/prompts/saved/upload");
   expect(JSON.parse(fetcher.mock.calls[2][1].body as string).status).toBe("published");
   expect(onCreated).toHaveBeenCalledWith({ id: "saved", slug: "test" });
   expect(onUploaded).toHaveBeenCalledOnce();
 });
 it("preserves the saved ID and does not publish after upload failure", async () => {
   const { fetcher, onCreated, options } = setup(true);
   await expect(saveWithMedia(options)).rejects.toThrow("Storage unavailable");
   expect(onCreated).toHaveBeenCalledOnce();
   expect(fetcher).toHaveBeenCalledTimes(2);
 });
 it("retries against the existing draft without creating a duplicate", async () => {
   const { fetcher, options } = setup();
   await saveWithMedia({ ...options, id: "saved" });
   expect(fetcher.mock.calls[0][0]).toBe("/api/admin/prompts/saved");
   expect(fetcher.mock.calls[0][1].method).toBe("PATCH");
   expect(JSON.parse(fetcher.mock.calls[0][1].body as string).status).toBe("draft");
 });
});
