import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminAction } from "@/lib/admin/audit";
import {
  detectMedia,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
} from "@/lib/storage/media-validator";
import { deleteFromR2, getR2Config, getR2Usage, R2_LIMIT_BYTES, uploadToR2, verifyR2Object } from "@/lib/storage/r2";
import { inferLegacyMediaProvider } from "@/lib/storage/provider";

const BUCKET_NAME = "prompt-previews";

async function verifySupabaseObject(db: NonNullable<ReturnType<typeof createAdminClient>>, storagePath: string) {
  const normalized = storagePath.replace(/^\/+/, "");
  const lastSlash = normalized.lastIndexOf("/");
  const folder = lastSlash >= 0 ? normalized.slice(0, lastSlash) : "";
  const filename = normalized.slice(lastSlash + 1);
  const { data, error } = await db.storage.from(BUCKET_NAME).list(folder, { search: filename });
  return !error && Boolean(data?.some((entry) => entry.name === filename));
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminUser = await requireAdmin();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await context.params;
  const db = createAdminClient();
  if (!db) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const { data: prompt, error: promptError } = await db
    .from("prompts")
    .select("id, preview_image_url, preview_image_storage_path, preview_video_url, preview_video_storage_path, preview_type, preview_image_provider, preview_video_provider")
    .eq("id", id)
    .maybeSingle();

  if (promptError) return NextResponse.json({ error: promptError.message }, { status: 500 });
  if (!prompt) return NextResponse.json({ error: "Prompt not found" }, { status: 404 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file");
  const assetType = formData.get("assetType") as string | null;

  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "No valid file provided." }, { status: 400 });
  }

  if (assetType !== "image" && assetType !== "video") {
    return NextResponse.json(
      { error: "assetType must be either 'image' or 'video'." },
      { status: 400 }
    );
  }

  const maxAllowed = assetType === "image" ? MAX_IMAGE_SIZE_BYTES : MAX_VIDEO_SIZE_BYTES;
  if (file.size > maxAllowed) {
    const limitMb = Math.round(maxAllowed / (1024 * 1024));
    return NextResponse.json(
      { error: `File size exceeds the ${limitMb}MB limit for ${assetType}s.` },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const detected = detectMedia(buffer);

  if (!detected) {
    return NextResponse.json(
      {
        error:
          "Unsupported or corrupted file format. Only JPG, PNG, WebP images and MP4, WebM videos are permitted.",
      },
      { status: 400 }
    );
  }

  if (detected.type !== assetType) {
    return NextResponse.json(
      {
        error: `Uploaded file content is a ${detected.type}, but expected a ${assetType}.`,
      },
      { status: 400 }
    );
  }

  const r2Config = getR2Config();
  let storagePath: string;
  let publicUrl: string;
  let provider: "r2" | "supabase";

  if (r2Config) {
    let usage;
    try {
      usage = await getR2Usage();
    } catch (error) {
      console.error("R2 usage check failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return NextResponse.json({ error: "R2 storage is temporarily unavailable. Please try again." }, { status: 503 });
    }
    if (usage && usage.bytes + file.size >= R2_LIMIT_BYTES) {
      return NextResponse.json(
        { error: "R2 storage is at or above the configured free-tier safety limit. Upload blocked." },
        { status: 507 }
      );
    }
    storagePath = `prompt-previews/${prompt.id}/${assetType}/replacements/${randomUUID()}/preview.${detected.extension}`;
    let result;
    try {
      result = await uploadToR2(storagePath, buffer, detected.mimeType);
    } catch (error) {
      console.error("R2 media upload failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return NextResponse.json({ error: "Media upload failed. Please try again." }, { status: 502 });
    }
    if (!result.url) {
      return NextResponse.json({ error: "R2 public URL is not configured." }, { status: 500 });
    }
    if (!(await verifyR2Object(storagePath))) {
      try {
        await deleteFromR2(storagePath);
      } catch (cleanupError) {
        console.error("New R2 object cleanup failed", { errorName: cleanupError instanceof Error ? cleanupError.name : "UnknownError" });
      }
      return NextResponse.json({ error: "Uploaded media could not be verified. Please try again." }, { status: 502 });
    }
    publicUrl = result.url;
    provider = "r2";
  } else {
    storagePath = `prompt-previews/${prompt.id}/${assetType}/replacements/${randomUUID()}/preview.${detected.extension}`;
    const { error: uploadError } = await db.storage
      .from(BUCKET_NAME)
      .upload(storagePath, buffer, {
        contentType: detected.mimeType,
        upsert: false,
      });
    if (uploadError) {
      console.error("Supabase media upload failed", {
        errorName: uploadError instanceof Error ? uploadError.name : "UnknownError",
      });
      return NextResponse.json(
        { error: "Media upload failed. Please try again." },
        { status: 500 }
      );
    }
    if (!(await verifySupabaseObject(db, storagePath))) {
      await db.storage.from(BUCKET_NAME).remove([storagePath]).catch((error) => {
        console.error("New Supabase object cleanup failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      });
      return NextResponse.json({ error: "Uploaded media could not be verified. Please try again." }, { status: 502 });
    }
    publicUrl = db.storage.from(BUCKET_NAME).getPublicUrl(storagePath).data.publicUrl;
    provider = "supabase";
  }

  // Update prompt table
  const updatePayload: Record<string, unknown> = {};

  if (assetType === "image") {
    updatePayload.preview_image_url = publicUrl;
    updatePayload.preview_image_storage_path = storagePath;
    updatePayload.preview_image_provider = provider;
    if (prompt.preview_type !== "video") {
      updatePayload.preview_type = "image";
    }
  } else {
    updatePayload.preview_video_url = publicUrl;
    updatePayload.preview_video_storage_path = storagePath;
    updatePayload.preview_video_provider = provider;
    updatePayload.preview_type = "video";
  }

  const { data: updatedPrompt, error: updateError } = await db
    .from("prompts")
    .update(updatePayload)
    .eq("id", id)
    .select(
      "id, slug, preview_image_url, preview_image_storage_path, preview_video_url, preview_type, preview_url"
    )
    .single();

  if (updateError) {
    if (provider === "r2") {
      try {
        await deleteFromR2(storagePath);
      } catch (cleanupError) {
        console.error("Failed replacement cleanup failed", {
          errorName: cleanupError instanceof Error ? cleanupError.name : "UnknownError",
          storagePath,
        });
      }
    } else {
      await db.storage.from(BUCKET_NAME).remove([storagePath]).catch(() => undefined);
    }
    console.error("Prompt media database update failed", {
      errorCode: updateError.code ?? "UNKNOWN",
    });
    return NextResponse.json({ error: "Media was uploaded, but the prompt could not be updated." }, { status: 500 });
  }

  if (assetType === "image") {
    if (prompt.preview_image_storage_path && prompt.preview_image_storage_path !== storagePath) {
      const legacyProvider = inferLegacyMediaProvider(prompt.preview_image_url, prompt.preview_image_storage_path, process.env.NEXT_PUBLIC_SUPABASE_URL);
      if (prompt.preview_image_provider === "r2") {
        await deleteFromR2(prompt.preview_image_storage_path).catch((error) => console.error("Previous R2 media cleanup failed", { errorName: error instanceof Error ? error.name : "UnknownError" }));
      } else if (prompt.preview_image_provider === "supabase" || legacyProvider === "supabase") {
        await db.storage.from(BUCKET_NAME).remove([prompt.preview_image_storage_path]);
      }
    }
  } else {
    const legacyProvider = inferLegacyMediaProvider(prompt.preview_video_url, prompt.preview_video_storage_path, process.env.NEXT_PUBLIC_SUPABASE_URL);
    const previousPath = prompt.preview_video_storage_path;
    const hasDifferentPath = previousPath && previousPath !== storagePath;
    if (hasDifferentPath && prompt.preview_video_provider === "r2") {
      await deleteFromR2(prompt.preview_video_storage_path).catch((error) => console.error("Previous R2 media cleanup failed", { errorName: error instanceof Error ? error.name : "UnknownError" }));
    } else if (hasDifferentPath && (prompt.preview_video_provider === "supabase" || legacyProvider === "supabase")) {
      await db.storage.from(BUCKET_NAME).remove([prompt.preview_video_storage_path]);
    }
  }

  await logAdminAction({
    actorId: adminUser.user.id,
    action: "prompt.upload_preview",
    targetType: "prompt",
    targetId: id,
    metadata: {
      assetType,
      storagePath,
      publicUrl,
    },
  });

  revalidatePath("/");
  return NextResponse.json({
    success: true,
    publicUrl,
    storagePath,
    assetType,
    prompt: updatedPrompt,
    storageWarning: provider === "r2" ? (await getR2Usage())?.warning ?? false : false,
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminUser = await requireAdmin();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await context.params;
  const db = createAdminClient();
  if (!db) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const assetType = request.nextUrl.searchParams.get("assetType");
  if (assetType !== "image" && assetType !== "video") {
    return NextResponse.json(
      { error: "assetType must be either 'image' or 'video'." },
      { status: 400 }
    );
  }

  const { data: prompt, error: promptError } = await db
    .from("prompts")
    .select("id, preview_image_url, preview_image_storage_path, preview_video_url, preview_video_storage_path, preview_url, preview_type, preview_image_provider, preview_video_provider")
    .eq("id", id)
    .maybeSingle();

  if (promptError) return NextResponse.json({ error: promptError.message }, { status: 500 });
  if (!prompt) return NextResponse.json({ error: "Prompt not found" }, { status: 404 });

  const updatePayload: Record<string, unknown> = {};

  if (assetType === "image") {
    updatePayload.preview_image_url = null;
    updatePayload.preview_image_storage_path = null;
    updatePayload.preview_image_provider = null;
    updatePayload.preview_type = prompt.preview_video_url
      ? "video"
      : prompt.preview_url
      ? "external"
      : null;
  } else {
    updatePayload.preview_video_url = null;
    updatePayload.preview_video_storage_path = null;
    updatePayload.preview_video_provider = null;
    updatePayload.preview_type = prompt.preview_image_url
      ? "image"
      : prompt.preview_url
      ? "external"
      : null;
  }

  const { data: updatedPrompt, error: updateError } = await db
    .from("prompts")
    .update(updatePayload)
    .eq("id", id)
    .select("id, slug, preview_image_url, preview_video_url, preview_type, preview_url")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  if (assetType === "image") {
    const legacyProvider = inferLegacyMediaProvider(prompt.preview_image_url, prompt.preview_image_storage_path, process.env.NEXT_PUBLIC_SUPABASE_URL);
    if (prompt.preview_image_provider === "r2" && prompt.preview_image_storage_path) {
      await deleteFromR2(prompt.preview_image_storage_path).catch(() => undefined);
    } else if ((prompt.preview_image_provider === "supabase" || legacyProvider === "supabase") && prompt.preview_image_storage_path) {
      await db.storage.from(BUCKET_NAME).remove([prompt.preview_image_storage_path]);
    }
  } else {
    const legacyProvider = inferLegacyMediaProvider(prompt.preview_video_url, prompt.preview_video_storage_path, process.env.NEXT_PUBLIC_SUPABASE_URL);
    if (prompt.preview_video_provider === "r2" && prompt.preview_video_storage_path) {
      await deleteFromR2(prompt.preview_video_storage_path).catch(() => undefined);
    } else if ((prompt.preview_video_provider === "supabase" || legacyProvider === "supabase") && prompt.preview_video_storage_path) {
      await db.storage.from(BUCKET_NAME).remove([prompt.preview_video_storage_path]);
    }
  }

  await logAdminAction({
    actorId: adminUser.user.id,
    action: "prompt.remove_preview",
    targetType: "prompt",
    targetId: id,
    metadata: { assetType },
  });

  revalidatePath("/");
  return NextResponse.json({ success: true, prompt: updatedPrompt });
}
