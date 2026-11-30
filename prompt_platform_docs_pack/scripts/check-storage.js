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

  const { data: buckets, error } = await db.storage.listBuckets();
  if (error) {
    console.error("List buckets error:", error);
  } else {
    console.log("Buckets:", buckets);
  }

  const { data: files, error: listError } = await db.storage
    .from("prompt-previews")
    .list("prompt-previews", { limit: 1000, sortBy: { column: "name", order: "asc" } });

  if (listError) {
    console.error("List prompt media error:", listError);
    return;
  }

  const assets = [];
  async function visit(path) {
    const { data, error } = await db.storage.from("prompt-previews").list(path, {
      limit: 1000,
      sortBy: { column: "updated_at", order: "desc" },
    });
    if (error) throw error;
    for (const item of data ?? []) {
      if (item.id === null) {
        await visit(`${path}/${item.name}`);
      } else {
        const fullPath = `${path}/${item.name}`;
        const { data: publicData } = db.storage.from("prompt-previews").getPublicUrl(fullPath);
        assets.push({
          path: fullPath,
          size: item.metadata?.size ?? item.metadata?.contentLength ?? 0,
          type: item.metadata?.mimetype ?? "",
          url: publicData.publicUrl,
        });
      }
    }
  }

  for (const item of files ?? []) {
    if (item.id === null) await visit(`prompt-previews/${item.name}`);
    else {
      assets.push({
        path: `prompt-previews/${item.name}`,
        size: item.metadata?.size ?? item.metadata?.contentLength ?? 0,
        type: item.metadata?.mimetype ?? "",
        url: db.storage.from("prompt-previews").getPublicUrl(`prompt-previews/${item.name}`).data.publicUrl,
      });
    }
  }

  console.log("Prompt assets:");
  for (const asset of assets.sort((a, b) => b.size - a.size)) {
    console.log(`${(asset.size / 1024 / 1024).toFixed(2)} MB\t${asset.type}\t${asset.path}`);
  }
}

main().catch(console.error);
