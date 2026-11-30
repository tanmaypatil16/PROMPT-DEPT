/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const { createClient } = require("@supabase/supabase-js");

function readEnv(path) {
  if (!fs.existsSync(path)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(path, "utf8")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((line) => line.match(/^([^#=]+)=(.*)$/))
      .filter(Boolean)
      .map((match) => [match[1].trim(), match[2].replace(/^['"]|['"]$/g, "")])
  );
}

async function main() {
  const env = { ...readEnv(".env.local"), ...process.env };
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data, error } = await db.storage.createBucket("prompt-previews", {
    public: true,
    fileSizeLimit: 52428800, // 50MB
    allowedMimeTypes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "video/mp4",
      "video/webm",
    ],
  });

  if (error) {
    console.error("Create bucket error:", error);
  } else {
    console.log("Bucket created:", data);
  }

  const { data: buckets } = await db.storage.listBuckets();
  console.log("Updated buckets:", buckets);
}

main().catch(console.error);
