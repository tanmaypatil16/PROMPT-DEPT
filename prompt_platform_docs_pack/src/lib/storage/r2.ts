import { DeleteObjectCommand, HeadBucketCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export const R2_WARNING_BYTES = 8_000_000_000;
export const R2_LIMIT_BYTES = 10_000_000_000;

function env(name: string) {
  return process.env[name]?.trim() || undefined;
}

export function getR2Config() {
  const accountId = env("R2_ACCOUNT_ID");
  const accessKeyId = env("R2_ACCESS_KEY_ID");
  const secretAccessKey = env("R2_SECRET_ACCESS_KEY");
  const bucketName = env("R2_BUCKET_NAME");
  const publicBaseUrl = env("R2_PUBLIC_BASE_URL")?.replace(/\/+$/, "");
  const endpoint = env("R2_ENDPOINT") || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);

  if (!accessKeyId || !secretAccessKey || !bucketName || !endpoint || !publicBaseUrl) return null;
  return { accessKeyId, secretAccessKey, bucketName, endpoint, publicBaseUrl };
}

export function getR2Client() {
  const config = getR2Config();
  if (!config) return null;
  return new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

export function getR2ObjectUrl(storagePath: string) {
  const config = getR2Config();
  if (!config) return null;
  return `${config.publicBaseUrl}/${storagePath.split("/").map(encodeURIComponent).join("/")}`;
}

export async function uploadToR2(storagePath: string, body: Buffer, contentType: string) {
  const config = getR2Config();
  const client = getR2Client();
  if (!config || !client) throw new Error("Cloudflare R2 is not configured.");

  await client.send(new PutObjectCommand({
    Bucket: config.bucketName,
    Key: storagePath,
    Body: body,
    ContentType: contentType,
  }));

  const usage = await getR2Usage();
  return { url: getR2ObjectUrl(storagePath), storagePath, usage };
}

export async function verifyR2Object(storagePath: string) {
  const config = getR2Config();
  const client = getR2Client();
  if (!config || !client) return false;
  try {
    await client.send(new HeadObjectCommand({ Bucket: config.bucketName, Key: storagePath }));
    return true;
  } catch (error) {
    console.error("R2 object verification failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
      storagePath,
    });
    return false;
  }
}

export async function deleteFromR2(storagePath: string) {
  const config = getR2Config();
  const client = getR2Client();
  if (!config || !client) throw new Error("Cloudflare R2 is not configured.");
  await client.send(new DeleteObjectCommand({ Bucket: config.bucketName, Key: storagePath }));
}

export async function getR2Usage() {
  const config = getR2Config();
  const client = getR2Client();
  if (!config || !client) return null;

  await client.send(new HeadBucketCommand({ Bucket: config.bucketName }));
  let continuationToken: string | undefined;
  let bytes = 0;
  let objects = 0;

  do {
    const page = await client.send(new ListObjectsV2Command({
      Bucket: config.bucketName,
      ContinuationToken: continuationToken,
    }));
    for (const object of page.Contents ?? []) {
      bytes += object.Size ?? 0;
      objects += 1;
    }
    continuationToken = page.NextContinuationToken;
  } while (continuationToken);

  return {
    bytes,
    objects,
    gibibytes: bytes / 1024 / 1024 / 1024,
    warning: bytes >= R2_WARNING_BYTES,
    limitReached: bytes >= R2_LIMIT_BYTES,
  };
}
