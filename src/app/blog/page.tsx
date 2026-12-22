import type { Metadata } from "next";
import { ensureBlogTables, prisma } from "@/lib/db";
import { getSiteUrl } from "@/lib/blog-seo";
import { PublicLayout } from "@/components/design/PublicLayout";
import { BlogClientIndex, BlogIndexPost } from "@/components/design/BlogClientIndex";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Blog & Conseils Réseaux Sociaux au Maroc",
  description:
    "Guides pratiques, actualités d'algorithmes et astuces pour développer votre notoriété et booster vos ventes sur Instagram, TikTok, Facebook et YouTube au Maroc.",
  alternates: {
    canonical: "/blog",
    types: {
      "application/rss+xml": `${siteUrl}/feed.xml`,
    },
  },
  openGraph: {
    title: "Blog SMMaroc | Conseils & Croissance Réseaux Sociaux au Maroc",
    description:
      "Guides, analyses algorithmes et stratégies pour maximiser votre visibilité sur les réseaux sociaux au Maroc.",
    url: `${siteUrl}/blog`,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Blog SMMaroc | Conseils & Croissance Réseaux Sociaux au Maroc",
    description:
      "Guides, analyses algorithmes et stratégies pour maximiser votre visibilité sur les réseaux sociaux au Maroc.",
  },
};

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
      name: "Blog & Conseils",
      item: `${siteUrl}/blog`,
    },
  ],
};

export default async function BlogIndexPage() {
  let initialPosts: BlogIndexPost[] = [];

  try {
    await ensureBlogTables();
    const rows = await prisma.blogPost.findMany({
      where: { isPublished: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 50,
      select: {
        id: true,
        title: true,
        slug: true,
        excerpt: true,
        coverImage: true,
        coverImageAlt: true,
        category: true,
        tags: true,
        readingTimeMin: true,
        viewsCount: true,
        authorName: true,
        publishedAt: true,
        createdAt: true,
      },
    });

    initialPosts = rows.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt,
      coverImage: p.coverImage,
      coverImageAlt: p.coverImageAlt,
      category: p.category,
      tags: p.tags,
      readingTimeMin: p.readingTimeMin || 4,
      viewsCount: p.viewsCount || 0,
      authorName: p.authorName,
      publishedAt: (p.publishedAt || p.createdAt).toISOString(),
    }));
  } catch (err) {
    console.error("[BLOG_INDEX_SSR_ERROR]", err);
  }

  return (
    <PublicLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <BlogClientIndex initialPosts={initialPosts} />
    </PublicLayout>
  );
}
