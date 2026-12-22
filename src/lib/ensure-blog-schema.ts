import type { PrismaClient } from "@prisma/client";

const BLOG_SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS "blog_posts" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "coverImage" TEXT,
    "category" TEXT NOT NULL,
    "tags" TEXT,
    "authorName" TEXT NOT NULL DEFAULT 'Équipe SMMaroc',
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "viewsCount" INTEGER NOT NULL DEFAULT 0,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "blog_posts_slug_key" ON "blog_posts"("slug")`,
  `CREATE INDEX IF NOT EXISTS "blog_posts_slug_idx" ON "blog_posts"("slug")`,
  `CREATE INDEX IF NOT EXISTS "blog_posts_isPublished_publishedAt_idx" ON "blog_posts"("isPublished", "publishedAt")`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "coverImageAlt" TEXT`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "focusKeyword" TEXT`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "secondaryKeywords" TEXT`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "readingTimeMin" INTEGER NOT NULL DEFAULT 5`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "wordCount" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "faqJson" TEXT`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "internalLinksJson" TEXT`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "externalLinksJson" TEXT`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "seoScore" INTEGER`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscSubmittedAt" TIMESTAMP(3)`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscIndexStatus" TEXT`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscLastInspectedAt" TIMESTAMP(3)`,
  `ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscLastResult" TEXT`,
  `CREATE TABLE IF NOT EXISTS "blog_images" (
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "blog_images_pkey" PRIMARY KEY ("filename")
  )`,
];

let ensuredPromise: Promise<void> | null = null;

/**
 * Ensures blog_posts (including SEO/GSC columns) and blog_images exist in PostgreSQL.
 * Safe to call repeatedly — runs once per server instance and resets on transient failure.
 */
export function ensureBlogSchema(prismaClient: PrismaClient): Promise<void> {
  if (!ensuredPromise) {
    ensuredPromise = (async () => {
      for (const sql of BLOG_SCHEMA_STATEMENTS) {
        await prismaClient.$executeRawUnsafe(sql);
      }
    })().catch((err) => {
      ensuredPromise = null;
      console.warn("[ENSURE_BLOG_SCHEMA_WARN]", (err as Error)?.message || err);
    });
  }
  return ensuredPromise;
}
