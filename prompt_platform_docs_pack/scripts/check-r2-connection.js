/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const {
  HeadBucketCommand,
  ListObjectsV2Command,
  S3Client,
} = require("@aws-sdk/client-s3");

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
  const accountId = env.R2_ACCOUNT_ID;
  const required = [
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET_NAME",
    "R2_PUBLIC_BASE_URL",
  ];
  const missing = required.filter((name) => !env[name]);
  const endpoint = env.R2_ENDPOINT || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");
  if (!endpoint) missing.push("R2_ENDPOINT (or R2_ACCOUNT_ID)");
  if (missing.length) {
    console.log(JSON.stringify({
      ok: false,
      stage: "configuration",
      missing,
    }, null, 2));
    process.exitCode = 2;
    return;
  }

  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
  });

  try {
    await client.send(new HeadBucketCommand({ Bucket: env.R2_BUCKET_NAME }));
    await client.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET_NAME, MaxKeys: 1 }));
    console.log(JSON.stringify({
      ok: true,
      bucketAccess: true,
      objectsModified: false,
    }, null, 2));
  } catch (error) {
    console.error("R2 read-only connectivity check failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    console.log(JSON.stringify({
      ok: false,
      stage: "authentication_or_bucket_access",
    }, null, 2));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("Unexpected R2 read-only connectivity check failure", {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  console.log(JSON.stringify({
    ok: false,
    stage: "unexpected",
  }, null, 2));
  process.exitCode = 1;
});
