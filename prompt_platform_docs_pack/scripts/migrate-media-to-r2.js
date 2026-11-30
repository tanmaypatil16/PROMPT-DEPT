/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const { createClient } = require("@supabase/supabase-js");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

function readEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(
    fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)
      .map((line) => line.match(/^([^#=]+)=(.*)$/))
      .filter(Boolean)
      .map((match) => [match[1].trim(), match[2].replace(/^["']|["']$/g, "")]),
  );
}

async function main() {
  const env = { ...readEnv(".env.local"), ...process.env };
  const promptId = env.R2_MIGRATION_PROMPT_ID;
  const dryRun = env.R2_MIGRATION_DRY_RUN !== "false";
  if (!promptId) throw new Error("Set R2_MIGRATION_PROMPT_ID to migrate exactly one prompt.");

  const required = ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_ENDPOINT", "R2_PUBLIC_BASE_URL"];
  const missing = required.filter((name) => !env[name]);
  if (missing.length) throw new Error(`Missing R2 configuration: ${missing.join(", ")}`);

  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: prompt, error } = await supabase
    .from("prompts")
    .select("id, preview_image_url, preview_video_url")
    .eq("id", promptId)
    .maybeSingle();
  if (error) throw error;
  if (!prompt) throw new Error("Prompt not found.");

  const r2 = new S3Client({
    region: "auto",
    endpoint: env.R2_ENDPOINT,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });

  for (const asset of [
    { field: "preview_image_url", type: "image" },
    { field: "preview_video_url", type: "video" },
  ]) {
    const sourceUrl = prompt[asset.field];
    if (!sourceUrl) continue;
    if (!sourceUrl.includes(".supabase.co/storage/")) {
      console.log(`Skipping ${asset.type}: not an existing Supabase Storage URL.`);
      continue;
    }

    const response = await fetch(sourceUrl);
    if (!response.ok) throw new Error(`Failed to download ${asset.type}: HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get("content-type")?.split(";")[0] || (asset.type === "image" ? "image/webp" : "video/mp4");
    const extensionByType = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "video/mp4": "mp4",
      "video/webm": "webm",
    };
    const extension = extensionByType[contentType] || (asset.type === "image" ? "png" : "mp4");
    if (!extensionByType[contentType]) throw new Error(`Unsupported ${asset.type} content type: ${contentType}`);
    const key = `prompt-previews/${prompt.id}/${asset.type}/preview.${extension}`;
    console.log(`${dryRun ? "DRY RUN" : "UPLOAD"} ${asset.type}: ${key} (${buffer.length} bytes)`);

    if (!dryRun) {
      await r2.send(new PutObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }));
      const publicUrl = `${env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "")}/${key}`;
      const payload = asset.type === "image"
        ? { preview_image_url: publicUrl, preview_image_storage_path: key, preview_image_provider: "r2" }
        : { preview_video_url: publicUrl, preview_video_storage_path: key, preview_video_provider: "r2" };
      const verification = await fetch(publicUrl, { method: "HEAD" });
      if (!verification.ok) throw new Error(`R2 verification failed for ${publicUrl}: HTTP ${verification.status}`);
      const { error: updateError } = await supabase.from("prompts").update(payload).eq("id", prompt.id);
      if (updateError) throw updateError;
      console.log(`Verified and updated ${asset.type}.`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
