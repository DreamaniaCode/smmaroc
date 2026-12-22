export interface BlogFaqItem {
  question: string;
  answer: string;
}

export interface BlogLinkItem {
  anchor: string;
  url: string;
  source?: string;
}

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface SeoAuditCheck {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  weight: number;
}

export interface SeoAuditResult {
  score: number;
  grade: "A" | "B" | "C" | "D";
  wordCount: number;
  readingTimeMin: number;
  internalLinksCount: number;
  externalLinksCount: number;
  faqCount: number;
  h2Count: number;
  h3Count: number;
  keywordDensity: number;
  checks: SeoAuditCheck[];
}

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://www.smmaroc.site").replace(/\/$/, "");
}

export function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function headingId(text: string): string {
  const cleaned = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .trim();
  return slugify(cleaned) || "section";
}

export function resolveAbsoluteImageUrl(
  coverImage: string | null | undefined,
  siteUrl: string = getSiteUrl()
): string {
  const base = siteUrl.replace(/\/$/, "");
  if (!coverImage || !coverImage.trim()) {
    return `${base}/opengraph-image`;
  }
  const trimmed = coverImage.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return `${base}${trimmed}`;
  }
  return `${base}/${trimmed}`;
}

export function parseFaqJson(raw?: string | null): BlogFaqItem[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { question: string; answer: string } =>
          Boolean(item && typeof item.question === "string" && typeof item.answer === "string")
      )
      .map((item) => ({
        question: item.question.trim(),
        answer: item.answer.trim(),
      }))
      .filter((item) => item.question.length > 0 && item.answer.length > 0);
  } catch {
    return [];
  }
}

export function parseLinksJson(raw?: string | null): BlogLinkItem[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { anchor: string; url: string; source?: string } =>
          Boolean(item && typeof item.anchor === "string" && typeof item.url === "string")
      )
      .map((item) => ({
        anchor: item.anchor.trim(),
        url: item.url.trim(),
        source: typeof item.source === "string" ? item.source.trim() : undefined,
      }))
      .filter((item) => item.anchor.length > 0 && item.url.length > 0);
  } catch {
    return [];
  }
}

export function stripMarkdown(markdown: string): string {
  if (!markdown) return "";
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]+/g, " ")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function computeWordCount(markdown: string): number {
  const plain = stripMarkdown(markdown);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

export function computeReadingTime(wordCount: number): number {
  if (wordCount <= 0) return 1;
  return Math.max(1, Math.round(wordCount / 210));
}

export function extractToc(markdown: string): TocItem[] {
  if (!markdown) return [];
  const items: TocItem[] = [];
  const seen = new Map<string, number>();
  const lines = markdown.split(/\r?\n/);
  let inCodeBlock = false;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    const match = line.match(/^(#{2,3})\s+(.+?)\s*#*$/);
    if (!match) continue;

    const level = match[1].length as 2 | 3;
    const rawText = match[2]
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`~]/g, "")
      .trim();

    if (!rawText) continue;

    const baseId = headingId(rawText);
    const count = seen.get(baseId) ?? 0;
    seen.set(baseId, count + 1);
    const id = count === 0 ? baseId : `${baseId}-${count + 1}`;

    items.push({ id, text: rawText, level });
  }

  return items;
}

export function isInternalUrl(url: string, siteUrl: string = getSiteUrl()): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("#")) return false;
  try {
    const target = new URL(trimmed);
    const site = new URL(siteUrl);
    return target.hostname.toLowerCase() === site.hostname.toLowerCase();
  } catch {
    return false;
  }
}

export function extractLinksFromMarkdown(
  markdown: string,
  siteUrl: string = getSiteUrl()
): { internal: BlogLinkItem[]; external: BlogLinkItem[] } {
  const internal: BlogLinkItem[] = [];
  const external: BlogLinkItem[] = [];
  const seenInternal = new Set<string>();
  const seenExternal = new Set<string>();

  if (!markdown) return { internal, external };

  const linkRegex = /(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;

  while ((match = linkRegex.exec(markdown)) !== null) {
    const anchor = match[1].trim();
    const url = match[2].trim();
    if (!anchor || !url || url.startsWith("#") || url.startsWith("mailto:") || url.startsWith("tel:")) {
      continue;
    }

    if (isInternalUrl(url, siteUrl)) {
      let normalized = url;
      if (/^https?:\/\//i.test(url)) {
        try {
          const parsed = new URL(url);
          normalized = parsed.pathname + parsed.search + parsed.hash;
        } catch {
          normalized = url;
        }
      }
      if (!seenInternal.has(normalized)) {
        seenInternal.add(normalized);
        internal.push({ anchor, url: normalized });
      }
    } else if (/^https?:\/\//i.test(url)) {
      if (!seenExternal.has(url)) {
        seenExternal.add(url);
        let source: string | undefined;
        try {
          source = new URL(url).hostname.replace(/^www\./, "");
        } catch {
          source = undefined;
        }
        external.push({ anchor, url, source });
      }
    }
  }

  return { internal, external };
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function countKeywordOccurrences(text: string, keyword: string): number {
  const normText = normalizeForMatch(text);
  const normKw = normalizeForMatch(keyword);
  if (!normText || !normKw) return 0;

  const escaped = normKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "g");
  const matches = normText.match(regex);
  return matches ? matches.length : 0;
}

export interface AnalyzeBlogSeoInput {
  title: string;
  slug: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  content: string;
  focusKeyword?: string | null;
  coverImage?: string | null;
  coverImageAlt?: string | null;
  faq?: BlogFaqItem[] | string | null;
  siteUrl?: string;
}

export function analyzeBlogSeo(input: AnalyzeBlogSeoInput): SeoAuditResult {
  const siteUrl = input.siteUrl || getSiteUrl();
  const title = (input.seoTitle || input.title || "").trim();
  const description = (input.seoDescription || "").trim();
  const slug = (input.slug || "").trim();
  const content = input.content || "";
  const focusKeyword = (input.focusKeyword || "").trim();
  const coverImage = (input.coverImage || "").trim();
  const coverImageAlt = (input.coverImageAlt || "").trim();

  const faqItems =
    typeof input.faq === "string" ? parseFaqJson(input.faq) : Array.isArray(input.faq) ? input.faq : [];

  const wordCount = computeWordCount(content);
  const readingTimeMin = computeReadingTime(wordCount);
  const toc = extractToc(content);
  const h2Count = toc.filter((t) => t.level === 2).length;
  const h3Count = toc.filter((t) => t.level === 3).length;
  const hasBodyH1 = /^#\s+\S/m.test(content);
  const { internal, external } = extractLinksFromMarkdown(content, siteUrl);

  const plainText = stripMarkdown(content);
  const introText = plainText.split(/\s+/).slice(0, 120).join(" ");
  const kwCount = focusKeyword ? countKeywordOccurrences(plainText, focusKeyword) : 0;
  const kwWords = focusKeyword ? focusKeyword.trim().split(/\s+/).filter(Boolean).length : 0;
  const keywordDensity =
    wordCount > 0 && kwWords > 0
      ? Math.round(((kwCount * kwWords) / wordCount) * 1000) / 10
      : 0;

  const normKw = normalizeForMatch(focusKeyword);
  const normSlugKw = slugify(focusKeyword);

  const checks: SeoAuditCheck[] = [];

  // 1. SEO Title (12 pts)
  const titleLen = title.length;
  const kwInTitle = !normKw || normalizeForMatch(title).includes(normKw);
  if (titleLen >= 45 && titleLen <= 65 && kwInTitle) {
    checks.push({
      id: "seo_title",
      label: "Titre SEO",
      status: "pass",
      detail: `${titleLen} car. (optimal 45–60)${focusKeyword ? " avec mot-clé principal." : "."}`,
      weight: 12,
    });
  } else if (titleLen >= 30 && titleLen <= 75) {
    checks.push({
      id: "seo_title",
      label: "Titre SEO",
      status: "warn",
      detail: `${titleLen} car.${!kwInTitle ? " — mot-clé principal absent du titre SEO." : " — idéalement entre 45 et 60 caractères."}`,
      weight: 12,
    });
  } else {
    checks.push({
      id: "seo_title",
      label: "Titre SEO",
      status: "fail",
      detail: titleLen === 0 ? "Titre SEO manquant." : `${titleLen} car. (hors zone 30–75).`,
      weight: 12,
    });
  }

  // 2. Meta Description (12 pts)
  const descLen = description.length;
  const kwInDesc = !normKw || normalizeForMatch(description).includes(normKw);
  if (descLen >= 130 && descLen <= 165 && kwInDesc) {
    checks.push({
      id: "seo_description",
      label: "Méta-description",
      status: "pass",
      detail: `${descLen} car. (optimal 135–160)${focusKeyword ? " avec mot-clé principal." : "."}`,
      weight: 12,
    });
  } else if (descLen >= 90 && descLen <= 185) {
    checks.push({
      id: "seo_description",
      label: "Méta-description",
      status: "warn",
      detail: `${descLen} car.${!kwInDesc ? " — ajoutez le mot-clé principal." : " — ciblez 135 à 160 caractères."}`,
      weight: 12,
    });
  } else {
    checks.push({
      id: "seo_description",
      label: "Méta-description",
      status: "fail",
      detail: descLen === 0 ? "Méta-description manquante." : `${descLen} car. (ciblez 135–160).`,
      weight: 12,
    });
  }

  // 3. Slug URL (8 pts)
  const isCleanSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 6 && slug.length <= 80;
  const kwInSlug = !normSlugKw || slug.includes(normSlugKw) || normSlugKw.split("-").filter((w) => w.length > 3).every((w) => slug.includes(w));
  if (isCleanSlug && kwInSlug) {
    checks.push({
      id: "slug",
      label: "Slug URL optimisé",
      status: "pass",
      detail: `/blog/${slug}`,
      weight: 8,
    });
  } else if (slug.length > 0) {
    checks.push({
      id: "slug",
      label: "Slug URL optimisé",
      status: "warn",
      detail: !kwInSlug
        ? `Le slug ne contient pas le mot-clé "${focusKeyword}".`
        : "Gardez un slug court, sans accents ni caractères spéciaux (6–80 car.).",
      weight: 8,
    });
  } else {
    checks.push({
      id: "slug",
      label: "Slug URL optimisé",
      status: "fail",
      detail: "Slug manquant.",
      weight: 8,
    });
  }

  // 4. Word count (12 pts)
  if (wordCount >= 1200) {
    checks.push({
      id: "word_count",
      label: "Profondeur du contenu",
      status: "pass",
      detail: `${wordCount} mots (~${readingTimeMin} min de lecture).`,
      weight: 12,
    });
  } else if (wordCount >= 800) {
    checks.push({
      id: "word_count",
      label: "Profondeur du contenu",
      status: "warn",
      detail: `${wordCount} mots — visez au moins 1 200 mots pour mieux se positionner.`,
      weight: 12,
    });
  } else {
    checks.push({
      id: "word_count",
      label: "Profondeur du contenu",
      status: "fail",
      detail: `${wordCount} mots — contenu trop court (minimum recommandé : 1 200 mots).`,
      weight: 12,
    });
  }

  // 5. Heading hierarchy (10 pts)
  if (h2Count >= 3 && !hasBodyH1) {
    checks.push({
      id: "headings",
      label: "Structure H2 / H3",
      status: "pass",
      detail: `${h2Count} titres H2 et ${h3Count} sous-titres H3, aucun H1 dupliqué.`,
      weight: 10,
    });
  } else if (h2Count >= 2 && !hasBodyH1) {
    checks.push({
      id: "headings",
      label: "Structure H2 / H3",
      status: "warn",
      detail: `${h2Count} H2 — ajoutez au moins 3 sections H2 pour structurer l'article.`,
      weight: 10,
    });
  } else {
    checks.push({
      id: "headings",
      label: "Structure H2 / H3",
      status: "fail",
      detail: hasBodyH1
        ? "Évitez le titre `# H1` dans le corps Markdown (le H1 est déjà le titre principal)."
        : `Seulement ${h2Count} titre(s) H2 détecté(s).`,
      weight: 10,
    });
  }

  // 6. Focus keyword intro & density (10 pts)
  if (!focusKeyword) {
    checks.push({
      id: "keyword_density",
      label: "Mot-clé principal",
      status: "warn",
      detail: "Définissez un mot-clé principal pour mesurer la densité et l'optimisation.",
      weight: 10,
    });
  } else {
    const kwInIntro = normalizeForMatch(introText).includes(normKw);
    if (kwInIntro && keywordDensity >= 0.4 && keywordDensity <= 2.8) {
      checks.push({
        id: "keyword_density",
        label: "Mot-clé principal & densité",
        status: "pass",
        detail: `Présent dans l'intro • ${kwCount} occurrences (${keywordDensity}%).`,
        weight: 10,
      });
    } else if (kwCount > 0 && keywordDensity <= 3.5) {
      checks.push({
        id: "keyword_density",
        label: "Mot-clé principal & densité",
        status: "warn",
        detail: !kwInIntro
          ? `Mot-clé absent de l'introduction (${keywordDensity}%).`
          : `Densité ${keywordDensity}% (${kwCount} occ.) — ciblez 0,4% à 2,8%.`,
        weight: 10,
      });
    } else {
      checks.push({
        id: "keyword_density",
        label: "Mot-clé principal & densité",
        status: "fail",
        detail: kwCount === 0
          ? `Le mot-clé "${focusKeyword}" n'apparaît pas dans l'article.`
          : `Sur-optimisation détectée (${keywordDensity}%).`,
        weight: 10,
      });
    }
  }

  // 7. Internal links (10 pts)
  if (internal.length >= 2) {
    checks.push({
      id: "internal_links",
      label: "Maillage interne",
      status: "pass",
      detail: `${internal.length} liens internes vers votre site.`,
      weight: 10,
    });
  } else if (internal.length === 1) {
    checks.push({
      id: "internal_links",
      label: "Maillage interne",
      status: "warn",
      detail: "1 seul lien interne détecté — visez 2 à 5 liens contextuels.",
      weight: 10,
    });
  } else {
    checks.push({
      id: "internal_links",
      label: "Maillage interne",
      status: "fail",
      detail: "Aucun lien interne détecté dans le Markdown.",
      weight: 10,
    });
  }

  // 8. External links (8 pts)
  if (external.length >= 2) {
    checks.push({
      id: "external_links",
      label: "Liens externes d'autorité",
      status: "pass",
      detail: `${external.length} sources externes fiables citées.`,
      weight: 8,
    });
  } else if (external.length === 1) {
    checks.push({
      id: "external_links",
      label: "Liens externes d'autorité",
      status: "warn",
      detail: "1 seul lien externe — ajoutez au moins 2 sources vérifiées.",
      weight: 8,
    });
  } else {
    checks.push({
      id: "external_links",
      label: "Liens externes d'autorité",
      status: "fail",
      detail: "Aucun lien externe d'autorité détecté.",
      weight: 8,
    });
  }

  // 9. Structured FAQ (10 pts)
  if (faqItems.length >= 3) {
    checks.push({
      id: "faq",
      label: "FAQ structurée (FAQPage)",
      status: "pass",
      detail: `${faqItems.length} questions/réponses prêtes pour les rich snippets Google.`,
      weight: 10,
    });
  } else if (faqItems.length > 0) {
    checks.push({
      id: "faq",
      label: "FAQ structurée (FAQPage)",
      status: "warn",
      detail: `${faqItems.length} question(s) — visez 3 à 6 questions fréquentes.`,
      weight: 10,
    });
  } else {
    checks.push({
      id: "faq",
      label: "FAQ structurée (FAQPage)",
      status: "fail",
      detail: "Aucune FAQ structurée renseignée.",
      weight: 10,
    });
  }

  // 10. Cover image + Alt text (8 pts)
  if (coverImage && coverImageAlt.length >= 15) {
    checks.push({
      id: "cover_image",
      label: "Image & texte alternatif (alt)",
      status: "pass",
      detail: `Image présente avec alt descriptif (${coverImageAlt.length} car.).`,
      weight: 8,
    });
  } else if (coverImage) {
    checks.push({
      id: "cover_image",
      label: "Image & texte alternatif (alt)",
      status: "warn",
      detail: "Image présente mais texte alternatif (alt) trop court ou manquant.",
      weight: 8,
    });
  } else {
    checks.push({
      id: "cover_image",
      label: "Image & texte alternatif (alt)",
      status: "fail",
      detail: "Aucune image de couverture définie (impacte Discover & Google Images).",
      weight: 8,
    });
  }

  let earned = 0;
  let totalWeight = 0;
  for (const check of checks) {
    totalWeight += check.weight;
    if (check.status === "pass") earned += check.weight;
    else if (check.status === "warn") earned += check.weight * 0.5;
  }

  const score = totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : 0;
  const grade: "A" | "B" | "C" | "D" =
    score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";

  return {
    score,
    grade,
    wordCount,
    readingTimeMin,
    internalLinksCount: internal.length,
    externalLinksCount: external.length,
    faqCount: faqItems.length,
    h2Count,
    h3Count,
    keywordDensity,
    checks,
  };
}
