import { GoogleGenAI } from "@google/genai";
import { db, ensureBlogTables, prisma } from "./db";
import {
  analyzeBlogSeo,
  BlogFaqItem,
  BlogLinkItem,
  computeWordCount,
  extractLinksFromMarkdown,
  getSiteUrl,
  SeoAuditResult,
  slugify,
} from "./blog-seo";
import { saveGeneratedBlogImage } from "./blog-images";

export const VALID_TEXT_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-4-neon",
] as const;
export const FREE_TIER_TEXT_FALLBACKS = [
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
] as const;
export const VALID_IMAGE_MODELS = [
  "gemini-nano-banana-2.1",
  "gemini-nano-banana-3",
  "gemini-3.1-flash-lite-image",
] as const;

export const DEFAULT_TEXT_MODEL = "gemini-4-hydrogen";
export const DEFAULT_IMAGE_MODEL = "gemini-nano-banana-2.1";

const VERIFIED_EXTERNAL_SOURCES_BY_CATEGORY: Record<string, BlogLinkItem[]> = {
  Instagram: [
    {
      anchor: "Centre d'aide officiel Instagram",
      url: "https://help.instagram.com/",
      source: "help.instagram.com",
    },
    {
      anchor: "Instagram for Business",
      url: "https://business.instagram.com/",
      source: "business.instagram.com",
    },
    {
      anchor: "DataReportal — Statistiques digitales au Maroc",
      url: "https://datareportal.com/",
      source: "datareportal.com",
    },
  ],
  TikTok: [
    {
      anchor: "Centre d'aide officiel TikTok",
      url: "https://support.tiktok.com/",
      source: "support.tiktok.com",
    },
    {
      anchor: "TikTok for Business",
      url: "https://www.tiktok.com/business/",
      source: "tiktok.com",
    },
    {
      anchor: "DataReportal — Tendances social media Maroc",
      url: "https://datareportal.com/",
      source: "datareportal.com",
    },
  ],
  YouTube: [
    {
      anchor: "Centre d'aide YouTube & monétisation",
      url: "https://support.google.com/youtube/",
      source: "support.google.com",
    },
    {
      anchor: "Portail YouTube Creators",
      url: "https://www.youtube.com/creators/",
      source: "youtube.com",
    },
    {
      anchor: "Documentation Google Search Central",
      url: "https://developers.google.com/search/docs",
      source: "developers.google.com",
    },
  ],
  Facebook: [
    {
      anchor: "Centre d'aide Meta Business",
      url: "https://www.facebook.com/business/help",
      source: "facebook.com",
    },
    {
      anchor: "DataReportal — Chiffres réseaux sociaux Maroc",
      url: "https://datareportal.com/",
      source: "datareportal.com",
    },
    {
      anchor: "Office des Changes du Maroc — Dotation e-commerce",
      url: "https://www.oc.gov.ma/",
      source: "oc.gov.ma",
    },
  ],
  "E-commerce": [
    {
      anchor: "Office des Changes du Maroc — Dotation e-commerce",
      url: "https://www.oc.gov.ma/",
      source: "oc.gov.ma",
    },
    {
      anchor: "Centre d'aide Meta Business",
      url: "https://www.facebook.com/business/help",
      source: "facebook.com",
    },
    {
      anchor: "DataReportal — E-commerce & digital au Maroc",
      url: "https://datareportal.com/",
      source: "datareportal.com",
    },
  ],
  Stratégie: [
    {
      anchor: "Documentation Google Search Central",
      url: "https://developers.google.com/search/docs",
      source: "developers.google.com",
    },
    {
      anchor: "DataReportal — Statistiques digitales au Maroc",
      url: "https://datareportal.com/",
      source: "datareportal.com",
    },
    {
      anchor: "Office des Changes du Maroc — Réglementation e-commerce",
      url: "https://www.oc.gov.ma/",
      source: "oc.gov.ma",
    },
  ],
  Guides: [
    {
      anchor: "Documentation Google Search Central",
      url: "https://developers.google.com/search/docs",
      source: "developers.google.com",
    },
    {
      anchor: "DataReportal — Statistiques digitales au Maroc",
      url: "https://datareportal.com/",
      source: "datareportal.com",
    },
    {
      anchor: "Office des Changes du Maroc — Réglementation e-commerce",
      url: "https://www.oc.gov.ma/",
      source: "oc.gov.ma",
    },
  ],
};

function sanitizeInternalLinks(markdown: string, validPaths: Set<string>): string {
  return markdown.replace(
    /(?<!!)\[([^\]]+)\]\((\/[^)\s]*)\)/g,
    (full, anchor: string, linkPath: string) => {
      const cleanPath = linkPath.split("#")[0].split("?")[0].replace(/\/$/, "") || "/";
      if (validPaths.has(cleanPath)) return full;
      return `[${anchor}](/catalogue)`;
    }
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorStatus(err: any): number | undefined {
  const raw = err?.status ?? err?.code ?? err?.response?.status;
  const num = Number(raw);
  return Number.isFinite(num) ? num : undefined;
}

function isAuthError(err: any): boolean {
  const status = getErrorStatus(err);
  const msg = String(err?.message || "");
  return (
    (status === 401 || status === 403 || /API_KEY_INVALID|unauthenticated/i.test(msg)) &&
    /API key|API_KEY_INVALID|unauthenticated|invalid key/i.test(msg)
  );
}

function isQuotaError(err: any): boolean {
  const status = getErrorStatus(err);
  const msg = String(err?.message || "");
  if (status === 429) return true;
  return /429|RESOURCE_EXHAUSTED|exceeded your current quota|quota|billing/i.test(msg);
}

function isHighDemandError(err: any): boolean {
  const status = getErrorStatus(err);
  if (status && [500, 503, 504].includes(status)) return true;
  const msg = String(err?.message || "");
  return /503|UNAVAILABLE|high demand|overloaded|temporarily|try again later/i.test(msg);
}

function isTransientGeminiError(err: any): boolean {
  return isQuotaError(err) || isHighDemandError(err);
}

function dedupeModels(primary: string, fallbacks: readonly string[]): string[] {
  return Array.from(new Set([primary, ...fallbacks].filter(Boolean)));
}

async function runWithRetryAndFallback<T>(
  models: string[],
  task: (model: string) => Promise<T>,
  options?: { allowNonTransientFallback?: boolean; retryDelayMs?: number }
): Promise<{ value: T; modelUsed: string; hadTransientFallback: boolean }> {
  const retryDelayMs = options?.retryDelayMs ?? 1500;
  const allowNonTransientFallback = Boolean(options?.allowNonTransientFallback);
  let lastError: any;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const value = await task(model);
        return {
          value,
          modelUsed: model,
          hadTransientFallback: i > 0,
        };
      } catch (err: any) {
        lastError = err;

        if (isAuthError(err)) {
          throw err;
        }

        const highDemand = isHighDemandError(err);
        const quota = isQuotaError(err);

        // Retry same model once only for temporary 503/500/504 spikes (not 429 quota limits)
        if (highDemand && attempt === 0) {
          console.warn(
            `[GEMINI_RETRY] High demand on ${model} (${err?.message}). Retrying in ${retryDelayMs}ms...`
          );
          await sleep(retryDelayMs);
          continue;
        }

        if (highDemand || quota || allowNonTransientFallback) {
          if (i < models.length - 1) {
            console.warn(
              `[GEMINI_FALLBACK] ${model} failed (${err?.message}). Falling back to ${models[i + 1]}...`
            );
          }
          break;
        }

        throw err;
      }
    }
  }

  throw lastError || new Error("Tous les modèles Gemini ont échoué.");
}

export const BLOG_CATEGORIES = [
  "Guides",
  "Instagram",
  "TikTok",
  "YouTube",
  "Facebook",
  "Stratégie",
  "E-commerce",
] as const;

const BLOG_SEO_JSON_SCHEMA = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description: "Titre H1 accrocheur et orienté SEO en français (55-70 caractères).",
    },
    slug: {
      type: "string",
      description: "Slug URL court en minuscules sans accents séparé par des tirets, incluant le mot-clé principal.",
    },
    seoTitle: {
      type: "string",
      description: "Balise <title> optimisée pour Google SERP (45-60 caractères) incluant le mot-clé principal.",
    },
    seoDescription: {
      type: "string",
      description: "Méta-description incitative au clic (140-160 caractères) incluant le mot-clé principal.",
    },
    excerpt: {
      type: "string",
      description: "Chapô résumé engageant de 1 à 2 phrases (150-220 caractères).",
    },
    category: {
      type: "string",
      description: "Une catégorie parmi : Guides, Instagram, TikTok, YouTube, Facebook, Stratégie, E-commerce.",
    },
    focusKeyword: {
      type: "string",
      description: "Mot-clé principal exact ciblé pour le référencement Google au Maroc.",
    },
    secondaryKeywords: {
      type: "array",
      items: { type: "string" },
      description: "Liste de 4 à 6 mots-clés secondaires / longue traîne pertinents.",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description: "Liste de 4 à 6 tags courts sans #.",
    },
    contentMarkdown: {
      type: "string",
      description:
        "Article complet en Markdown structuré (sans titre # H1, commencer par l'introduction puis des titres ## H2 et ### H3, listes à puces, tableau comparatif GFM si pertinent, encadrés de conseils en blockquote >). Doit intégrer naturellement 3 à 5 liens internes Markdown [ancre](/chemin-verifie) et 2 à 4 liens externes d'autorité Markdown [ancre](https://source-reelle).",
    },
    faq: {
      type: "array",
      description: "4 à 6 questions fréquentes (PAA Google) avec réponses précises et complètes (2 à 4 phrases chacune).",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          answer: { type: "string" },
        },
        required: ["question", "answer"],
      },
    },
    internalLinks: {
      type: "array",
      description: "Récapitulatif des liens internes vérifiés insérés dans contentMarkdown.",
      items: {
        type: "object",
        properties: {
          anchor: { type: "string" },
          url: { type: "string" },
        },
        required: ["anchor", "url"],
      },
    },
    externalLinks: {
      type: "array",
      description: "Récapitulatif des liens externes d'autorité insérés dans contentMarkdown.",
      items: {
        type: "object",
        properties: {
          anchor: { type: "string" },
          url: { type: "string" },
          source: { type: "string" },
        },
        required: ["anchor", "url"],
      },
    },
    coverImagePrompt: {
      type: "string",
      description:
        "Prompt détaillé en anglais pour générer une photo éditoriale réaliste et moderne en format 16:9 illustrant le sujet (sans aucun texte, sans watermark, sans logo sur l'image).",
    },
    coverImageAlt: {
      type: "string",
      description: "Texte alternatif (alt) descriptif en français (50-120 caractères) intégrant naturellement le mot-clé principal.",
    },
  },
  required: [
    "title",
    "slug",
    "seoTitle",
    "seoDescription",
    "excerpt",
    "category",
    "focusKeyword",
    "secondaryKeywords",
    "tags",
    "contentMarkdown",
    "faq",
    "internalLinks",
    "externalLinks",
    "coverImagePrompt",
    "coverImageAlt",
  ],
};

export interface GeminiConfigInfo {
  configured: boolean;
  textModel: string;
  imageModel: string;
  source: "database" | "env" | "none";
}

export interface GeneratedBlogArticle {
  title: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  excerpt: string;
  category: string;
  focusKeyword: string;
  secondaryKeywords: string[];
  tags: string[];
  contentMarkdown: string;
  faq: BlogFaqItem[];
  internalLinks: BlogLinkItem[];
  externalLinks: BlogLinkItem[];
  coverImagePrompt: string;
  coverImageAlt: string;
  coverImage: string | null;
  imageModelUsed: string | null;
}

export interface GenerateSeoBlogParams {
  topic: string;
  focusKeyword?: string;
  category?: string;
  targetWords?: number;
  tone?: string;
  extraInstructions?: string;
  generateImage?: boolean;
  useGoogleSearch?: boolean;
  textModelOverride?: string;
  imageModelOverride?: string;
}

export interface GenerateSeoBlogResult {
  article: GeneratedBlogArticle;
  seoAudit: SeoAuditResult;
  groundingSources: Array<{ title: string; url: string }>;
  usedGrounding: boolean;
  textModelUsed: string;
  imageWarning: string | null;
}

async function resolveGeminiCredentials() {
  const [keySetting, textModelSetting, imageModelSetting] = await Promise.all([
    db.appSetting.findUnique({ where: { key: "GEMINI_API_KEY" } }),
    db.appSetting.findUnique({ where: { key: "GEMINI_TEXT_MODEL" } }),
    db.appSetting.findUnique({ where: { key: "GEMINI_IMAGE_MODEL" } }),
  ]);

  const dbKey = keySetting?.value?.trim() || "";
  const envKey = process.env.GEMINI_API_KEY?.trim() || "";

  let apiKey = "";
  let source: "database" | "env" | "none" = "none";

  if (dbKey && dbKey !== "••••••••") {
    apiKey = dbKey;
    source = "database";
  } else if (envKey) {
    apiKey = envKey;
    source = "env";
  }

  const rawTextModel =
    textModelSetting?.value?.trim() || process.env.GEMINI_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL;
  const textModel = (VALID_TEXT_MODELS as readonly string[]).includes(rawTextModel)
    ? rawTextModel
    : DEFAULT_TEXT_MODEL;

  const rawImageModel =
    imageModelSetting?.value?.trim() || process.env.GEMINI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL;
  const imageModel = (VALID_IMAGE_MODELS as readonly string[]).includes(rawImageModel)
    ? rawImageModel
    : DEFAULT_IMAGE_MODEL;

  return { apiKey, textModel, imageModel, source };
}

export async function getGeminiConfig(): Promise<GeminiConfigInfo> {
  const { apiKey, textModel, imageModel, source } = await resolveGeminiCredentials();
  return {
    configured: Boolean(apiKey),
    textModel,
    imageModel,
    source,
  };
}

function createGenAIClient(apiKey: string, timeoutMs = 180_000): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
    },
  });
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return trimmed;
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function sanitizeBodyH1(markdown: string): string {
  return markdown.replace(/^#\s+/gm, "## ");
}

function extractGroundingCitations(interaction: any): Array<{ title: string; url: string }> {
  const sources: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();

  for (const step of interaction?.steps ?? []) {
    if (step?.type !== "model_output") continue;
    for (const block of step?.content ?? []) {
      if (block?.type !== "text" || !Array.isArray(block?.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann?.type === "url_citation" && typeof ann?.url === "string" && /^https?:\/\//i.test(ann.url)) {
          if (!seen.has(ann.url)) {
            seen.add(ann.url);
            sources.push({
              title: typeof ann.title === "string" && ann.title.trim() ? ann.title.trim() : ann.url,
              url: ann.url,
            });
          }
        }
      }
    }
  }

  return sources;
}

function extractImageFromInteraction(interaction: any): { data: string; mimeType: string } | null {
  const outputImg = interaction?.output_image;
  if (outputImg && typeof outputImg.data === "string" && outputImg.data.length > 0) {
    return {
      data: outputImg.data,
      mimeType: typeof outputImg.mime_type === "string" ? outputImg.mime_type : "image/jpeg",
    };
  }

  for (const step of interaction?.steps ?? []) {
    if (step?.type !== "model_output") continue;
    for (const block of step?.content ?? []) {
      if (block?.type === "image" && typeof block?.data === "string" && block.data.length > 0) {
        return {
          data: block.data,
          mimeType: typeof block.mime_type === "string" ? block.mime_type : "image/jpeg",
        };
      }
    }
  }

  return null;
}

async function fetchVerifiedInternalResources() {
  await ensureBlogTables();
  const [publishedPosts, activeServices] = await Promise.all([
    prisma.blogPost.findMany({
      where: { isPublished: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 20,
      select: { title: true, slug: true, category: true, excerpt: true },
    }),
    prisma.service.findMany({
      where: { isActive: true },
      select: { category: true },
      distinct: ["category"],
      take: 15,
    }),
  ]);

  const staticRoutes = [
    { path: "/", label: "Accueil SMMaroc (Panel SMM au Maroc en MAD)" },
    { path: "/catalogue", label: "Catalogue des services et tarifs en Dirhams (MAD)" },
    { path: "/fonctionnement", label: "Comment fonctionne le panel SMMaroc" },
    { path: "/faq", label: "FAQ générale SMMaroc" },
    { path: "/blog", label: "Blog et guides marketing digital Maroc" },
    { path: "/register", label: "Créer un compte gratuit sur SMMaroc" },
  ];

  const validPaths = new Set<string>(staticRoutes.map((r) => r.path));
  for (const post of publishedPosts) {
    validPaths.add(`/blog/${post.slug}`);
  }

  return { staticRoutes, publishedPosts, activeServices, validPaths };
}

export async function generateBlogCoverImage(params: {
  prompt: string;
  slug: string;
  modelOverride?: string;
}): Promise<{ coverImage: string; filename: string; modelUsed: string }> {
  const { apiKey, imageModel: defaultImageModel } = await resolveGeminiCredentials();
  if (!apiKey) {
    throw new Error("Clé API Google Gemini non configurée. Ajoutez GEMINI_API_KEY dans Réglages > Google Gemini API.");
  }

  const requestedModel =
    params.modelOverride && (VALID_IMAGE_MODELS as readonly string[]).includes(params.modelOverride)
      ? params.modelOverride
      : defaultImageModel;

  const refinedPrompt = [
    params.prompt.trim(),
    "Editorial photography style, high-end digital marketing publication cover image, clean modern composition, warm natural studio lighting, sharp focus, rich depth of field, 16:9 widescreen framing.",
    "STRICTLY NO TEXT, NO LETTERS, NO LOGOS, NO WATERMARKS, NO UI OVERLAYS.",
  ].join(" ");

  const ai = createGenAIClient(apiKey, 240_000);

  const imageModels = dedupeModels(requestedModel, [
    "gemini-nano-banana-2.1",
    "gemini-3.1-flash-lite-image",
    "gemini-nano-banana-3",
  ]);

  const { value } = await runWithRetryAndFallback(
    imageModels,
    async (model) => {
      const interaction = await ai.interactions.create({
        model,
        input: refinedPrompt,
        response_modalities: ["image"],
        response_format: {
          type: "image",
          mime_type: "image/jpeg",
          aspect_ratio: "16:9",
          image_size: "1K",
        },
      });

      const imageBlock = extractImageFromInteraction(interaction);
      if (!imageBlock) {
        throw new Error(`Le modèle ${model} n'a retourné aucune image.`);
      }

      const saved = await saveGeneratedBlogImage(imageBlock.data, imageBlock.mimeType, params.slug);
      return {
        coverImage: saved.publicPath,
        filename: saved.filename,
        modelUsed: model,
      };
    },
    { allowNonTransientFallback: true }
  );

  return value;
}

export async function generateSeoBlogPost(params: GenerateSeoBlogParams): Promise<GenerateSeoBlogResult> {
  const { apiKey, textModel: defaultTextModel, imageModel: defaultImageModel } =
    await resolveGeminiCredentials();

  if (!apiKey) {
    throw new Error("Clé API Google Gemini non configurée. Ajoutez GEMINI_API_KEY dans Réglages > Google Gemini API.");
  }

  const textModel =
    params.textModelOverride && (VALID_TEXT_MODELS as readonly string[]).includes(params.textModelOverride)
      ? params.textModelOverride
      : defaultTextModel;

  const targetWords = Math.min(2800, Math.max(900, Number(params.targetWords) || 1500));
  const tone = params.tone?.trim() || "Expert, pédagogique, crédible et orienté action (français naturel adapté au marché marocain)";
  const siteUrl = getSiteUrl();
  const { staticRoutes, publishedPosts, activeServices, validPaths } =
    await fetchVerifiedInternalResources();

  const internalLinksCatalog = [
    ...staticRoutes.map((r) => `- ${r.path} : ${r.label}`),
    ...publishedPosts.map((p) => `- /blog/${p.slug} : "${p.title}" (catégorie: ${p.category})`),
  ].join("\n");

  const serviceCategoriesList = activeServices
    .map((s) => s.category)
    .filter(Boolean)
    .join(", ");

  const effectiveTargetWords = Math.max(1450, targetWords);

  const systemInstruction = `Tu es un consultant SEO senior et rédacteur web expert en marketing digital et réseaux sociaux pour SMMaroc (${siteUrl}), plateforme leader de croissance social media au Maroc avec tarifs en Dirhams marocains (MAD).

TES EXIGENCES SEO PROFESSIONNELLES (E-E-A-T, Google Helpful Content, Search Console) :
1. Rédige en français impeccable, fluide, concret et adapté au contexte marocain (e-commerce au Maroc, créateurs, agences, Dirham MAD, WhatsApp Business, paiements locaux le cas échéant — sans inventer de fausses statistiques).
2. Respecte scrupuleusement le mot-clé principal : présent dans seoTitle, seoDescription, slug, introduction (60 premiers mots), au moins un H2, corps du texte (densité naturelle 0,8% à 2,0%), et coverImageAlt.
3. Structure Markdown riche et LONGUE (STRICTEMENT au moins ${effectiveTargetWords} mots dans contentMarkdown) :
   - AUCUN titre "# H1" dans contentMarkdown (le titre principal est rendu par la page).
   - Introduction accrocheuse (150 à 200 mots).
   - 6 à 7 sections "## H2" approfondies (220 à 300 mots chacune) avec sous-sections "### H3".
   - Exemples chiffrés réalistes en Dirhams (MAD), erreurs courantes à éviter, plan d'action étape par étape, conseils en blockquote (> **Conseil d'expert :** ...), et au moins un tableau comparatif Markdown GFM détaillé.
   - Conclusion détaillée (120 à 150 mots) avec un appel à l'action naturel vers SMMaroc.
4. Maillage interne STRICTEMENT VÉRIFIÉ (OBLIGATOIRE dans contentMarkdown) :
   - Insère 3 à 5 liens internes Markdown [ancre naturelle](/chemin) DIRECTEMENT dans les paragraphes de contentMarkdown (pas seulement dans le tableau JSON internalLinks), UNIQUEMENT choisis parmi la liste officielle fournie ci-dessous. N'invente JAMAIS de nouvelle URL interne.
5. Liens externes d'autorité (OBLIGATOIRES dans contentMarkdown) :
   - Insère 3 à 4 liens externes Markdown [ancre descriptive](https://url-officielle) DIRECTEMENT dans les paragraphes de contentMarkdown (pas seulement dans le tableau JSON externalLinks), vers des sources officielles fiables et pérennes adaptées au sujet (ex : https://help.instagram.com/, https://business.instagram.com/, https://support.tiktok.com/, https://www.tiktok.com/business/, https://support.google.com/youtube/, https://www.youtube.com/creators/, https://developers.google.com/search/docs, https://www.facebook.com/business/help, https://datareportal.com/, https://www.oc.gov.ma/, https://telegram.org/faq). N'invente JAMAIS d'URL profonde susceptible d'être en erreur 404.
6. FAQ structurée (schema FAQPage) :
   - Fournis 4 à 6 questions fréquentes alignées sur l'intention de recherche Google ("People Also Ask"), avec des réponses claires et autonomes (2 à 4 phrases chacune). Ne duplique pas un bloc FAQ brut à la fin du Markdown car la FAQ structurée est affichée automatiquement dans une section dédiée.
7. Image de couverture :
   - Rédige coverImagePrompt en anglais pour une photographie éditoriale 16:9 réaliste et lumineuse, STRICTEMENT sans texte, sans logo, sans watermark.
8. Réponds uniquement avec le JSON conforme au schéma fourni.`;

  const userPrompt = [
    `Sujet demandé : ${params.topic.trim()}`,
    params.focusKeyword?.trim()
      ? `Mot-clé principal souhaité : ${params.focusKeyword.trim()}`
      : "Mot-clé principal : choisis le meilleur mot-clé SEO francophone (marché Maroc).",
    params.category?.trim()
      ? `Catégorie imposée : ${params.category.trim()}`
      : `Catégorie : choisis la plus adaptée parmi ${BLOG_CATEGORIES.join(", ")}.`,
    `Longueur cible OBLIGATOIRE de contentMarkdown : ${effectiveTargetWords} à ${effectiveTargetWords + 400} mots (ne descends JAMAIS sous 1 400 mots).`,
    `IMPORTANT : Intègre au moins 3 liens internes et 3 liens externes officiels [ancre](url) DIRECTEMENT dans le texte de contentMarkdown.`,
    `Ton rédactionnel : ${tone}.`,
    `Date actuelle : ${new Date().toISOString().slice(0, 10)}.`,
    serviceCategoriesList
      ? `Catégories actives dans notre catalogue SMMaroc : ${serviceCategoriesList}.`
      : "",
    params.extraInstructions?.trim()
      ? `Instructions supplémentaires : ${params.extraInstructions.trim()}`
      : "",
    "",
    "LISTE OFFICIELLE DES URLS INTERNES VÉRIFIÉES (seules URLs internes autorisées) :",
    internalLinksCatalog,
  ]
    .filter(Boolean)
    .join("\n");

  const ai = createGenAIClient(apiKey, 180_000);
  const wantGrounding = Boolean(params.useGoogleSearch);
  let usedGrounding = false;
  const textModels = dedupeModels(textModel, FREE_TIER_TEXT_FALLBACKS);

  let interaction: any;
  let textModelUsed = textModel;

  try {
    const res = await runWithRetryAndFallback(textModels, async (model) => {
      if (wantGrounding) {
        try {
          usedGrounding = true;
          return await ai.interactions.create({
            model,
            system_instruction: systemInstruction,
            input: userPrompt,
            tools: [{ type: "google_search" }],
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: BLOG_SEO_JSON_SCHEMA,
            },
          });
        } catch (err: any) {
          if (isAuthError(err) || isHighDemandError(err)) {
            throw err;
          }
          console.warn(
            `[GEMINI_GROUNDING_FALLBACK] Grounded generation failed on ${model} (${err?.message}). Retrying without google_search tool.`
          );
        }
      }

      usedGrounding = false;
      return await ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: BLOG_SEO_JSON_SCHEMA,
        },
      });
    });

    interaction = res.value;
    textModelUsed = res.modelUsed;
  } catch (err: any) {
    if (isQuotaError(err)) {
      throw new Error(
        `Quota Gemini dépassé (429) sur tous les modèles gratuits essayés (${textModels.join(", ")}). Vérifiez votre quota sur https://aistudio.google.com/rate-limit ou activez la facturation sur https://aistudio.google.com/spend.`
      );
    }
    throw err;
  }

  const rawText = interaction?.output_text;
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Gemini API n'a retourné aucun contenu texte.");
  }

  let parsed: any;
  try {
    parsed = JSON.parse(extractJsonText(rawText));
  } catch (parseErr) {
    console.error("[GEMINI_JSON_PARSE_ERROR]", rawText.slice(0, 600));
    throw new Error("La réponse JSON générée par Gemini n'est pas valide. Veuillez réessayer.");
  }

  const groundingSources = extractGroundingCitations(interaction);

  const title = String(parsed.title || params.topic).trim();
  const slug = slugify(String(parsed.slug || title)) || `article-${Date.now()}`;
  const seoTitle = String(parsed.seoTitle || title).trim();
  const seoDescription = String(parsed.seoDescription || parsed.excerpt || title).trim();
  const excerpt = String(parsed.excerpt || seoDescription).trim();
  const rawCategory = String(parsed.category || params.category || "Guides").trim();
  const category = (BLOG_CATEGORIES as readonly string[]).includes(rawCategory)
    ? rawCategory
    : params.category || "Guides";
  const focusKeyword = String(parsed.focusKeyword || params.focusKeyword || "").trim();
  const secondaryKeywords = Array.isArray(parsed.secondaryKeywords)
    ? parsed.secondaryKeywords.map((k: any) => String(k).trim()).filter(Boolean)
    : [];
  const tags = Array.isArray(parsed.tags)
    ? parsed.tags.map((t: any) => String(t).replace(/^#/, "").trim()).filter(Boolean)
    : [];

  let contentMarkdown = sanitizeInternalLinks(
    sanitizeBodyH1(String(parsed.contentMarkdown || "").trim()),
    validPaths
  );

  // Automatic 1-pass depth expansion if initial JSON generation fell below 1,250 words
  const initialWords = computeWordCount(contentMarkdown);
  if (initialWords > 200 && initialWords < 1250) {
    try {
      console.info(
        `[GEMINI_EXPAND] Article has ${initialWords} words (< 1250). Running automatic depth expansion on ${textModelUsed}...`
      );
      const expandInteraction = await ai.interactions.create({
        model: textModelUsed,
        input: [
          `Voici un article de blog SEO en Markdown qui fait actuellement ${initialWords} mots (trop court pour le SEO).`,
          `Enrichis et approfondis cet article pour atteindre entre 1 500 et 1 800 mots en français naturel adapté au marché marocain :`,
          `- Conserve TOUS les titres ## H2 et ### H3 existants, ainsi que TOUS les liens internes et externes Markdown déjà présents.`,
          `- Ajoute des explications concrètes, des exemples chiffrés en Dirhams (MAD), une section "Erreurs fréquentes à éviter" et un tableau comparatif Markdown GFM détaillé si absent.`,
          `- N'ajoute AUCUN titre "# H1", AUCUNE section FAQ en fin de texte, et aucun commentaire meta.`,
          `- Mot-clé principal à garder naturellement présent : ${focusKeyword || title}.`,
          `- Réponds UNIQUEMENT avec le texte Markdown complet enrichi.`,
          "",
          contentMarkdown,
        ].join("\n"),
      });

      const expandedRaw = expandInteraction?.output_text;
      if (typeof expandedRaw === "string" && expandedRaw.trim().length > 0) {
        const cleanedExpanded = sanitizeInternalLinks(
          sanitizeBodyH1(expandedRaw.trim().replace(/^```(?:markdown|md)?\s*/i, "").replace(/```\s*$/, "").trim()),
          validPaths
        );
        if (computeWordCount(cleanedExpanded) > initialWords + 100) {
          contentMarkdown = cleanedExpanded;
        }
      }
    } catch (expandErr: any) {
      console.warn("[GEMINI_EXPAND_WARN]", expandErr?.message || expandErr);
    }
  }

  // Ensure authoritative external links are actually present inside contentMarkdown
  let extracted = extractLinksFromMarkdown(contentMarkdown, siteUrl);
  if (extracted.external.length < 2) {
    const existingUrls = new Set(extracted.external.map((l) => l.url.replace(/\/$/, "").toLowerCase()));
    const candidates: BlogLinkItem[] = [];

    if (Array.isArray(parsed.externalLinks)) {
      for (const l of parsed.externalLinks) {
        if (typeof l?.url === "string" && /^https?:\/\//i.test(l.url)) {
          candidates.push({
            anchor: String(l.anchor || l.source || l.url).trim(),
            url: l.url.trim(),
            source: typeof l.source === "string" ? l.source : undefined,
          });
        }
      }
    }

    for (const g of groundingSources) {
      if (/^https?:\/\//i.test(g.url)) {
        candidates.push({ anchor: g.title || g.url, url: g.url });
      }
    }

    const topicLower = `${params.topic} ${title} ${focusKeyword}`.toLowerCase();
    if (topicLower.includes("telegram")) {
      candidates.push({
        anchor: "FAQ officielle Telegram",
        url: "https://telegram.org/faq",
        source: "telegram.org",
      });
    }

    const categorySources =
      VERIFIED_EXTERNAL_SOURCES_BY_CATEGORY[category] || VERIFIED_EXTERNAL_SOURCES_BY_CATEGORY.Guides;
    candidates.push(...categorySources);

    const toAppend: BlogLinkItem[] = [];
    for (const c of candidates) {
      const key = c.url.replace(/\/$/, "").toLowerCase();
      if (existingUrls.has(key)) continue;
      existingUrls.add(key);
      toAppend.push(c);
      if (extracted.external.length + toAppend.length >= 3) break;
    }

    if (toAppend.length > 0) {
      const sectionLines = [
        "",
        "## Ressources officielles et sources utiles",
        "",
        "Pour approfondir ces bonnes pratiques et vérifier les règles officielles des plateformes :",
        "",
        ...toAppend.map((l) => `- [${l.anchor}](${l.url})`),
      ];
      contentMarkdown = `${contentMarkdown.trimEnd()}\n${sectionLines.join("\n")}`;
    }
  }

  // Ensure at least 2 internal links are present inside contentMarkdown
  extracted = extractLinksFromMarkdown(contentMarkdown, siteUrl);
  if (extracted.internal.length < 2) {
    const existingInt = new Set(extracted.internal.map((l) => l.url.replace(/\/$/, "") || "/"));
    const fallbackInternal: BlogLinkItem[] = [
      { anchor: "notre catalogue de services en Dirhams (MAD)", url: "/catalogue" },
      { anchor: "le fonctionnement de SMMaroc", url: "/fonctionnement" },
      { anchor: "notre FAQ complète", url: "/faq" },
    ];
    const missingInt = fallbackInternal.filter((l) => !existingInt.has(l.url)).slice(0, 2 - extracted.internal.length);
    if (missingInt.length > 0) {
      const linksSentence = missingInt.map((l) => `[${l.anchor}](${l.url})`).join(" et ");
      contentMarkdown = `${contentMarkdown.trimEnd()}\n\nPour passer à l'action dès maintenant, consultez également ${linksSentence}.`;
    }
  }

  extracted = extractLinksFromMarkdown(contentMarkdown, siteUrl);

  const faq: BlogFaqItem[] = Array.isArray(parsed.faq)
    ? parsed.faq
        .map((item: any) => ({
          question: String(item?.question || "").trim(),
          answer: String(item?.answer || "").trim(),
        }))
        .filter((item: BlogFaqItem) => item.question.length > 0 && item.answer.length > 0)
    : [];

  const internalLinks: BlogLinkItem[] = extracted.internal;
  const externalLinks: BlogLinkItem[] = extracted.external;

  const coverImagePrompt = String(
    parsed.coverImagePrompt ||
      `Modern editorial photography representing ${title}, social media marketing and digital growth in Morocco, warm natural lighting, clean minimal desk setup, no text, no watermark`
  ).trim();

  const coverImageAlt = String(
    parsed.coverImageAlt || `${title} — Guide marketing digital SMMaroc`
  ).trim();

  let coverImage: string | null = null;
  let imageModelUsed: string | null = null;
  let imageWarning: string | null = null;

  if (params.generateImage !== false) {
    try {
      const imgResult = await generateBlogCoverImage({
        prompt: coverImagePrompt,
        slug,
        modelOverride: params.imageModelOverride || defaultImageModel,
      });
      coverImage = imgResult.coverImage;
      imageModelUsed = imgResult.modelUsed;
    } catch (imgErr: any) {
      if (isQuotaError(imgErr)) {
        imageWarning =
          "L'article SEO a bien été généré, mais la génération d'image Nano Banana nécessite l'activation de la facturation (Paid Tier) sur Google AI Studio (https://aistudio.google.com/spend). Vous pouvez aussi coller une URL d'image manuellement.";
      } else {
        imageWarning =
          imgErr?.message ||
          "L'article a été généré, mais la photo de couverture IA n'a pas pu être créée. Vous pouvez la régénérer manuellement.";
      }
      console.warn("[GEMINI_IMAGE_WARNING]", imageWarning);
    }
  }

  const seoAudit = analyzeBlogSeo({
    title,
    slug,
    seoTitle,
    seoDescription,
    content: contentMarkdown,
    focusKeyword,
    coverImage,
    coverImageAlt,
    faq,
    siteUrl,
  });

  return {
    article: {
      title,
      slug,
      seoTitle,
      seoDescription,
      excerpt,
      category,
      focusKeyword,
      secondaryKeywords,
      tags,
      contentMarkdown,
      faq,
      internalLinks,
      externalLinks,
      coverImagePrompt,
      coverImageAlt,
      coverImage,
      imageModelUsed,
    },
    seoAudit,
    groundingSources,
    usedGrounding,
    textModelUsed,
    imageWarning,
  };
}

export async function testGeminiConnection(): Promise<{
  ok: boolean;
  model: string;
  message: string;
}> {
  const { apiKey, textModel } = await resolveGeminiCredentials();
  if (!apiKey) {
    return {
      ok: false,
      model: textModel,
      message: "Clé API Google Gemini manquante. Enregistrez GEMINI_API_KEY dans les réglages.",
    };
  }

  const models = dedupeModels(textModel, FREE_TIER_TEXT_FALLBACKS);

  try {
    const ai = createGenAIClient(apiKey, 25_000);
    const { value: interaction, modelUsed, hadTransientFallback } = await runWithRetryAndFallback(
      models,
      (model) =>
        ai.interactions.create({
          model,
          input: "Réponds uniquement par: OK",
        })
    );

    const text = interaction?.output_text?.trim() || "";
    if (hadTransientFallback) {
      return {
        ok: true,
        model: modelUsed,
        message: `Clé API valide ! ${textModel} est indisponible ou limité sur votre forfait, bascule automatique réussie sur ${modelUsed}. La génération d'articles utilisera automatiquement ${modelUsed}.`,
      };
    }

    return {
      ok: true,
      model: modelUsed,
      message: `Connexion Gemini API réussie (${modelUsed}) — réponse : "${text.slice(0, 40)}"`,
    };
  } catch (err: any) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        model: textModel,
        message:
          "Quota Gemini dépassé (429) sur tous les modèles gratuits essayés (gemini-4-hydrogen, gemini-3.5-flash-lite, gemini-3.1-flash-lite). Vérifiez vos limites sur https://aistudio.google.com/rate-limit ou activez la facturation sur https://aistudio.google.com/spend (obligatoire pour gemini-4-neon et les images Nano Banana).",
      };
    }

    if (isHighDemandError(err)) {
      return {
        ok: false,
        model: textModel,
        message:
          "Votre clé API est bien acceptée, mais les serveurs Google Gemini subissent un pic de demande temporaire (503). Réessayez dans 1 à 2 minutes.",
      };
    }

    return {
      ok: false,
      model: textModel,
      message: err?.message || "Échec de la connexion à Google Gemini API.",
    };
  }
}
