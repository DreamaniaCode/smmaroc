-- Ensure blog_posts table exists (it was previously pushed without a migration)
CREATE TABLE IF NOT EXISTS "blog_posts" (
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
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "blog_posts_slug_key" ON "blog_posts"("slug");
CREATE INDEX IF NOT EXISTS "blog_posts_slug_idx" ON "blog_posts"("slug");
CREATE INDEX IF NOT EXISTS "blog_posts_isPublished_publishedAt_idx" ON "blog_posts"("isPublished", "publishedAt");

-- Add SEO, FAQ, links, and Google Search Console columns idempotently
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "coverImageAlt" TEXT;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "focusKeyword" TEXT;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "secondaryKeywords" TEXT;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "readingTimeMin" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "wordCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "faqJson" TEXT;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "internalLinksJson" TEXT;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "externalLinksJson" TEXT;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "seoScore" INTEGER;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscSubmittedAt" TIMESTAMP(3);
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscIndexStatus" TEXT;
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscLastInspectedAt" TIMESTAMP(3);
ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "gscLastResult" TEXT;
