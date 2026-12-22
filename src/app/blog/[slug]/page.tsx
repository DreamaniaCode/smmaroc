import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ensureBlogTables, prisma } from "@/lib/db";
import {
  computeReadingTime,
  computeWordCount,
  extractToc,
  getSiteUrl,
  parseFaqJson,
  resolveAbsoluteImageUrl,
} from "@/lib/blog-seo";
import { PublicLayout } from "@/components/design/PublicLayout";
import { BlogPostReaderClient, BlogPostItem } from "@/components/design/BlogPostReaderClient";

export const dynamic = "force-dynamic";

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

function toIsoDate(d: Date | string | null | undefined, fallback?: string): string {
  if (!d) return fallback || new Date().toISOString();
  if (d instanceof Date) return isNaN(d.getTime()) ? fallback || new Date().toISOString() : d.toISOString();
  const parsed = new Date(d);
  return isNaN(parsed.getTime()) ? fallback || new Date().toISOString() : parsed.toISOString();
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!slug) return { title: "Article introuvable" };
  const siteUrl = getSiteUrl();

  try {
    await ensureBlogTables();
    const post = await prisma.blogPost.findUnique({
      where: { slug },
    });

    if (!post || !post.isPublished) {
      return {
        title: "Article introuvable",
        description: "L'article demandé n'est pas disponible ou a été déplacé.",
        robots: { index: false, follow: true },
      };
    }

    const title = post.seoTitle || post.title;
    const description = post.seoDescription || post.excerpt;
    const canonical = `/blog/${post.slug}`;
    const absoluteImage = resolveAbsoluteImageUrl(post.coverImage, siteUrl);
    const imageAlt = post.coverImageAlt || title;

    const tags = (post.tags || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const secondary = (post.secondaryKeywords || "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
    const keywords = Array.from(
      new Set([post.focusKeyword || "", ...secondary, ...tags].filter(Boolean))
    );

    const publishedTime = post.publishedAt ? toIsoDate(post.publishedAt) : toIsoDate(post.createdAt);
    const modifiedTime = toIsoDate(post.updatedAt || post.createdAt);

    return {
      title,
      description,
      keywords: keywords.length > 0 ? keywords : undefined,
      alternates: {
        canonical,
      },
      robots: {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
          "max-video-preview": -1,
        },
      },
      openGraph: {
        title,
        description,
        url: `${siteUrl}${canonical}`,
        siteName: "SMMaroc",
        locale: "fr_MA",
        type: "article",
        publishedTime,
        modifiedTime,
        section: post.category,
        tags: tags.length > 0 ? tags : undefined,
        authors: [post.authorName || "Équipe SMMaroc"],
        images: [
          {
            url: absoluteImage,
            width: 1376,
            height: 768,
            alt: imageAlt,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [absoluteImage],
      },
    };
  } catch {
    return { title: "Blog SMMaroc" };
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  if (!slug) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  await ensureBlogTables();
  const post = await prisma.blogPost.findUnique({
    where: { slug },
  });

  if (!post || !post.isPublished) {
    notFound();
  }

  // Increment views count asynchronously
  await prisma.blogPost
    .update({
      where: { id: post.id },
      data: { viewsCount: { increment: 1 } },
    })
    .catch(() => {});

  // Fetch related posts (same category first, fallback to latest published)
  let relatedPosts = await prisma.blogPost.findMany({
    where: {
      category: post.category,
      isPublished: true,
      id: { not: post.id },
    },
    take: 3,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  });

  if (relatedPosts.length < 3) {
    const excludeIds = [post.id, ...relatedPosts.map((r) => r.id)];
    const extra = await prisma.blogPost.findMany({
      where: {
        isPublished: true,
        id: { notIn: excludeIds },
      },
      take: 3 - relatedPosts.length,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    });
    relatedPosts = [...relatedPosts, ...extra];
  }

  const postUrl = `${siteUrl}/blog/${post.slug}`;
  const publishedDateIso = toIsoDate(post.publishedAt || post.createdAt);
  const modifiedDateIso = toIsoDate(post.updatedAt || post.createdAt);
  const coverImgAbs = resolveAbsoluteImageUrl(post.coverImage, siteUrl);
  const faqItems = parseFaqJson(post.faqJson);
  const toc = extractToc(post.content);
  const wordCount = post.wordCount > 0 ? post.wordCount : computeWordCount(post.content);
  const readingTimeMin =
    post.readingTimeMin > 0 ? post.readingTimeMin : computeReadingTime(wordCount);

  const keywordsArr = Array.from(
    new Set(
      [
        post.focusKeyword || "",
        ...(post.secondaryKeywords || "").split(",").map((k) => k.trim()),
        ...(post.tags || "").split(",").map((t) => t.trim()),
      ].filter(Boolean)
    )
  );

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Accueil",
        item: siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: `${siteUrl}/blog`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: post.title,
        item: postUrl,
      },
    ],
  };

  const blogPostingJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${postUrl}#article`,
    headline: post.seoTitle || post.title,
    alternativeHeadline: post.title,
    description: post.seoDescription || post.excerpt,
    image: {
      "@type": "ImageObject",
      url: coverImgAbs,
      width: 1376,
      height: 768,
      caption: post.coverImageAlt || post.title,
    },
    datePublished: publishedDateIso,
    dateModified: modifiedDateIso,
    wordCount,
    timeRequired: `PT${readingTimeMin}M`,
    keywords: keywordsArr.length > 0 ? keywordsArr.join(", ") : undefined,
    isAccessibleForFree: true,
    author: {
      "@type": "Organization",
      name: post.authorName || "Équipe SMMaroc",
      url: siteUrl,
    },
    publisher: {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "SMMaroc",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/smmaroc-logo.png`,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": postUrl,
    },
    articleSection: post.category,
    inLanguage: "fr-MA",
  };

  const faqJsonLd =
    faqItems.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqItems.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: item.answer,
            },
          })),
        }
      : null;

  const clientPost: BlogPostItem = {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    content: post.content,
    coverImage: post.coverImage,
    coverImageAlt: post.coverImageAlt,
    category: post.category,
    tags: post.tags,
    readingTimeMin,
    wordCount,
    viewsCount: (post.viewsCount || 0) + 1,
    authorName: post.authorName,
    publishedAt: publishedDateIso,
    updatedAt: modifiedDateIso,
    faq: faqItems,
    toc,
    canonicalUrl: postUrl,
  };

  const clientRelated: BlogPostItem[] = relatedPosts.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    excerpt: r.excerpt,
    content: r.content,
    coverImage: r.coverImage,
    coverImageAlt: r.coverImageAlt,
    category: r.category,
    tags: r.tags,
    readingTimeMin: r.readingTimeMin || computeReadingTime(computeWordCount(r.content)),
    wordCount: r.wordCount || computeWordCount(r.content),
    viewsCount: r.viewsCount || 0,
    authorName: r.authorName,
    publishedAt: toIsoDate(r.publishedAt || r.createdAt),
  }));

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogPostingJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}
      <BlogPostReaderClient post={clientPost} related={clientRelated} />
    </PublicLayout>
  );
}
