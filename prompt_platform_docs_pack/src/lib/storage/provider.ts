export function isSupabaseStorageUrl(urlValue: string | null | undefined, configuredProjectUrl?: string) {
  if (!urlValue) return false;
  try {
    const url = new URL(urlValue);
    if (configuredProjectUrl) {
      const project = new URL(configuredProjectUrl);
      return url.protocol === project.protocol && url.origin === project.origin && url.pathname.includes("/storage/v1/object/public/");
    }
    return url.hostname.toLowerCase().endsWith(".supabase.co") && url.pathname.includes("/storage/v1/object/");
  } catch {
    return false;
  }
}

export function inferLegacyMediaProvider(
  urlValue: string | null | undefined,
  storagePath: string | null | undefined,
  configuredProjectUrl: string | undefined,
) : "supabase" | "external" | null {
  if (storagePath && isSupabaseStorageUrl(urlValue, configuredProjectUrl)) return "supabase";
  if (!urlValue) return null;
  return isSupabaseStorageUrl(urlValue, configuredProjectUrl) ? "supabase" : "external";
}

export function isTrustedSupabaseStoragePath(storagePath: string | null | undefined) {
  return Boolean(storagePath?.match(/^prompt-previews\/[^/]+\/(?:image|video)(?:\/|\.)/));
}

export function shouldDeleteOwnedStorageObject(
  provider: string | null | undefined,
  storagePath: string | null | undefined,
  legacyProvider: "supabase" | "external" | null,
  providerForR2: "r2" | "supabase" | "external" | string | null | undefined,
) {
  if (!storagePath) return false;
  if (provider === "external" || providerForR2 === "external") return false;
  if (providerForR2 === "r2") return provider === "r2";
  if (provider === "supabase") return true;
  return provider == null && legacyProvider === "supabase";
}
