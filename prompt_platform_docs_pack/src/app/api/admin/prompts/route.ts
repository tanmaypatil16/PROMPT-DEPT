import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeContentHash, slugify } from "@/lib/prompts/hash";
import { logAdminAction } from "@/lib/admin/audit";
import { isAllowedPreviewUrl, sanitizePreviewUrl } from "@/lib/prompts/preview-url";
import { sanitizePreviewMediaUrl } from "@/lib/prompts/preview-media";

const promptWriteSchema = z.object({
  title: z.string().min(1).max(300),
  slug: z.string().max(200).optional(),
  description: z.string().max(2000).default(""),
  prompt_text: z.string().min(1).max(50000),
  category_id: z.string().uuid().nullable().optional(),
  preview_image_url: z.string().url().max(2000).nullable().optional(),
  preview_video_url: z.string().url().max(2000).nullable().optional(),
  preview_type: z.enum(["image", "video", "external"]).nullable().optional(),
  preview_url: z.string().url().max(2000).nullable().optional(),
  visibility: z.enum(["public", "private"]).default("public"),
  status: z.enum(["draft", "pending_review", "published", "rejected", "archived"]).default("draft"),
  access_tier: z.enum(["free", "premium"]).default("free"),
  is_featured: z.boolean().default(false),
  source_url: z.string().url().max(2000).nullable().optional(),
  source_license: z.string().max(500).nullable().optional(),
  attribution: z.string().max(500).nullable().optional(),
  tag_names: z.array(z.string().max(80)).max(20).optional(),
});

export async function GET(request: NextRequest) {
  const adminUser = await requireAdmin();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const db = createAdminClient();
  if (!db) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") ?? "1"));
  const pageSize = Math.min(50, Math.max(10, Number(request.nextUrl.searchParams.get("pageSize") ?? "20")));
  const status = request.nextUrl.searchParams.get("status");
  const preview = request.nextUrl.searchParams.get("preview");
  const q = request.nextUrl.searchParams.get("q")?.trim();

  let query = db
    .from("prompts")
    .select("id, slug, title, status, access_tier, is_featured, preview_image_url, preview_video_url, preview_url, updated_at, categories(name)", { count: "exact" })
    .order("updated_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (status) query = query.eq("status", status);
  if (preview === "image") query = query.not("preview_image_url", "is", null);
  if (preview === "video") query = query.not("preview_video_url", "is", null);
  if (preview === "live") query = query.not("preview_url", "is", null);
  if (preview === "missing") query = query.is("preview_image_url", null).is("preview_video_url", null).is("preview_url", null);
  if (q) query = query.or(`title.ilike.%${q}%,slug.ilike.%${q}%`);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ prompts: data, total: count ?? 0, page, pageSize });
}

export async function POST(request: Request) {
  const adminUser = await requireAdmin();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const db = createAdminClient();
  if (!db) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const json = await request.json();
  const parsed = promptWriteSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const input = parsed.data;
  if (input.preview_url && !isAllowedPreviewUrl(input.preview_url)) {
    return NextResponse.json({ error: "Preview URL must use an approved HTTPS preview host." }, { status: 400 });
  }
  if (input.preview_image_url && !sanitizePreviewMediaUrl(input.preview_image_url)) {
    return NextResponse.json({ error: "Preview image URL uses an unsupported media host." }, { status: 400 });
  }
  if (input.preview_video_url && !sanitizePreviewMediaUrl(input.preview_video_url)) {
    return NextResponse.json({ error: "Preview video URL uses an unsupported media host." }, { status: 400 });
  }
  const slug = input.slug?.trim() || slugify(input.title);
  const content_hash = computeContentHash(input.prompt_text);
  const published_at = input.status === "published" ? new Date().toISOString() : null;
  const { data: slugDuplicate } = await db
    .from("prompts")
    .select("id, title, slug")
    .eq("slug", slug)
    .maybeSingle();
  const { data: hashDuplicate } = await db
    .from("prompts")
    .select("id, title, slug")
    .eq("content_hash", content_hash)
    .maybeSingle();
  const duplicate = slugDuplicate ?? hashDuplicate;
  if (duplicate) {
    return NextResponse.json(
      { error: "A prompt with this slug or prompt content already exists.", duplicate },
      { status: 409 },
    );
  }

  const { data: prompt, error } = await db
    .from("prompts")
    .insert({
      title: input.title,
      slug,
      description: input.description,
      prompt_text: input.prompt_text,
      category_id: input.category_id ?? null,
      preview_image_url: sanitizePreviewMediaUrl(input.preview_image_url),
      preview_video_url: sanitizePreviewMediaUrl(input.preview_video_url),
      preview_type: input.preview_type ?? null,
      preview_url: sanitizePreviewUrl(input.preview_url),
      status: input.status,
      access_tier: input.access_tier,
      is_featured: input.is_featured,
      visibility: input.visibility,
      source_url: input.source_url ?? null,
      source_license: input.source_license ?? null,
      attribution: input.attribution ?? null,
      content_hash,
      published_at,
      author_id: adminUser.user.id,
    })
    .select("id, slug")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (input.tag_names?.length) {
    for (const name of input.tag_names) {
      const tagSlug = slugify(name);
      const { data: tag } = await db.from("tags").upsert({ name, slug: tagSlug }, { onConflict: "slug" }).select("id").single();
      if (tag) await db.from("prompt_tags").upsert({ prompt_id: prompt.id, tag_id: tag.id });
    }
  }

  await db.from("prompt_versions").insert({
    prompt_id: prompt.id,
    version_number: 1,
    title_snapshot: input.title,
    prompt_text_snapshot: input.prompt_text,
    change_summary: "Initial version",
    changed_by: adminUser.user.id,
  });

  await logAdminAction({
    actorId: adminUser.user.id,
    action: "prompt.create",
    targetType: "prompt",
    targetId: prompt.id,
  });

  revalidatePath("/");
  return NextResponse.json({ prompt }, { status: 201 });
}
