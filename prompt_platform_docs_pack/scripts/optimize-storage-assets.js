/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const { createClient } = require("@supabase/supabase-js");
const sharp = require("sharp");

function readEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(filePath, "utf8")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((line) => line.match(/^([^#=]+)=(.*)$/))
      .filter(Boolean)
      .map((match) => [match[1].trim(), match[2].replace(/^['"]|['"]$/g, "")]),
  );
}

async function main() {
  const env = { ...readEnv(".env.local"), ...process.env };
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const bucket = db.storage.from("prompt-previews");

  const { data: prompts, error } = await db
    .from("prompts")
    .select("id, preview_image_url, preview_video_url")
    .or("preview_image_url.not.is.null,preview_video_url.not.is.null");
  if (error) throw error;

  for (const prompt of prompts ?? []) {
    if (prompt.preview_image_url) {
      const imageResponse = await fetch(prompt.preview_image_url);
      if (!imageResponse.ok) throw new Error(`Could not download image for ${prompt.id}`);
      const source = Buffer.from(await imageResponse.arrayBuffer());
      const webp = await sharp(source).resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      const jpg = await sharp(source).resize({ width: 960, height: 960, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
      await bucket.upload(`prompt-previews/${prompt.id}/preview.webp`, webp, { contentType: "image/webp", upsert: true });
      await bucket.upload(`prompt-previews/${prompt.id}/thumbnail.jpg`, jpg, { contentType: "image/jpeg", upsert: true });
      const optimizedImageUrl = bucket.getPublicUrl(`prompt-previews/${prompt.id}/preview.webp`).data.publicUrl;
      await db.from("prompts").update({ preview_image_url: optimizedImageUrl }).eq("id", prompt.id);
      console.log(`Prepared image variants for ${prompt.id}: ${webp.length} bytes WebP`);
    }

    if (prompt.preview_video_url?.endsWith("/video.mp4")) {
      const optimizedPath = path.resolve("ascets/Weblex-optimized.mp4");
      const posterPath = path.resolve("ascets/Weblex-poster.jpg");
      const video = fs.readFileSync(optimizedPath);
      await bucket.upload(`prompt-previews/${prompt.id}/video-optimized.mp4`, video, { contentType: "video/mp4", upsert: true });
      await bucket.upload(`prompt-previews/${prompt.id}/video-poster.jpg`, fs.readFileSync(posterPath), { contentType: "image/jpeg", upsert: true });
      const publicVideo = bucket.getPublicUrl(`prompt-previews/${prompt.id}/video-optimized.mp4`).data.publicUrl;
      await db.from("prompts").update({ preview_video_url: publicVideo }).eq("id", prompt.id);
      console.log(`Published optimized video for ${prompt.id}: ${video.length} bytes`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
