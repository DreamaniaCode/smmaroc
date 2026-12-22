import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, isStaff } from "@/lib/auth";
import { generateBlogCoverImage } from "@/lib/google-blog-generator";
import { slugify } from "@/lib/blog-seo";

export const maxDuration = 240;

export async function POST(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const rawPrompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const slug = slugify(
      typeof body.slug === "string" && body.slug.trim() ? body.slug : title || "article-smmaroc"
    );

    const prompt =
      rawPrompt ||
      (title
        ? `Editorial photograph representing "${title}", modern social media marketing and digital growth aesthetic, clean warm workspace lighting, Morocco digital business vibe, no text, no watermark`
        : "");

    if (!prompt) {
      return NextResponse.json(
        { error: "Veuillez fournir un prompt ou un titre pour générer l'image." },
        { status: 400 }
      );
    }

    const result = await generateBlogCoverImage({
      prompt,
      slug,
      modelOverride: typeof body.model === "string" ? body.model : undefined,
    });

    return NextResponse.json({
      success: true,
      coverImage: result.coverImage,
      filename: result.filename,
      modelUsed: result.modelUsed,
    });
  } catch (err: any) {
    console.error("[BLOG_AI_IMAGE_ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Erreur lors de la génération de l'image avec Gemini." },
      { status: 500 }
    );
  }
}
