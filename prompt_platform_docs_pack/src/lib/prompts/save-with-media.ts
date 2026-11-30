type MediaType = "image" | "video";
type SavedPrompt = { id: string; slug: string; preview_image_url?: string | null; preview_video_url?: string | null; preview_type?: "image" | "video" | "external" | null };

export async function saveWithMedia(options: {
  id?: string;
  body: Record<string, unknown> & { status: string };
  files: Partial<Record<MediaType, File>>;
  onCreated: (prompt: SavedPrompt) => void;
  onUploaded: (type: MediaType, prompt: SavedPrompt) => void;
  onProgress: (message: string) => void;
}) {
  async function request(url: string, init: RequestInit) {
    const response = await fetch(url, init);
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Check the fields and try again.");
    return data;
  }
  const pendingMedia = Boolean(options.files.image || options.files.video);
  const data = await request(options.id ? `/api/admin/prompts/${options.id}` : "/api/admin/prompts", {
    method: options.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...options.body, status: pendingMedia ? "draft" : options.body.status }),
  });
  const prompt = data.prompt as SavedPrompt;
  if (!prompt?.id) throw new Error("The server did not return a prompt ID. Reload the catalog before retrying.");
  // Remember the saved record before uploads, allowing retries without duplicate creation.
  options.onCreated(prompt);
  for (const type of ["image", "video"] as const) {
    const file = options.files[type];
    if (!file) continue;
    options.onProgress(`Uploading ${type}...`);
    const upload = new FormData(); upload.append("file", file); upload.append("assetType", type);
    const media = await request(`/api/admin/prompts/${prompt.id}/upload`, { method: "POST", body: upload });
    options.onUploaded(type, media.prompt);
  }
  // Keep incomplete uploads out of the public catalog, including on retries.
  if (pendingMedia && options.body.status !== "draft") {
    await request(`/api/admin/prompts/${prompt.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: options.body.status }) });
  }
  return prompt;
}
