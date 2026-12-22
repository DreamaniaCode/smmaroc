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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const post = await db.blogPost.findUnique({ where: { id } });
  if (!post) {
    return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  }

  return NextResponse.json({ post });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  const { id } = await params;
  const currentPost = await db.blogPost.findUnique({ where: { id } });
  if (!currentPost) {
    return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  }

  try {
    const body = await req.json();
    const updateData: any = {};

    if (body.title !== undefined) updateData.title = String(body.title).trim();
    if (body.slug !== undefined) updateData.slug = slugify(String(body.slug));
    if (body.excerpt !== undefined) updateData.excerpt = String(body.excerpt).trim();
    if (body.content !== undefined) updateData.content = body.content;
    if (body.coverImage !== undefined) {
      updateData.coverImage = body.coverImage ? String(body.coverImage).trim() : null;
    }
    if (body.coverImageAlt !== undefined) {
      updateData.coverImageAlt = body.coverImageAlt ? String(body.coverImageAlt).trim() : null;
    }
    if (body.category !== undefined) updateData.category = body.category;
    if (body.tags !== undefined) {
      updateData.tags =
        typeof body.tags === "string"
          ? body.tags.trim() || null
          : Array.isArray(body.tags)
            ? body.tags.join(", ") || null
            : null;
    }
    if (body.seoTitle !== undefined) updateData.seoTitle = body.seoTitle?.trim() || null;
    if (body.seoDescription !== undefined) {
      updateData.seoDescription = body.seoDescription?.trim() || null;
    }
    if (body.focusKeyword !== undefined) {
      updateData.focusKeyword = body.focusKeyword ? String(body.focusKeyword).trim() : null;
    }
    if (body.secondaryKeywords !== undefined) {
      updateData.secondaryKeywords =
        typeof body.secondaryKeywords === "string"
          ? body.secondaryKeywords.trim() || null
          : Array.isArray(body.secondaryKeywords)
            ? body.secondaryKeywords.join(", ") || null
            : null;
    }
    if (body.faqJson !== undefined) {
      updateData.faqJson =
        typeof body.faqJson === "string" ? body.faqJson.trim() || null : null;
    } else if (Array.isArray(body.faq)) {
      updateData.faqJson = body.faq.length > 0 ? JSON.stringify(body.faq) : null;
    }

    let becamePublished = false;
    if (body.isPublished !== undefined) {
      updateData.isPublished = Boolean(body.isPublished);
      if (body.isPublished && !currentPost.isPublished) {
        updateData.publishedAt = new Date();
        becamePublished = true;
      }
    }

    const nextContent = updateData.content ?? currentPost.content;
    const nextTitle = updateData.title ?? currentPost.title;
    const nextSlug = updateData.slug ?? currentPost.slug;
    const nextSeoTitle =
      updateData.seoTitle !== undefined ? updateData.seoTitle : currentPost.seoTitle;
    const nextSeoDesc =
      updateData.seoDescription !== undefined
        ? updateData.seoDescription
        : currentPost.seoDescription;
    const nextFocusKw =
      updateData.focusKeyword !== undefined ? updateData.focusKeyword : currentPost.focusKeyword;
    const nextCover =
      updateData.coverImage !== undefined ? updateData.coverImage : currentPost.coverImage;
    const nextCoverAlt =
      updateData.coverImageAlt !== undefined
        ? updateData.coverImageAlt
        : currentPost.coverImageAlt;
    const nextFaq = updateData.faqJson !== undefined ? updateData.faqJson : currentPost.faqJson;

    const siteUrl = getSiteUrl();
    const extractedLinks = extractLinksFromMarkdown(nextContent, siteUrl);
    const seoAudit = analyzeBlogSeo({
      title: nextTitle,
      slug: nextSlug,
      seoTitle: nextSeoTitle || nextTitle,
      seoDescription: nextSeoDesc || "",
      content: nextContent,
      focusKeyword: nextFocusKw || "",
      coverImage: nextCover,
      coverImageAlt: nextCoverAlt,
      faq: parseFaqJson(nextFaq),
      siteUrl,
    });

    updateData.wordCount = seoAudit.wordCount;
    updateData.readingTimeMin = seoAudit.readingTimeMin;
    updateData.seoScore = seoAudit.score;
    updateData.internalLinksJson =
      typeof body.internalLinksJson === "string" && body.internalLinksJson.trim()
        ? body.internalLinksJson.trim()
        : extractedLinks.internal.length > 0
          ? JSON.stringify(extractedLinks.internal)
          : null;
    updateData.externalLinksJson =
      typeof body.externalLinksJson === "string" && body.externalLinksJson.trim()
        ? body.externalLinksJson.trim()
        : extractedLinks.external.length > 0
          ? JSON.stringify(extractedLinks.external)
          : null;

    const updated = await db.blogPost.update({
      where: { id },
      data: updateData,
    });

    await logAdminAction({
      adminId: session.userId,
      adminEmail: session.email,
      action: "BLOG_POST_UPDATED",
      targetType: "BLOG",
      targetId: id,
      details: `Mise à jour de l'article "${updated.title}" (SEO ${seoAudit.score}/100)`,
    });

    revalidatePath("/blog");
    revalidatePath(`/blog/${currentPost.slug}`);
    revalidatePath(`/blog/${updated.slug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/feed.xml");

    let gscSubmission = null;
    if ((becamePublished || body.submitToGsc === true) && updated.isPublished) {
      gscSubmission = await notifySearchConsoleForPost(updated.id, updated.slug).catch(() => null);
    }

    return NextResponse.json({ success: true, post: updated, seoAudit, gscSubmission });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Erreur lors de la mise à jour" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  const { id } = await params;
  const post = await db.blogPost.findUnique({ where: { id } });
  if (!post) {
    return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  }

  try {
    await db.blogPost.delete({ where: { id } });

    await logAdminAction({
      adminId: session.userId,
      adminEmail: session.email,
      action: "BLOG_POST_DELETED",
      targetType: "BLOG",
      targetId: id,
      details: `Suppression de l'article "${post.title}"`,
    });

    revalidatePath("/blog");
    revalidatePath(`/blog/${post.slug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/feed.xml");

    return NextResponse.json({ success: true, message: "Article supprimé." });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Erreur de suppression" },
      { status: 500 }
    );
  }
}
