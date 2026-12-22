import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, isStaff } from "@/lib/auth";
import {
  detectImageMimeFromBytes,
  MAX_BLOG_IMAGE_BYTES,
  saveBlogImageBuffer,
} from "@/lib/blog-images";
import { slugify } from "@/lib/blog-seo";

export async function POST(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isStaff(session.role)) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const slugField = formData.get("slug");
    const titleField = formData.get("title");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "Veuillez sélectionner une image valide." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BLOG_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image trop lourde (max 20 Mo)." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detectedMime = detectImageMimeFromBytes(buffer);
    if (!detectedMime) {
      return NextResponse.json(
        { error: "Format non supporté. Utilisez JPG, PNG ou WebP." },
        { status: 400 }
      );
    }

    const rawSlug =
      (typeof slugField === "string" && slugField.trim()) ||
      (typeof titleField === "string" && titleField.trim()) ||
      file.name.replace(/\.[^.]+$/, "") ||
      "article-smmaroc";

    const resolvedSlug = slugify(rawSlug) || "article-smmaroc";
    const saved = await saveBlogImageBuffer(buffer, detectedMime, resolvedSlug);

    return NextResponse.json({
      success: true,
      coverImage: saved.publicPath,
      url: saved.publicPath,
      filename: saved.filename,
      byteSize: saved.byteSize,
      mimeType: saved.mimeType,
    });
  } catch (err: any) {
    console.error("[BLOG_IMAGE_UPLOAD_ERROR]", err);
    return NextResponse.json(
      { error: err?.message || "Erreur lors de l'envoi de l'image." },
      { status: 500 }
    );
  }
}
