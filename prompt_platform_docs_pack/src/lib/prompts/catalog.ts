import { createAdminClient } from "@/lib/supabase/admin";
import type { PromptSample } from "@/data/prompts";
import { userHasPremiumAccess } from "@/lib/auth/entitlements";
import { sanitizePreviewUrl } from "@/lib/prompts/preview-url";
import { sanitizePreviewMediaUrl } from "@/lib/prompts/preview-media";

type DbPromptRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  prompt_text: string;
  preview_image_url: string | null;
  preview_video_url?: string | null;
  preview_url?: string | null;
  preview_type?: "image" | "video" | "external" | null;
  access_tier: string;
  is_featured: boolean;
  categories: { name: string; slug: string } | null;
  prompt_tags: { tags: { name: string } | null }[];
};

export class CatalogUnavailableError extends Error {
  constructor() {
    super("The prompt library is temporarily unavailable. Please try again.");
    this.name = "CatalogUnavailableError";
  }
}

// Older installations may not have the optional preview columns yet. Network,
// authorization, and other database failures should not trigger another query.
function hasMissingPreviewColumn(error: { code?: string; message?: string }) {
  return (error.code === "42703" || error.code === "PGRST204")
    && /preview_(?:url|video_url|type)/i.test(error.message ?? "");
}

function mapRowToSample(row: DbPromptRow, includePremiumText: boolean): PromptSample {
  const premium = row.access_tier === "premium";
  const categoryName = row.categories?.name ?? "Uncategorized";
  const tags = row.prompt_tags?.map((pt) => pt.tags?.name).filter(Boolean) as string[] ?? [];
  return {
    id: row.slug,
    title: row.title,
    category: categoryName,
    tags,
    description: row.description,
    prompt: premium && !includePremiumText
      ? "This is a premium prompt. Sign in with an active subscription to view the full text."
      : row.prompt_text,
    image: sanitizePreviewMediaUrl(row.preview_image_url) ?? "/figma-assets/gallery-study.svg",
    preview_url: sanitizePreviewUrl(row.preview_url),
    preview_video_url: sanitizePreviewMediaUrl(row.preview_video_url),
    preview_type: row.preview_type ?? (row.preview_video_url ? "video" : row.preview_image_url ? "image" : row.preview_url ? "external" : null),
    premium: premium || undefined,
    aspect: "landscape",
  };
}

export async function listPublishedPrompts(options: {
  query?: string;
  category?: string;
  userId?: string | null;
  limit?: number;
  offset?: number;
}): Promise<{ prompts: PromptSample[]; source: string } | null> {
  const admin = createAdminClient();
  if (!admin) throw new CatalogUnavailableError();

  const signal = AbortSignal.timeout(6000);
  let q = admin
    .from("prompts")
    .select(`
      id, slug, title, description, prompt_text, preview_image_url, preview_url, access_tier, is_featured,
      preview_video_url, preview_type,
      categories ( name, slug ),
      prompt_tags ( tags ( name ) )
    `)
    .eq("status", "published")
    .eq("visibility", "public")
    .order("published_at", { ascending: false, nullsFirst: false })
    .abortSignal(signal);

  const categorySlug = options.category?.trim().toLowerCase();
  if (categorySlug && categorySlug !== "all") {
    const slugMap: Record<string, string> = {
      image: "image",
      website: "website",
      "3d & motion": "3d-motion",
      code: "code",
      writing: "writing",
      "study & exams": "study-exams",
      "product photo": "product-photo",
      architecture: "architecture",
      "visual experiment": "visual-experiment",
    };
    const mapped = slugMap[categorySlug] ?? categorySlug;
    const { data: categoryRow, error: categoryError } = await admin.from("categories").select("id").eq("slug", mapped).abortSignal(signal).maybeSingle();
    if (categoryError) throw new CatalogUnavailableError();
    if (!categoryRow?.id) return { prompts: [], source: "database" };
    q = q.eq("category_id", categoryRow.id);
  }

  // Filter before pagination so matches beyond the first page remain discoverable.
  const search = options.query?.trim().replace(/[^\p{L}\p{N}\s-]/gu, " ").trim();
  let premiumAccess: boolean | undefined;
  if (search) {
    premiumAccess = options.userId ? await userHasPremiumAccess(options.userId) : false;
    // Search results themselves must not reveal matches inside restricted text.
    const textFilter = premiumAccess
      ? `prompt_text.ilike.%${search}%`
      : `and(access_tier.neq.premium,prompt_text.ilike.%${search}%)`;
    q = q.or(`title.ilike.%${search}%,description.ilike.%${search}%,${textFilter}`);
  }
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? 200) || 1, 1), 200);
  const offset = Math.max(Math.trunc(options.offset ?? 0) || 0, 0);
  const pagedQuery = q.range(offset, offset + limit - 1);
  const { data, error } = await pagedQuery;
  if (error) {
    if (!hasMissingPreviewColumn(error)) throw new CatalogUnavailableError();
    const retry = q.select(`id, slug, title, description, prompt_text, preview_image_url, access_tier, is_featured, categories ( name, slug ), prompt_tags ( tags ( name ) )`)
      .range(offset, offset + limit - 1);
    const fallback = await retry;
    if (fallback.error) throw new CatalogUnavailableError();
    const rows = (fallback.data ?? []) as unknown as DbPromptRow[];
    premiumAccess ??= Boolean(options.userId) && rows.some((row) => row.access_tier === "premium")
      && await userHasPremiumAccess(options.userId ?? null);
    return { prompts: rows.map((row) => mapRowToSample(row, premiumAccess)), source: "database" };
  }
  if (!data) return { prompts: [], source: "database" };

  const rows = data as unknown as DbPromptRow[];
  premiumAccess ??= Boolean(options.userId) && rows.some((row) => row.access_tier === "premium")
    && await userHasPremiumAccess(options.userId ?? null);
  const prompts = rows.map((row) => mapRowToSample(row, premiumAccess));
  return { prompts, source: "database" };
}

export async function getPublishedPromptBySlug(slug: string, userId?: string | null) {
  const admin = createAdminClient();
  if (!admin) throw new CatalogUnavailableError();
  const signal = AbortSignal.timeout(6000);
  const { data, error } = await admin
    .from("prompts")
    .select(`
      id, slug, title, description, prompt_text, preview_image_url, preview_url, access_tier,
      preview_video_url, preview_type,
      categories ( name, slug ),
      prompt_tags ( tags ( name ) )
    `)
    .eq("slug", slug)
    .eq("status", "published")
    .eq("visibility", "public")
    .abortSignal(signal)
    .maybeSingle();
  if (error) {
    if (!hasMissingPreviewColumn(error)) throw new CatalogUnavailableError();
    const fallback = await admin
      .from("prompts")
      .select(`id, slug, title, description, prompt_text, preview_image_url, access_tier, categories ( name, slug ), prompt_tags ( tags ( name ) )`)
      .eq("slug", slug)
      .eq("status", "published")
      .eq("visibility", "public")
      .abortSignal(signal)
      .maybeSingle();
    if (fallback.error) throw new CatalogUnavailableError();
    if (!fallback.data) return null;
    const premiumAccess = fallback.data.access_tier === "premium"
      && await userHasPremiumAccess(userId ?? null);
    return {
      prompt: mapRowToSample(fallback.data as unknown as DbPromptRow, premiumAccess),
      dbId: (fallback.data as { id: string }).id,
      source: "database" as const,
      accessRestricted: fallback.data.access_tier === "premium" && !premiumAccess,
    };
  }
  if (!data) return null;
  const premiumAccess = data.access_tier === "premium" && await userHasPremiumAccess(userId ?? null);
  return {
    prompt: mapRowToSample(data as unknown as DbPromptRow, premiumAccess),
    dbId: (data as { id: string }).id,
    source: "database" as const,
    accessRestricted: data.access_tier === "premium" && !premiumAccess,
  };
}
