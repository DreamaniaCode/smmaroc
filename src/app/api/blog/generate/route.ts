import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { verifySessionToken, isStaff } from "@/lib/auth";
import { logAdminAction } from "@/lib/security";
import { generateSeoBlogPost } from "@/lib/google-blog-generator";
import { notifySearchConsoleForPost } from "@/lib/google-search-console";
import { slugify } from "@/lib/blog-seo";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json(
      { error: "Accès refusé. Privilèges équipe requis pour générer un article." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!topic || topic.length < 4) {
      return NextResponse.json(
        { error: "Veuillez saisir un sujet précis (au moins 4 caractères)." },
        { status: 400 }
      );
    }

    const result = await generateSeoBlogPost({
      topic,
      focusKeyword: typeof body.focusKeyword === "string" ? body.focusKeyword : undefined,
      category: typeof body.category === "string" ? body.category : undefined,
      targetWords: body.targetWords ? Number(body.targetWords) : 1500,
      tone: typeof body.tone === "string" ? body.tone : undefined,
      extraInstructions:
        typeof body.extraInstructions === "string" ? body.extraInstructions : undefined,
      generateImage: Boolean(body.generateImage),
      useGoogleSearch: Boolean(body.useGoogleSearch),
      textModelOverride: typeof body.textModel === "string" ? body.textModel : undefined,
      imageModelOverride: typeof body.imageModel === "string" ? body.imageModel : undefined,
    });

    let savedPost: any = null;
    let gscResult: any = null;

    if (body.autoSave === true) {
      let finalSlug = slugify(result.article.slug || result.article.title) || `article-${Date.now()}`;
      const existing = await db.blogPost.findUnique({ where: { slug: finalSlug } });
      if (existing) {
        finalSlug = `${finalSlug}-${Date.now().toString().slice(-4)}`;
      }

      const isPublished = Boolean(body.isPublished);

      savedPost = await db.blogPost.create({
        data: {
          slug: finalSlug,
          title: result.article.title,
          excerpt: result.article.excerpt,
          content: result.article.contentMarkdown,
          coverImage: result.article.coverImage,
          coverImageAlt: result.article.coverImageAlt,
          category: result.article.category,
          tags: result.article.tags.join(", ") || null,
          authorName: session.name || "Équipe SMMaroc",
          isPublished,
          publishedAt: isPublished ? new Date() : null,
          seoTitle: result.article.seoTitle,
          seoDescription: result.article.seoDescription,
          focusKeyword: result.article.focusKeyword || null,
          secondaryKeywords: result.article.secondaryKeywords.join(", ") || null,
          readingTimeMin: result.seoAudit.readingTimeMin,
          wordCount: result.seoAudit.wordCount,
          faqJson: result.article.faq.length > 0 ? JSON.stringify(result.article.faq) : null,
          internalLinksJson:
            result.article.internalLinks.length > 0
              ? JSON.stringify(result.article.internalLinks)
              : null,
          externalLinksJson:
            result.article.externalLinks.length > 0
              ? JSON.stringify(result.article.externalLinks)
              : null,
          seoScore: result.seoAudit.score,
        },
      });

      await logAdminAction({
        adminId: session.userId,
        adminEmail: session.email,
        action: "BLOG_POST_AI_GENERATED",
        targetType: "BLOG",
        targetId: savedPost.id,
        details: `Génération IA Gemini (${result.textModelUsed}) : "${savedPost.title}" (score SEO ${result.seoAudit.score}/100, ${isPublished ? "Publié" : "Brouillon"})`,
      });

      revalidatePath("/blog");
      revalidatePath(`/blog/${savedPost.slug}`);
      revalidatePath("/sitemap.xml");
      revalidatePath("/feed.xml");

      if (isPublished && body.submitToGsc !== false) {
        gscResult = await notifySearchConsoleForPost(savedPost.id, savedPost.slug);
      }
    }

    return NextResponse.json({
      success: true,
      article: result.article,
      seoAudit: result.seoAudit,
      groundingSources: result.groundingSources,
      usedGrounding: result.usedGrounding,
      textModelUsed: result.textModelUsed,
      imageWarning: result.imageWarning,
      post: savedPost,
      gscResult,
    });
  } catch (err: any) {
    console.error("[BLOG_AI_GENERATE_ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Erreur lors de la génération de l'article avec Google Gemini API." },
      { status: 500 }
    );
  }
}
