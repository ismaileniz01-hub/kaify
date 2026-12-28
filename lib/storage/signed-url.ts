import { createHash, createHmac } from "node:crypto";

export type SignedUrlOptions = {
  /** Address of the bucket itself, e.g. https://name.t3.storageapi.dev */
  origin: string;
  /** Path of the file, without a slash in front. */
  key: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  expiresInSeconds: number;
  now?: Date;
};

const encode = (text: string) =>
  encodeURIComponent(text).replace(/[!'()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (key: string | Buffer, text: string) => createHmac("sha256", key).update(text).digest();

/** A link that lets anybody who has it read one file of a private S3 bucket for a while (AWS Signature Version 4 in the query). */
export function signedUrl({ origin, key, region, accessKeyId, secretAccessKey, expiresInSeconds, now = new Date() }: SignedUrlOptions): string {
  const { host } = new URL(origin);
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const scope = `${time.slice(0, 8)}/${region}/s3/aws4_request`;
  const path = `/${key.split("/").map(encode).join("/")}`;
  const query = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${accessKeyId}/${scope}`],
    ["X-Amz-Date", time],
    ["X-Amz-Expires", String(expiresInSeconds)],
    ["X-Amz-SignedHeaders", "host"],
  ]
    .map(([name, value]) => `${name}=${encode(value)}`)
    .join("&");
  const request = ["GET", path, query, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const text = ["AWS4-HMAC-SHA256", time, scope, createHash("sha256").update(request).digest("hex")].join("\n");
  const signingKey = [region, "s3", "aws4_request"].reduce<Buffer>(
    (previous, part) => hmac(previous, part),
    hmac(`AWS4${secretAccessKey}`, time.slice(0, 8)),
  );
  return `https://${host}${path}?${query}&X-Amz-Signature=${createHmac("sha256", signingKey).update(text).digest("hex")}`;
}
