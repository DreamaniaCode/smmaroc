import { MetadataRoute } from "next";
import { headers } from "next/headers";
import { ensureBlogTables, prisma } from "@/lib/db";
import { resolveAbsoluteImageUrl } from "@/lib/blog-seo";

export const dynamic = "force-dynamic";

function escapeSitemapUrl(url: string): string {
  return url
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let baseUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!baseUrl) {
    try {
      const headersList = await headers();
      const host = headersList.get("x-forwarded-host") || headersList.get("host");
      const proto = headersList.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
      if (host) {
        baseUrl = `${proto}://${host}`;
      }
    } catch {
      // In static rendering or non-request context
    }
  }

  if (!baseUrl) {
    baseUrl = "https://www.smmaroc.site";
  }

  baseUrl = baseUrl.replace(/\/$/, "");

  // Static Public Routes
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/catalogue`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/fonctionnement`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/faq`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/register`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/login`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];

  // Dynamic Blog Posts Routes
  try {
    await ensureBlogTables();
    const posts = await prisma.blogPost.findMany({
      where: { isPublished: true },
      select: {
        slug: true,
        coverImage: true,
        updatedAt: true,
        publishedAt: true,
      },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    });

    const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => {
      const resolvedImg = post.coverImage
        ? resolveAbsoluteImageUrl(post.coverImage, baseUrl)
        : "";
      const safeImg = /^https?:\/\//i.test(resolvedImg)
        ? escapeSitemapUrl(resolvedImg)
        : "";

      return {
        url: `${baseUrl}/blog/${post.slug}`,
        lastModified: post.updatedAt || post.publishedAt || new Date(),
        changeFrequency: "weekly",
        priority: 0.8,
        ...(safeImg ? { images: [safeImg] } : {}),
      };
    });

    return [...staticRoutes, ...blogRoutes];
  } catch (error) {
    console.error("[SITEMAP_GENERATION_ERROR]", error);
    return staticRoutes;
  }
}
