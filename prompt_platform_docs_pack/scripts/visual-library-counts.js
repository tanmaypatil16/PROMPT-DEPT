/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const { createClient } = require("@supabase/supabase-js");

function readEnv(path) {
  if (!fs.existsSync(path)) return {};
  return Object.fromEntries(fs.readFileSync(path, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)
    .map((line) => line.match(/^([^#=]+)=(.*)$/)).filter(Boolean)
    .map((match) => [match[1].trim(), match[2].replace(/^['"]|['"]$/g, "")]));
}

async function main() {
  const env = { ...readEnv(".env.local"), ...process.env };
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase server configuration is missing.");
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.from("prompts").select("status,preview_image_url,preview_video_url,preview_url,source_type");
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  console.log(JSON.stringify({
    total: rows.length,
    published: rows.filter((row) => row.status === "published").length,
    awaitingPublication: rows.filter((row) => ["draft", "pending_review"].includes(row.status)).length,
    withImagePreview: rows.filter((row) => Boolean(row.preview_image_url)).length,
    withVideoPreview: rows.filter((row) => Boolean(row.preview_video_url)).length,
    withLivePreview: rows.filter((row) => Boolean(row.preview_url)).length,
    withoutPreview: rows.filter((row) => !row.preview_image_url && !row.preview_video_url && !row.preview_url).length,
    importedDrafts: rows.filter((row) => row.source_type === "github_import" && row.status === "draft").length,
  }, null, 2));
}

main().catch((error) => { console.error(error.message); process.exit(1); });
