import crypto from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "./db";
import { slugify } from "./blog-seo";

export const BLOG_IMAGES_DIR = path.join(process.cwd(), "data", "blog-images");
export const BLOG_IMAGE_FILENAME_REGEX = /^[a-z0-9][a-z0-9-]{0,120}\.(jpg|jpeg|png|webp)$/;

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

export async function saveGeneratedBlogImage(
  base64Data: string,
  mimeType: string,
  slug: string
): Promise<SavedBlogImage> {
  const normalizedMime = (mimeType || "image/jpeg").toLowerCase().split(";")[0].trim();
  const ext = MIME_TO_EXT[normalizedMime] || "jpg";
  const resolvedMime = EXT_TO_MIME[ext] || "image/jpeg";

  const cleanPrefix = (slugify(slug || "article") || "article").slice(0, 70).replace(/-+$/, "");
  const uniqueSuffix = crypto.randomBytes(4).toString("hex");
  const filename = `${cleanPrefix}-${uniqueSuffix}.${ext}`;

  const cleanBase64 = base64Data.replace(/^data:image\/[a-z+]+;base64,/i, "");
  const buffer = Buffer.from(cleanBase64, "base64");

  if (buffer.length === 0) {
    throw new Error("Les données de l'image générée sont vides.");
  }

  let savedToDb = false;
  try {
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
    throw new Error("Impossible d'enregistrer l'image générée (base de données et disque indisponibles).");
  }

  return {
    filename,
    publicPath: `/blog-images/${filename}`,
    byteSize: buffer.length,
    mimeType: resolvedMime,
  };
}

export async function readBlogImage(
  filename: string
): Promise<{ bytes: Buffer; contentType: string } | null> {
  if (!filename || !BLOG_IMAGE_FILENAME_REGEX.test(filename)) {
    return null;
  }

  try {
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
