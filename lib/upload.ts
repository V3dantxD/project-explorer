import { createHash } from "crypto";
import { db } from "./db";
import { envVar } from "./env";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const DEFAULT_MAX_BYTES = 4 * 1024 * 1024;

function detectImageType(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export async function validateImageFile(file: unknown, maxBytes = DEFAULT_MAX_BYTES): Promise<{ bytes: Uint8Array<ArrayBuffer>; contentType: string } | null> {
  if (!(file instanceof File) || !file.size) return null;
  if (!ALLOWED_TYPES.has(file.type)) throw new Error("Use a JPG, PNG or WebP image");
  if (file.size > maxBytes) throw new Error(`Image must be under ${Math.round(maxBytes / (1024 * 1024))} MB`);
  const ab = await file.arrayBuffer();
  const bytes = new Uint8Array(ab);
  const detected = detectImageType(bytes);
  if (!detected || !ALLOWED_TYPES.has(detected)) {
    throw new Error("Invalid image file contents. Upload a real JPG, PNG or WebP file.");
  }
  return { bytes, contentType: detected };
}

export async function upload(file: unknown, maxBytes = DEFAULT_MAX_BYTES): Promise<string> {
  const parsed = await validateImageFile(file, maxBytes);
  if (!parsed) return "";

  const cloud = envVar("CLOUDINARY_CLOUD_NAME");
  const key = envVar("CLOUDINARY_API_KEY");
  const secret = envVar("CLOUDINARY_API_SECRET");

  if (cloud && key && secret && file instanceof File) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = new FormData();
    body.set("file", file);
    body.set("api_key", key);
    body.set("timestamp", timestamp);
    body.set("signature", createHash("sha1").update(`timestamp=${timestamp}${secret}`).digest("hex"));
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body });
    if (!res.ok) throw new Error("Image upload failed");
    return (await res.json()).secure_url;
  }

  const saved = await db.uploadedImage.create({
    data: {
      contentType: parsed.contentType,
      data: parsed.bytes,
      isPrivate: false,
    },
  });
  return `/api/images/${saved.id}`;
}

export async function uploadPrivateProof(file: unknown, maxBytes = 5 * 1024 * 1024): Promise<string> {
  const parsed = await validateImageFile(file, maxBytes);
  if (!parsed) throw new Error("Please upload a payment screenshot (JPG, PNG or WebP)");
  const saved = await db.uploadedImage.create({
    data: {
      contentType: parsed.contentType,
      data: parsed.bytes,
      isPrivate: true,
    },
  });
  return saved.id;
}
