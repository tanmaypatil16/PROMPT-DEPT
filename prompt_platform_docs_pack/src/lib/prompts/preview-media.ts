const APPROVED_MEDIA_HOSTS = new Set([
  "images.unsplash.com",
  "plus.unsplash.com",
  "res.cloudinary.com",
  "storage.googleapis.com",
]);

function isConfiguredSupabaseUrl(url: URL) {
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!projectUrl) return false;
  try {
    const project = new URL(projectUrl);
    return url.protocol === project.protocol && url.origin === project.origin && url.pathname.includes("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

export function sanitizePreviewMediaUrl(value: string | null | undefined) {
  const raw = value?.trim();
  if (!raw) return null;
  if (raw.startsWith("/")) return raw.startsWith("//") ? null : raw;
  try {
    const url = new URL(raw);
    const r2BaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim();
    let isConfiguredR2Url = false;
    if (r2BaseUrl) {
      try {
        const r2Base = new URL(r2BaseUrl);
        isConfiguredR2Url = url.protocol === r2Base.protocol && url.origin === r2Base.origin && url.pathname.startsWith(new URL(r2BaseUrl).pathname.replace(/\/$/, "") + "/");
      } catch {
        isConfiguredR2Url = false;
      }
    }
    if (url.protocol !== "https:" || (!APPROVED_MEDIA_HOSTS.has(url.hostname.toLowerCase()) && !isConfiguredR2Url && !isConfiguredSupabaseUrl(url))) return null;
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return null;
  }
}
