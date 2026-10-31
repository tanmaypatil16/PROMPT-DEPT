const APPROVED_MEDIA_HOSTS = new Set([
  "images.unsplash.com",
  "plus.unsplash.com",
  "res.cloudinary.com",
  "storage.googleapis.com",
  "hvlrdzqukwthnhvvwyvv.supabase.co",
]);

export function sanitizePreviewMediaUrl(value: string | null | undefined) {
  const raw = value?.trim();
  if (!raw) return null;
  if (raw.startsWith("/")) return raw.startsWith("//") ? null : raw;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || !APPROVED_MEDIA_HOSTS.has(url.hostname.toLowerCase())) return null;
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return null;
  }
}
