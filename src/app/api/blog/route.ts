import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { verifySessionToken, isStaff } from "@/lib/auth";
import { logAdminAction } from "@/lib/security";
import {
  analyzeBlogSeo,
  extractLinksFromMarkdown,
  getSiteUrl,
  parseFaqJson,
  slugify,
} from "@/lib/blog-seo";
import { notifySearchConsoleForPost } from "@/lib/google-search-console";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const query = searchParams.get("q");
  const adminView = searchParams.get("admin") === "true";

  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  const canSeeDrafts = session && isStaff(session.role) && adminView;

  const where: any = {};
  if (!canSeeDrafts) {
    where.isPublished = true;
  }
  if (category && category !== "ALL" && category !== "TOUS") {
    where.category = category;
  }
  if (query) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { excerpt: { contains: query, mode: "insensitive" } },
      { focusKeyword: { contains: query, mode: "insensitive" } },
    ];
  }

  try {
    const posts = await db.blogPost.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 50,
    });

    const total = await db.blogPost.count({ where });
    const categories = [
      "Tous",
      "Guides",
      "Instagram",
      "TikTok",
      "YouTube",
      "Facebook",
      "Stratégie",
      "E-commerce",
    ];

    return NextResponse.json({ posts, total, categories });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Erreur de chargement des articles" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json(
      { error: "Accès refusé. Privilèges requis pour publier." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const {
      title,
      slug: customSlug,
      excerpt,
      content,
      coverImage,
      coverImageAlt,
      category,
      tags,
      isPublished,
      seoTitle,
      seoDescription,
      focusKeyword,
      secondaryKeywords,
      faqJson,
      internalLinksJson,
      externalLinksJson,
      submitToGsc,
    } = body;

    if (!title || !content) {
      return NextResponse.json(
        { error: "Le titre et le contenu sont obligatoires." },
        { status: 400 }
      );
    }

    let finalSlug = slugify(customSlug || title);
    if (!finalSlug) finalSlug = "article-" + Date.now();

    // Check slug uniqueness
    const existing = await db.blogPost.findUnique({ where: { slug: finalSlug } });
    if (existing) {
      finalSlug = `${finalSlug}-${Date.now().toString().slice(-4)}`;
    }

    const normalizedFaq =
      typeof faqJson === "string"
        ? faqJson.trim() || null
        : Array.isArray(body.faq) && body.faq.length > 0
          ? JSON.stringify(body.faq)
          : null;

    const siteUrl = getSiteUrl();
    const extractedLinks = extractLinksFromMarkdown(content, siteUrl);
    const seoAudit = analyzeBlogSeo({
      title: title.trim(),
      slug: finalSlug,
      seoTitle: seoTitle?.trim() || title.trim(),
      seoDescription: seoDescription?.trim() || excerpt?.slice(0, 160) || "",
      content,
      focusKeyword: focusKeyword?.trim() || "",
      coverImage: coverImage?.trim() || null,
      coverImageAlt: coverImageAlt?.trim() || null,
      faq: parseFaqJson(normalizedFaq),
      siteUrl,
    });

    const resolvedInternalJson =
      typeof internalLinksJson === "string" && internalLinksJson.trim()
        ? internalLinksJson.trim()
        : extractedLinks.internal.length > 0
          ? JSON.stringify(extractedLinks.internal)
          : null;

    const resolvedExternalJson =
      typeof externalLinksJson === "string" && externalLinksJson.trim()
        ? externalLinksJson.trim()
        : extractedLinks.external.length > 0
          ? JSON.stringify(extractedLinks.external)
          : null;

    const publishNow = Boolean(isPublished);

    const post = await db.blogPost.create({
      data: {
        slug: finalSlug,
        title: title.trim(),
        excerpt: excerpt?.trim() || title.slice(0, 160),
        content,
        coverImage: coverImage?.trim() || null,
        coverImageAlt: coverImageAlt?.trim() || null,
        category: category || "Guides",
        tags: typeof tags === "string" ? tags.trim() || null : Array.isArray(tags) ? tags.join(", ") : null,
        authorName: session.name || "Équipe SMMaroc",
        isPublished: publishNow,
        publishedAt: publishNow ? new Date() : null,
        seoTitle: seoTitle?.trim() || title.trim(),
        seoDescription: seoDescription?.trim() || excerpt?.slice(0, 160) || null,
        focusKeyword: focusKeyword?.trim() || null,
        secondaryKeywords:
          typeof secondaryKeywords === "string"
            ? secondaryKeywords.trim() || null
            : Array.isArray(secondaryKeywords)
              ? secondaryKeywords.join(", ")
              : null,
        readingTimeMin: seoAudit.readingTimeMin,
        wordCount: seoAudit.wordCount,
        faqJson: normalizedFaq,
        internalLinksJson: resolvedInternalJson,
        externalLinksJson: resolvedExternalJson,
        seoScore: seoAudit.score,
      },
    });

    await logAdminAction({
      adminId: session.userId,
      adminEmail: session.email,
      action: "BLOG_POST_CREATED",
      targetType: "BLOG",
      targetId: post.id,
      details: `Création de l'article "${post.title}" (${publishNow ? "Publié" : "Brouillon"}, SEO ${seoAudit.score}/100)`,
    });

    revalidatePath("/blog");
    revalidatePath(`/blog/${post.slug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/feed.xml");

    let gscSubmission = null;
    if (publishNow && submitToGsc !== false) {
      gscSubmission = await notifySearchConsoleForPost(post.id, post.slug).catch(() => null);
    }

    return NextResponse.json({ success: true, post, seoAudit, gscSubmission });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Erreur lors de la création de l'article" },
      { status: 500 }
    );
  }
}
