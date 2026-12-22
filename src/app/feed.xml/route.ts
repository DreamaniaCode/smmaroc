import { NextResponse } from "next/server";
import { ensureBlogTables, prisma } from "@/lib/db";
import { getSiteUrl, resolveAbsoluteImageUrl } from "@/lib/blog-seo";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function guessImageMime(url: string): string {
  const lower = url.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function GET() {
  const baseUrl = getSiteUrl();
  const feedUrl = `${baseUrl}/feed.xml`;

  let itemsXml = "";

  try {
    await ensureBlogTables();
    const posts = await prisma.blogPost.findMany({
      where: { isPublished: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 50,
      select: {
        title: true,
        slug: true,
        excerpt: true,
        category: true,
        authorName: true,
        coverImage: true,
        publishedAt: true,
        updatedAt: true,
        createdAt: true,
      },
    });

    itemsXml = posts
      .map((post) => {
        const postUrl = `${baseUrl}/blog/${post.slug}`;
        const pubDate = (post.publishedAt || post.createdAt).toUTCString();
        const imageUrl = post.coverImage ? resolveAbsoluteImageUrl(post.coverImage, baseUrl) : null;
        const enclosure = imageUrl
          ? `<enclosure url="${escapeXml(imageUrl)}" type="${guessImageMime(imageUrl)}" length="0" />`
          : "";

        return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(postUrl)}</link>
      <guid isPermaLink="true">${escapeXml(postUrl)}</guid>
      <description>${escapeXml(post.excerpt || post.title)}</description>
      <category>${escapeXml(post.category)}</category>
      <author>${escapeXml(post.authorName || "Équipe SMMaroc")}</author>
      <pubDate>${pubDate}</pubDate>
      ${enclosure}
    </item>`;
      })
      .join("\n");
  } catch (err) {
    console.error("[RSS_FEED_ERROR]", err);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Blog SMMaroc — Guides &amp; Actualités Réseaux Sociaux au Maroc</title>
    <link>${escapeXml(baseUrl)}/blog</link>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />
    <description>Guides SEO, analyses d&apos;algorithmes et stratégies social media pour développer votre visibilité sur Instagram, TikTok, YouTube et Facebook au Maroc.</description>
    <language>fr-MA</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=600, s-maxage=600",
    },
  });
}
