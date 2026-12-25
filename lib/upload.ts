import { createHash } from "crypto";
export async function upload(file: unknown): Promise<string> {
  if (!(file instanceof File) || !file.size) return "";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Use a JPG, PNG or WebP image");
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) throw new Error("Cloudinary is not configured");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = new FormData();
  body.set("file", file); body.set("api_key", key); body.set("timestamp", timestamp);
  body.set("signature", createHash("sha1").update(`timestamp=${timestamp}${secret}`).digest("hex"));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body });
  if (!res.ok) throw new Error("Image upload failed");
  return (await res.json()).secure_url;
}
