import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifySessionToken, isStaff } from "@/lib/auth";
import { logAdminAction } from "@/lib/security";
import { getGeminiConfig } from "@/lib/google-blog-generator";
import {
  getSearchConsoleStatus,
  inspectUrlInSearchConsole,
  submitSitemapToSearchConsole,
  testSearchConsoleConnection,
} from "@/lib/google-search-console";
import { getSiteUrl } from "@/lib/blog-seo";

export async function GET(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  try {
    const [gemini, gsc] = await Promise.all([getGeminiConfig(), getSearchConsoleStatus()]);
    return NextResponse.json({ gemini, gsc });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Erreur lors de la lecture du statut Google SEO." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "test_connection") {
      const result = await testSearchConsoleConnection();
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    }

    if (action === "submit_sitemap") {
      const result = await submitSitemapToSearchConsole();
      if (result.ok) {
        await logAdminAction({
          adminId: session.userId,
          adminEmail: session.email,
          action: "GSC_SITEMAP_SUBMITTED",
          targetType: "BLOG",
          details: `Soumission sitemap ${result.sitemapUrl} vers Google Search Console (${result.siteUrl})`,
        });
      }
      return NextResponse.json(result, { status: result.ok ? 200 : 400 });
    }

    if (action === "inspect_url") {
      const postId = typeof body.postId === "string" ? body.postId.trim() : "";
      if (!postId) {
        return NextResponse.json({ error: "Identifiant d'article (postId) requis." }, { status: 400 });
      }

      const post = await db.blogPost.findUnique({ where: { id: postId } });
      if (!post) {
        return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
      }
      if (!post.isPublished) {
        return NextResponse.json(
          { error: "Publiez d'abord l'article avant d'inspecter son indexation sur Google." },
          { status: 400 }
        );
      }

      const articleUrl = `${getSiteUrl()}/blog/${post.slug}`;
      const inspection = await inspectUrlInSearchConsole(articleUrl);

      if (inspection.ok) {
        let indexStatus = "INSPECTED";
        if (inspection.verdict === "PASS") {
          indexStatus = "INDEXED";
        } else if (
          inspection.coverageState.toLowerCase().includes("discovered") ||
          inspection.coverageState.toLowerCase().includes("crawled") ||
          inspection.coverageState.toLowerCase().includes("détectée") ||
          inspection.coverageState.toLowerCase().includes("explorée")
        ) {
          indexStatus = "PENDING";
        } else if (inspection.verdict === "FAIL") {
          indexStatus = "NOT_INDEXED";
        }

        await db.blogPost.update({
          where: { id: post.id },
          data: {
            gscIndexStatus: indexStatus,
            gscLastInspectedAt: new Date(),
            gscLastResult: JSON.stringify({
              verdict: inspection.verdict,
              coverageState: inspection.coverageState,
              indexingState: inspection.indexingState,
              robotsTxtState: inspection.robotsTxtState,
              pageFetchState: inspection.pageFetchState,
              lastCrawlTime: inspection.lastCrawlTime,
              googleCanonical: inspection.googleCanonical,
              richResultsVerdict: inspection.richResultsVerdict,
              inspectionResultLink: inspection.inspectionResultLink,
            }),
          },
        });
      }

      return NextResponse.json(inspection, { status: inspection.ok ? 200 : 400 });
    }

    return NextResponse.json(
      { error: "Action invalide. Utilisez test_connection, submit_sitemap ou inspect_url." },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Erreur lors de l'appel à Google Search Console API." },
      { status: 500 }
    );
  }
}
