import crypto from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ensureBlogTables, prisma } from "./db";
import { slugify } from "./blog-seo";

export const BLOG_IMAGES_DIR = path.join(process.cwd(), "data", "blog-images");
export const BLOG_IMAGE_FILENAME_REGEX = /^[a-z0-9][a-z0-9-]{0,120}\.(jpg|jpeg|png|webp)$/;
export const MAX_BLOG_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB (client compresses large images for Vercel 4.5 MB limit)
export const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/jpg", "image/png", "image/webp"] as const;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export interface SavedBlogImage {
  filename: string;
  publicPath: string;
  byteSize: number;
  mimeType: string;
}

export function detectImageMimeFromBytes(buffer: Buffer): string | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export async function saveBlogImageBuffer(
  buffer: Buffer,
  mimeType: string,
  slug: string
): Promise<SavedBlogImage> {
  if (!buffer || buffer.length === 0) {
    throw new Error("Les données de l'image sont vides.");
  }

  if (buffer.length > MAX_BLOG_IMAGE_BYTES) {
    throw new Error("Image trop lourde (max 20 Mo).");
  }

  const normalizedMime = (mimeType || "image/jpeg").toLowerCase().split(";")[0].trim();
  const ext = MIME_TO_EXT[normalizedMime] || "jpg";
  const resolvedMime = EXT_TO_MIME[ext] || "image/jpeg";

  const cleanPrefix = (slugify(slug || "article") || "article").slice(0, 70).replace(/-+$/, "");
  const uniqueSuffix = crypto.randomBytes(4).toString("hex");
  const filename = `${cleanPrefix}-${uniqueSuffix}.${ext}`;

  let savedToDb = false;
  try {
    await ensureBlogTables();
    await prisma.blogImage.upsert({
      where: { filename },
      update: { mimeType: resolvedMime, data: new Uint8Array(buffer) },
      create: { filename, mimeType: resolvedMime, data: new Uint8Array(buffer) },
    });
    savedToDb = true;
  } catch (dbErr) {
    console.warn("[BLOG_IMAGE_DB_SAVE_FALLBACK]", (dbErr as Error)?.message || dbErr);
  }

  let savedToDisk = false;
  try {
    await mkdir(BLOG_IMAGES_DIR, { recursive: true });
    await writeFile(path.join(BLOG_IMAGES_DIR, filename), buffer);
    savedToDisk = true;
  } catch (fsErr) {
    if (!savedToDb) {
      console.error("[BLOG_IMAGE_DISK_SAVE_ERROR]", (fsErr as Error)?.message || fsErr);
    }
  }

  if (!savedToDb && !savedToDisk) {
    throw new Error("Impossible d'enregistrer l'image (base de données et disque indisponibles).");
  }

  return {
    filename,
    publicPath: `/blog-images/${filename}`,
    byteSize: buffer.length,
    mimeType: resolvedMime,
  };
}

export async function saveGeneratedBlogImage(
  base64Data: string,
  mimeType: string,
  slug: string
): Promise<SavedBlogImage> {
  const cleanBase64 = base64Data.replace(/^data:image\/[a-z+]+;base64,/i, "");
  const buffer = Buffer.from(cleanBase64, "base64");
  if (buffer.length === 0) {
    throw new Error("Les données de l'image générée sont vides.");
  }
  return saveBlogImageBuffer(buffer, mimeType, slug);
}

export async function readBlogImage(
  filename: string
): Promise<{ bytes: Buffer; contentType: string } | null> {
  if (!filename || !BLOG_IMAGE_FILENAME_REGEX.test(filename)) {
    return null;
  }

  try {
    await ensureBlogTables();
    const record = await prisma.blogImage.findUnique({
      where: { filename },
      select: { data: true, mimeType: true },
    });
    if (record && record.data) {
      return {
        bytes: Buffer.from(record.data),
        contentType: record.mimeType || "image/jpeg",
      };
    }
  } catch {
    // Fallback to disk (e.g. local dev before migration)
  }

  const resolvedPath = path.resolve(BLOG_IMAGES_DIR, filename);
  const resolvedDir = path.resolve(BLOG_IMAGES_DIR);
  if (!resolvedPath.startsWith(resolvedDir + path.sep)) {
    return null;
  }

  try {
    const bytes = await readFile(resolvedPath);
    const ext = filename.split(".").pop()?.toLowerCase() || "jpg";
    return {
      bytes,
      contentType: EXT_TO_MIME[ext] || "image/jpeg",
    };
  } catch {
    return null;
  }
}
