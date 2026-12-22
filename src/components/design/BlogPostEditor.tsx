"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Eye,
  Edit3,
  Image as ImageIcon,
  Sparkles,
  Globe,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Plus,
  Trash2,
  Loader2,
  SearchCheck,
  ExternalLink,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Info,
  Upload,
  X,
} from "lucide-react";
import {
  analyzeBlogSeo,
  BlogFaqItem,
  getSiteUrl,
  parseFaqJson,
  slugify,
} from "@/lib/blog-seo";
import { MarkdownRenderer } from "./MarkdownRenderer";

export interface BlogPostData {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string | null;
  coverImageAlt?: string | null;
  category: string;
  tags: string | string[] | null;
  isPublished: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  focusKeyword?: string | null;
  secondaryKeywords?: string | null;
  faqJson?: string | null;
  gscSubmittedAt?: string | null;
  gscIndexStatus?: string | null;
  gscLastInspectedAt?: string | null;
  gscLastResult?: string | null;
}

interface BlogPostEditorProps {
  initialData?: BlogPostData;
  isEdit?: boolean;
  openAiByDefault?: boolean;
}

export function BlogPostEditor({
  initialData,
  isEdit,
  openAiByDefault,
}: BlogPostEditorProps) {
  const router = useRouter();
  const siteUrl = getSiteUrl();

  const getInitialTags = () => {
    if (!initialData?.tags) return "SMM, Maroc, Réseaux Sociaux";
    if (Array.isArray(initialData.tags)) return initialData.tags.join(", ");
    return initialData.tags;
  };

  const [form, setForm] = useState({
    title: initialData?.title || "",
    slug: initialData?.slug || "",
    excerpt: initialData?.excerpt || "",
    content: initialData?.content || "",
    coverImage: initialData?.coverImage || "",
    coverImageAlt: initialData?.coverImageAlt || "",
    category: initialData?.category || "Guides",
    isPublished: initialData?.isPublished ?? true,
    seoTitle: initialData?.seoTitle || "",
    seoDescription: initialData?.seoDescription || "",
    focusKeyword: initialData?.focusKeyword || "",
    secondaryKeywords: initialData?.secondaryKeywords || "",
  });

  const [tagsInput, setTagsInput] = useState(getInitialTags());
  const [faqItems, setFaqItems] = useState<BlogFaqItem[]>(() =>
    parseFaqJson(initialData?.faqJson)
  );
  const [editorMode, setEditorMode] = useState<"edit" | "preview">("edit");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [autoSlug, setAutoSlug] = useState(!isEdit);

  // Google AI Generator state
  const [showAiPanel, setShowAiPanel] = useState(Boolean(openAiByDefault || !isEdit));
  const [aiStatus, setAiStatus] = useState<{
    geminiConfigured: boolean;
    gscConfigured: boolean;
    gscSiteUrl: string;
    textModel: string;
    imageModel: string;
  } | null>(null);
  const [aiTopic, setAiTopic] = useState("");
  const [aiKeyword, setAiKeyword] = useState("");
  const [aiCategory, setAiCategory] = useState("Guides");
  const [aiWords, setAiWords] = useState(1800);
  const [aiTone, setAiTone] = useState("Expert, pédagogique et orienté action (marché Maroc)");
  const [aiExtra, setAiExtra] = useState("");
  const [aiGenImage, setAiGenImage] = useState(false);
  const [aiUseSearch, setAiUseSearch] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [imagePrompt, setImagePrompt] = useState("");
  const [generatingImage, setGeneratingImage] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const [groundingSources, setGroundingSources] = useState<Array<{ title: string; url: string }>>([]);
  const [warning, setWarning] = useState("");

  // GSC state
  const [gscStatus, setGscStatus] = useState(initialData?.gscIndexStatus || "");
  const [gscSubmittedAt, setGscSubmittedAt] = useState(initialData?.gscSubmittedAt || "");
  const [gscInspectedAt, setGscInspectedAt] = useState(initialData?.gscLastInspectedAt || "");
  const [gscDetails, setGscDetails] = useState<string>("");
  const [gscBusy, setGscBusy] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/blog/gsc")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setAiStatus({
          geminiConfigured: Boolean(data.gemini?.configured),
          gscConfigured: Boolean(data.gsc?.configured),
          gscSiteUrl: data.gsc?.siteUrl || `${siteUrl}/`,
          textModel: data.gemini?.textModel || "gemini-4-hydrogen",
          imageModel: data.gemini?.imageModel || "gemini-nano-banana-2.1",
        });
      })
      .catch(() => {});
  }, [siteUrl]);

  const seoAudit = useMemo(
    () =>
      analyzeBlogSeo({
        title: form.title,
        slug: form.slug,
        seoTitle: form.seoTitle,
        seoDescription: form.seoDescription,
        content: form.content,
        focusKeyword: form.focusKeyword,
        coverImage: form.coverImage,
        coverImageAlt: form.coverImageAlt,
        faq: faqItems,
        siteUrl,
      }),
    [form, faqItems, siteUrl]
  );

  const handleTitleChange = (val: string) => {
    setForm((prev) => ({
      ...prev,
      title: val,
      slug: autoSlug ? slugify(val) : prev.slug,
      seoTitle: prev.seoTitle || val,
    }));
  };

  const handleGenerateArticle = async () => {
    if (!aiTopic.trim()) {
      setError("Veuillez indiquer le sujet de l'article à générer.");
      return;
    }

    setAiGenerating(true);
    setError("");
    setWarning("");
    setSuccess("");
    setGroundingSources([]);

    try {
      const res = await fetch("/api/blog/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: aiTopic.trim(),
          focusKeyword: aiKeyword.trim() || undefined,
          category: aiCategory,
          targetWords: aiWords,
          tone: aiTone,
          extraInstructions: aiExtra.trim() || undefined,
          generateImage: aiGenImage,
          useGoogleSearch: aiUseSearch,
          autoSave: false,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur lors de la génération IA.");

      const a = data.article;
      setForm((prev) => ({
        ...prev,
        title: a.title || prev.title,
        slug: a.slug || slugify(a.title),
        excerpt: a.excerpt || prev.excerpt,
        content: a.contentMarkdown || prev.content,
        coverImage: a.coverImage || prev.coverImage,
        coverImageAlt: a.coverImageAlt || prev.coverImageAlt,
        category: a.category || prev.category,
        seoTitle: a.seoTitle || a.title,
        seoDescription: a.seoDescription || a.excerpt,
        focusKeyword: a.focusKeyword || aiKeyword,
        secondaryKeywords: Array.isArray(a.secondaryKeywords)
          ? a.secondaryKeywords.join(", ")
          : prev.secondaryKeywords,
      }));
      setAutoSlug(false);
      if (Array.isArray(a.tags) && a.tags.length > 0) {
        setTagsInput(a.tags.join(", "));
      }
      if (Array.isArray(a.faq)) {
        setFaqItems(a.faq);
      }
      if (a.coverImagePrompt) {
        setImagePrompt(a.coverImagePrompt);
      }
      if (Array.isArray(data.groundingSources)) {
        setGroundingSources(data.groundingSources);
      }
      if (data.imageWarning) {
        setWarning(data.imageWarning);
      }

      setSuccess(
        `Article SEO généré avec ${data.textModelUsed} (score SEO : ${data.seoAudit?.score ?? seoAudit.score}/100). Relisez et cliquez sur « Publier l'article ».`
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAiGenerating(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  };

  const optimizeImageForSeo = async (file: File): Promise<File> => {
    const shouldCheck = file.size > 2.5 * 1024 * 1024;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Impossible de lire l'image."));
        el.src = url;
      });

      const maxDim = 1920;
      const needsResize = img.naturalWidth > maxDim || img.naturalHeight > maxDim;
      if (!shouldCheck && !needsResize) {
        return file;
      }

      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, width, height);

      const exportBlob = (type: string, quality: number) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

      const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
      let bestBlob: Blob | null = null;
      const targetMax = 3.5 * 1024 * 1024;

      for (const quality of [0.86, 0.78, 0.68]) {
        const candidate = (await exportBlob("image/webp", quality)) || (await exportBlob("image/jpeg", quality));
        if (!candidate) continue;
        bestBlob = candidate;
        if (candidate.size <= targetMax) break;
      }

      if (bestBlob && bestBlob.size > 0 && (bestBlob.size < file.size || needsResize)) {
        const ext = bestBlob.type === "image/webp" ? ".webp" : ".jpg";
        return new File([bestBlob], `${baseName}${ext}`, { type: bestBlob.type });
      }
      return file;
    } catch {
      return file;
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const uploadImageFile = async (file: File) => {
    if (file.size > 20 * 1024 * 1024) {
      throw new Error("Image trop lourde (max 20 Mo).");
    }
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (file.type && !allowed.includes(file.type.toLowerCase())) {
      throw new Error("Format non supporté. Utilisez JPG, PNG ou WebP.");
    }

    const originalSize = file.size;
    const preparedFile = await optimizeImageForSeo(file);
    const wasOptimized = preparedFile.size < originalSize;

    const body = new FormData();
    body.append("file", preparedFile);
    if (form.slug) body.append("slug", form.slug);
    if (form.title) body.append("title", form.title);

    const res = await fetch("/api/blog/upload-image", {
      method: "POST",
      body,
    });
    if (res.status === 413) {
      throw new Error("Fichier trop volumineux pour le serveur hébergeur. Essayez une image moins lourde.");
    }
    const data = await res.json();
    if (!res.ok || !data.url) {
      throw new Error(data.error || "Erreur lors de l'envoi de l'image.");
    }
    return {
      ...(data as { url: string; coverImage: string; filename: string }),
      optimizationNote: wasOptimized
        ? ` (optimisée SEO : ${formatFileSize(originalSize)} → ${formatFileSize(preparedFile.size)})`
        : "",
    };
  };

  const handleCoverFileSelected = async (file?: File | null) => {
    if (!file) return;
    setUploadingCover(true);
    setError("");
    setWarning("");
    try {
      const data = await uploadImageFile(file);
      setForm((prev) => ({
        ...prev,
        coverImage: data.coverImage,
        coverImageAlt: prev.coverImageAlt || (prev.title ? `${prev.title} — SMMaroc` : ""),
      }));
      setSuccess(`Photo de couverture importée avec succès${data.optimizationNote} : ${data.coverImage}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  };

  const handleInlineFileSelected = async (file?: File | null) => {
    if (!file) return;
    setUploadingInline(true);
    setError("");
    try {
      const data = await uploadImageFile(file);
      const snippet = `\n![Illustration](${data.url})\n`;
      setForm((prev) => ({
        ...prev,
        content: prev.content ? `${prev.content.trimEnd()}\n${snippet}` : snippet.trim(),
      }));
      setEditorMode("edit");
      setSuccess(`Image insérée dans l'article Markdown${data.optimizationNote} : ${data.url}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploadingInline(false);
      if (inlineInputRef.current) inlineInputRef.current.value = "";
    }
  };

  const handleGenerateImage = async () => {
    setGeneratingImage(true);
    setError("");
    setWarning("");
    try {
      const res = await fetch("/api/blog/generate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: imagePrompt.trim() || undefined,
          title: form.title || aiTopic,
          slug: form.slug || slugify(form.title || aiTopic || "article"),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Impossible de générer l'image.");

      setForm((prev) => ({
        ...prev,
        coverImage: data.coverImage,
        coverImageAlt: prev.coverImageAlt || `${prev.title} — Guide SMMaroc`,
      }));
      setSuccess(`Photo de couverture IA générée (${data.modelUsed}) : ${data.coverImage}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleGscAction = async (action: "submit_sitemap" | "inspect_url") => {
    setGscBusy(action);
    setError("");
    setSuccess("");
    setGscDetails("");

    try {
      const res = await fetch("/api/blog/gsc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "inspect_url" ? { action, postId: initialData?.id } : { action }
        ),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || data.message || "Erreur Google Search Console.");
      }

      if (action === "submit_sitemap") {
        setGscSubmittedAt(data.submittedAt || new Date().toISOString());
        setGscStatus("SUBMITTED");
        setSuccess(`Sitemap soumis avec succès à Google Search Console (${data.sitemapUrl}).`);
      } else {
        setGscInspectedAt(new Date().toISOString());
        setGscStatus(data.verdict === "PASS" ? "INDEXED" : data.verdict);
        setGscDetails(
          `Verdict : ${data.verdict} • État : ${data.coverageState}${
            data.lastCrawlTime
              ? ` • Dernier crawl : ${new Date(data.lastCrawlTime).toLocaleDateString("fr-FR")}`
              : ""
          }`
        );
        setSuccess("Inspection Google Search Console effectuée.");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGscBusy(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");

    if (!form.title.trim() || !form.slug.trim() || !form.content.trim()) {
      setError("Le titre, le slug et le contenu sont obligatoires.");
      setSubmitting(false);
      return;
    }

    const cleanedFaq = faqItems
      .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }))
      .filter((f) => f.question && f.answer);

    try {
      const url = isEdit ? `/api/blog/${initialData?.id}` : "/api/blog";
      const method = isEdit ? "PATCH" : "POST";

      const payload = {
        ...form,
        tags: tagsInput,
        faqJson: cleanedFaq.length > 0 ? JSON.stringify(cleanedFaq) : null,
        submitToGsc: form.isPublished,
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur lors de l'enregistrement");

      const gscNote =
        data.gscSubmission?.ok === true ? " Sitemap soumis à Google Search Console !" : "";

      setSuccess(
        (isEdit ? "Article mis à jour avec succès !" : "Article créé avec succès !") + gscNote
      );
      setTimeout(() => {
        router.push("/admin/blog");
      }, 900);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const scoreBadgeClass =
    seoAudit.score >= 85
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : seoAudit.score >= 65
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-red-50 text-red-700 border-red-200";

  const previewTitle = form.seoTitle || form.title || "Titre SEO de votre article | SMMaroc";
  const previewDesc =
    form.seoDescription ||
    form.excerpt ||
    "Votre méta-description optimisée pour Google s'affichera ici (140 à 160 caractères recommandés).";

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-6xl">
      {/* Top Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/blog"
            className="p-2 border border-border rounded-lg hover:bg-card text-muted-foreground hover:text-ink transition-colors"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-ink">
              {isEdit ? "Modifier l'article" : "Rédiger un nouvel article SEO"}
            </h1>
            <p className="text-xs text-muted-foreground">
              Éditeur Markdown, générateur Google Gemini IA, photo Nano Banana &amp; Search Console
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold px-3 py-1.5 border border-border rounded-lg bg-card">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              className="rounded text-coral focus:ring-coral"
            />
            {form.isPublished ? "Publier & soumettre GSC" : "Enregistrer en brouillon"}
          </label>

          <button
            type="submit"
            disabled={submitting || aiGenerating}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-coral hover:bg-coral-dark rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            <Save size={16} />
            {submitting ? "Enregistrement..." : isEdit ? "Mettre à jour" : "Publier l'article"}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertTriangle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {warning && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex items-center gap-2">
          <Info size={18} className="shrink-0" />
          <span>{warning}</span>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Google Gemini AI Generator Panel */}
      <div className="rounded-2xl border border-coral/30 bg-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAiPanel((prev) => !prev)}
          className="w-full flex items-center justify-between px-5 py-4 bg-coral-tint/40 hover:bg-coral-tint/60 transition-colors text-left"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles size={18} className="text-coral" />
            <div>
              <p className="text-sm font-bold text-ink">
                Générateur d&apos;article SEO Google Gemini IA
              </p>
              <p className="text-[11px] text-ink-soft">
                Google Search Grounding + liens internes vérifiés + liens externes + FAQ structurée + photo 16:9 Nano Banana
              </p>
            </div>
          </div>
          {showAiPanel ? <ChevronUp size={18} className="text-ink-soft" /> : <ChevronDown size={18} className="text-ink-soft" />}
        </button>

        {showAiPanel && (
          <div className="p-5 space-y-4 border-t border-coral/20">
            {aiStatus && !aiStatus.geminiConfigured && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-3">
                <span>
                  Clé API Google Gemini non configurée. Ajoutez <code>GEMINI_API_KEY</code> pour activer la génération IA.
                </span>
                <Link
                  href="/settings"
                  className="font-bold underline shrink-0 hover:text-coral"
                >
                  Ouvrir Réglages
                </Link>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-ink mb-1">
                  Sujet de l&apos;article *
                </label>
                <input
                  type="text"
                  placeholder="Ex: Comment percer sur TikTok au Maroc en 2026 et vendre grâce aux lives"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border px-3 text-sm bg-background"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Mot-clé principal (optionnel)
                </label>
                <input
                  type="text"
                  placeholder="Ex: percer sur tiktok maroc"
                  value={aiKeyword}
                  onChange={(e) => setAiKeyword(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border px-3 text-xs bg-background"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Catégorie</label>
                  <select
                    value={aiCategory}
                    onChange={(e) => setAiCategory(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border px-2.5 text-xs bg-background"
                  >
                    <option value="Guides">Guides</option>
                    <option value="Instagram">Instagram</option>
                    <option value="TikTok">TikTok</option>
                    <option value="YouTube">YouTube</option>
                    <option value="Facebook">Facebook</option>
                    <option value="Stratégie">Stratégie</option>
                    <option value="E-commerce">E-commerce</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Longueur</label>
                  <select
                    value={aiWords}
                    onChange={(e) => setAiWords(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border px-2.5 text-xs bg-background"
                  >
                    <option value={1500}>~1 500 mots</option>
                    <option value={1800}>~1 800 mots (Recommandé SEO)</option>
                    <option value={2200}>~2 200 mots (Guide pilier)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Ton rédactionnel</label>
                <input
                  type="text"
                  value={aiTone}
                  onChange={(e) => setAiTone(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border px-3 text-xs bg-background"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Instructions supplémentaires (optionnel)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Inclure un tableau comparatif Reels vs TikTok"
                  value={aiExtra}
                  onChange={(e) => setAiExtra(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border px-3 text-xs bg-background"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiGenImage}
                    onChange={(e) => setAiGenImage(e.target.checked)}
                    className="rounded text-coral focus:ring-coral"
                  />
                  Générer la photo IA (Nano Banana — facturé)
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiUseSearch}
                    onChange={(e) => setAiUseSearch(e.target.checked)}
                    className="rounded text-coral focus:ring-coral"
                  />
                  Recherche Google en direct (compte facturé)
                </label>
              </div>

              <button
                type="button"
                onClick={handleGenerateArticle}
                disabled={aiGenerating || !aiTopic.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-coral hover:bg-coral-dark text-white text-xs font-semibold transition disabled:opacity-50"
              >
                {aiGenerating ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Génération SEO en cours...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    Générer avec Google Gemini IA
                  </>
                )}
              </button>
            </div>

            {groundingSources.length > 0 && (
              <div className="pt-2 border-t border-border text-[11px] text-muted-foreground">
                <p className="font-semibold text-ink mb-1">
                  Sources Google Search vérifiées ({groundingSources.length}) :
                </p>
                <div className="flex flex-wrap gap-2">
                  {groundingSources.slice(0, 6).map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-ivory-deep border border-border hover:text-coral"
                    >
                      <span className="truncate max-w-[180px]">{src.title}</span>
                      <ExternalLink size={10} />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Form Layout */}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left: Content & FAQ Editor */}
        <div className="space-y-5 min-w-0">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink">Titre de l&apos;article (H1) *</label>
              <input
                type="text"
                required
                placeholder="Ex: Comment booster sa visibilité Instagram au Maroc en 2026 ?"
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                className="mt-1 h-12 w-full text-base font-bold rounded-lg border border-border px-3 bg-background"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-ink">Slug d&apos;URL *</label>
                <button
                  type="button"
                  onClick={() => setAutoSlug(!autoSlug)}
                  className="text-[11px] text-coral hover:underline"
                >
                  {autoSlug ? "Personnaliser le slug" : "Génération automatique"}
                </button>
              </div>
              <div className="mt-1 flex items-center rounded-lg border border-border bg-background px-3">
                <span className="text-xs text-muted-foreground font-mono">/blog/</span>
                <input
                  type="text"
                  required
                  value={form.slug}
                  disabled={autoSlug}
                  onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
                  className="h-10 w-full bg-transparent text-xs font-mono font-semibold focus:outline-none border-0"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">Extrait résumé (Chapô)</label>
              <textarea
                rows={2}
                placeholder="Court résumé de 1 à 2 phrases affiché dans les cartes du blog..."
                value={form.excerpt}
                onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                className="mt-1 w-full rounded-lg border border-border p-3 text-xs bg-background"
              />
            </div>
          </div>

          {/* Content & Markdown Editor */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-ivory-deep px-4 py-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setEditorMode("edit")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    editorMode === "edit"
                      ? "bg-card text-ink border border-border"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  <Edit3 size={13} />
                  Éditeur Markdown
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode("preview")}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    editorMode === "preview"
                      ? "bg-card text-ink border border-border"
                      : "text-muted-foreground hover:text-ink"
                  }`}
                >
                  <Eye size={13} />
                  Aperçu rendu
                </button>
              </div>

              <div className="flex items-center gap-3">
                <input
                  ref={inlineInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleInlineFileSelected(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => inlineInputRef.current?.click()}
                  disabled={uploadingInline}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-card hover:bg-secondary text-xs font-semibold text-ink transition-colors disabled:opacity-50"
                >
                  {uploadingInline ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Upload size={12} />
                  )}
                  Insérer image
                </button>

                <span className="text-[11px] text-muted-foreground hidden sm:inline">
                  {seoAudit.wordCount} mots • ~{seoAudit.readingTimeMin} min • {seoAudit.internalLinksCount} liens internes • {seoAudit.externalLinksCount} externes
                </span>
              </div>
            </div>

            <div className="p-4">
              {editorMode === "edit" ? (
                <textarea
                  rows={18}
                  required
                  placeholder="Rédigez en Markdown : titres ## H2, ### H3, listes, tableaux GFM, liens [ancre](/catalogue) et sources externes [Source](https://...)"
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  className="w-full font-mono text-sm leading-relaxed p-3 rounded-lg border border-border bg-background focus:ring-1 focus:ring-coral"
                />
              ) : (
                <div className="min-h-[380px] p-4 bg-background rounded-lg border border-border">
                  {form.content ? (
                    <MarkdownRenderer content={form.content} />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      L&apos;aperçu Markdown apparaîtra ici dès que vous saisirez du contenu.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Structured FAQ Editor */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HelpCircle size={17} className="text-coral" />
                <div>
                  <h3 className="text-sm font-bold text-ink">
                    FAQ structurée (schema.org FAQPage)
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Affichée en bas d&apos;article et injectée en JSON-LD pour Google Search Console
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFaqItems((prev) => [...prev, { question: "", answer: "" }])}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-ivory-deep hover:bg-secondary text-xs font-semibold text-ink"
              >
                <Plus size={13} /> Ajouter Q/R
              </button>
            </div>

            {faqItems.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-3">
                Aucune question ajoutée. Utilisez le générateur Gemini IA ou cliquez sur &quot;Ajouter Q/R&quot;.
              </p>
            ) : (
              <div className="space-y-3">
                {faqItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-border bg-background space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <input
                        type="text"
                        placeholder={`Question ${idx + 1}...`}
                        value={item.question}
                        onChange={(e) => {
                          const next = [...faqItems];
                          next[idx] = { ...next[idx], question: e.target.value };
                          setFaqItems(next);
                        }}
                        className="h-9 flex-1 rounded-lg border border-border px-3 text-xs font-semibold bg-card"
                      />
                      <button
                        type="button"
                        onClick={() => setFaqItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 rounded-lg text-destructive/70 hover:text-destructive hover:bg-destructive/10"
                        title="Supprimer cette question"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Réponse claire et concise..."
                      value={item.answer}
                      onChange={(e) => {
                        const next = [...faqItems];
                        next[idx] = { ...next[idx], answer: e.target.value };
                        setFaqItems(next);
                      }}
                      className="w-full rounded-lg border border-border p-2.5 text-xs bg-card"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Sidebar (SEO Auditor, SERP, Image IA, GSC) */}
        <div className="space-y-4">
          {/* SEO Pro Score & Checklist */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <Globe size={15} className="text-coral" />
                Audit SEO Pro
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${scoreBadgeClass}`}
              >
                {seoAudit.score}/100 ({seoAudit.grade})
              </span>
            </div>

            {/* SERP Preview */}
            <div className="rounded-xl border border-border bg-white p-3 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Aperçu Google (SERP)
              </p>
              <p className="text-[11px] text-emerald-700 truncate">
                {siteUrl}/blog/{form.slug || "votre-slug-seo"}
              </p>
              <p className="text-sm font-semibold text-blue-700 leading-snug line-clamp-1">
                {previewTitle}
              </p>
              <p className="text-xs text-slate-600 leading-snug line-clamp-2">{previewDesc}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">Mot-clé principal</label>
              <input
                type="text"
                placeholder="Ex: acheter followers maroc"
                value={form.focusKeyword}
                onChange={(e) => setForm({ ...form, focusKeyword: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-border px-3 text-xs bg-background"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-ink">Titre SEO</label>
                <span className="text-[10px] text-muted-foreground">
                  {form.seoTitle.length}/60
                </span>
              </div>
              <input
                type="text"
                placeholder="Titre affiché dans Google (45–60 car.)"
                value={form.seoTitle}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-border px-3 text-xs bg-background"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-ink">Méta-description</label>
                <span className="text-[10px] text-muted-foreground">
                  {form.seoDescription.length}/160
                </span>
              </div>
              <textarea
                rows={3}
                placeholder="Description pour Google (135–160 car.)"
                value={form.seoDescription}
                onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                className="mt-1 w-full rounded-lg border border-border p-2.5 text-xs bg-background"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Mots-clés secondaires (virgules)
              </label>
              <input
                type="text"
                placeholder="reels maroc, algorithme instagram..."
                value={form.secondaryKeywords}
                onChange={(e) => setForm({ ...form, secondaryKeywords: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-border px-3 text-xs bg-background"
              />
            </div>

            {/* Checklist */}
            <div className="pt-2 border-t border-border space-y-1.5">
              {seoAudit.checks.map((c) => (
                <div key={c.id} className="flex items-start gap-2 text-[11px]">
                  <span
                    className={`mt-1 h-2 w-2 rounded-full shrink-0 ${
                      c.status === "pass"
                        ? "bg-emerald-500"
                        : c.status === "warn"
                          ? "bg-amber-500"
                          : "bg-red-500"
                    }`}
                  />
                  <div>
                    <span className="font-semibold text-ink">{c.label} : </span>
                    <span className="text-muted-foreground">{c.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Publication & Cover Image Card */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
              <ImageIcon size={15} className="text-coral" />
              Publication &amp; Image de couverture
            </h3>

            <div>
              <label className="block text-xs font-semibold text-ink">Catégorie</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-border px-3 text-xs bg-background"
              >
                <option value="Guides">Guides</option>
                <option value="Instagram">Instagram</option>
                <option value="TikTok">TikTok</option>
                <option value="YouTube">YouTube</option>
                <option value="Facebook">Facebook</option>
                <option value="Stratégie">Stratégie</option>
                <option value="E-commerce">E-commerce</option>
              </select>
            </div>

            {/* Direct Upload Zone */}
            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Uploader une photo (JPG, PNG, WebP — jusqu&apos;à 20 Mo)
              </label>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleCoverFileSelected(e.target.files?.[0])}
              />
              <div
                onClick={() => coverInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  void handleCoverFileSelected(e.dataTransfer.files?.[0]);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    coverInputRef.current?.click();
                  }
                }}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
                  dragActive
                    ? "border-coral bg-coral-tint/60"
                    : "border-border bg-background hover:border-coral/60 hover:bg-ivory-deep/50"
                }`}
              >
                {uploadingCover ? (
                  <div className="flex flex-col items-center gap-1.5 text-coral py-1">
                    <Loader2 size={20} className="animate-spin" />
                    <span className="text-xs font-semibold">Envoi de l&apos;image en cours...</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1 py-1">
                    <Upload size={20} className="text-coral" />
                    <span className="text-xs font-semibold text-ink">
                      Cliquez ou glissez une image ici
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Optimisée automatiquement en WebP pour le SEO
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Ou URL de l&apos;image de couverture
              </label>
              <input
                type="text"
                placeholder="/blog-images/... ou https://..."
                value={form.coverImage}
                onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-border px-3 text-xs bg-background font-mono"
              />
              {form.coverImage && (
                <div className="mt-2 rounded-lg border border-border overflow-hidden h-36 relative bg-ivory-deep group">
                  <Image
                    src={form.coverImage}
                    alt={form.coverImageAlt || "Aperçu couverture"}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, coverImage: "" }))}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors"
                    title="Retirer l'image"
                    aria-label="Retirer l'image de couverture"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Texte alternatif (alt SEO)
              </label>
              <input
                type="text"
                placeholder="Description concise incluant le mot-clé"
                value={form.coverImageAlt}
                onChange={(e) => setForm({ ...form, coverImageAlt: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-border px-3 text-xs bg-background"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-border">
              <label className="block text-xs font-semibold text-ink">
                Option IA — Nano Banana 16:9 (compte facturé)
              </label>
              <textarea
                rows={2}
                placeholder="Prompt pour générer via IA (si facturation active)..."
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                className="w-full rounded-lg border border-border p-2.5 text-xs bg-background"
              />
              <button
                type="button"
                onClick={handleGenerateImage}
                disabled={generatingImage || (!imagePrompt.trim() && !form.title.trim() && !aiTopic.trim())}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-coral/30 bg-coral-tint/50 hover:bg-coral-tint text-coral-dark text-xs font-semibold transition disabled:opacity-50"
              >
                {generatingImage ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Génération photo IA...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    {form.coverImage ? "Régénérer Photo IA" : "Générer Photo IA"}
                  </>
                )}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Tags (séparés par virgules)
              </label>
              <input
                type="text"
                placeholder="instagram, maroc, reels, ecommerce"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-border px-3 text-xs bg-background"
              />
            </div>
          </div>

          {/* Google Search Console Card */}
          {isEdit && initialData?.id && (
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <SearchCheck size={15} className="text-info" />
                Google Search Console
              </h3>

              <div className="text-xs space-y-1 text-muted-foreground">
                <p>
                  Statut :{" "}
                  <strong className="text-ink">
                    {gscStatus || "Non encore soumis"}
                  </strong>
                </p>
                {gscSubmittedAt && (
                  <p>
                    Sitemap soumis le{" "}
                    {new Date(gscSubmittedAt).toLocaleString("fr-FR")}
                  </p>
                )}
                {gscInspectedAt && (
                  <p>
                    Dernière inspection le{" "}
                    {new Date(gscInspectedAt).toLocaleString("fr-FR")}
                  </p>
                )}
                {gscDetails && (
                  <p className="pt-1 text-[11px] text-ink bg-ivory-deep rounded-lg p-2 border border-border">
                    {gscDetails}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleGscAction("submit_sitemap")}
                  disabled={gscBusy !== null || !form.isPublished}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border bg-ivory-deep hover:bg-secondary text-xs font-semibold text-ink disabled:opacity-50"
                >
                  {gscBusy === "submit_sitemap" ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <RefreshCw size={13} />
                  )}
                  Soumettre Sitemap GSC
                </button>

                <button
                  type="button"
                  onClick={() => handleGscAction("inspect_url")}
                  disabled={gscBusy !== null || !form.isPublished}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-info/30 bg-info-tint/60 hover:bg-info-tint text-xs font-semibold text-info disabled:opacity-50"
                >
                  {gscBusy === "inspect_url" ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <SearchCheck size={13} />
                  )}
                  Inspecter l&apos;indexation URL
                </button>

                {form.isPublished && form.slug && (
                  <a
                    href={`https://search.google.com/search-console?resource_id=${encodeURIComponent(
                      aiStatus?.gscSiteUrl || `${siteUrl}/`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground hover:text-coral pt-1"
                  >
                    Ouvrir Search Console <ExternalLink size={11} />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
