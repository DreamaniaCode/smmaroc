"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Clock,
  Eye,
  MessageCircle,
  Send,
  Twitter,
  Copy,
  Check,
  ChevronRight,
  Sparkles,
  List,
  HelpCircle,
  ChevronDown,
  FileText,
} from "lucide-react";
import type { BlogFaqItem, TocItem } from "@/lib/blog-seo";
import { MarkdownRenderer } from "./MarkdownRenderer";

export interface BlogPostItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string | null;
  coverImageAlt?: string | null;
  category: string;
  tags?: string | string[] | null;
  readingTimeMin?: number;
  wordCount?: number;
  viewsCount: number;
  authorName: string;
  publishedAt: string | Date | null;
  updatedAt?: string | Date | null;
  faq?: BlogFaqItem[];
  toc?: TocItem[];
  canonicalUrl?: string;
}

interface BlogPostReaderClientProps {
  post: BlogPostItem;
  related: BlogPostItem[];
}

export function BlogPostReaderClient({ post, related }: BlogPostReaderClientProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl = post.canonicalUrl || `/blog/${post.slug}`;

  const copyUrl = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getShareUrl = (platform: "whatsapp" | "telegram" | "twitter") => {
    const title = post.title;
    switch (platform) {
      case "whatsapp":
        return `https://api.whatsapp.com/send?text=${encodeURIComponent(title + " - " + shareUrl)}`;
      case "telegram":
        return `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(title)}`;
      case "twitter":
        return `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(shareUrl)}`;
    }
  };

  const publishedDateStr = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString("fr-FR", { dateStyle: "long" })
    : "Récemment";

  const updatedDateStr = post.updatedAt
    ? new Date(post.updatedAt).toLocaleDateString("fr-FR", { dateStyle: "long" })
    : null;

  const showUpdated = Boolean(
    updatedDateStr &&
      post.publishedAt &&
      new Date(post.updatedAt!).getTime() - new Date(post.publishedAt).getTime() > 24 * 60 * 60 * 1000
  );

  const tagsList =
    typeof post.tags === "string"
      ? post.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : Array.isArray(post.tags)
        ? post.tags
        : [];

  const toc = post.toc || [];
  const faq = post.faq || [];

  return (
    <div className="bg-background min-h-screen py-8 md:py-12">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        {/* Breadcrumbs */}
        <nav aria-label="Fil d'ariane" className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
          <Link href="/" className="hover:text-ink">
            Accueil
          </Link>
          <span>/</span>
          <Link href="/blog" className="hover:text-ink">
            Blog
          </Link>
          <span>/</span>
          <span className="text-ink truncate max-w-[200px] sm:max-w-none font-medium">
            {post.title}
          </span>
        </nav>

        <article className="space-y-8">
          {/* Post Header */}
          <header className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-full font-bold bg-coral-tint text-coral border border-coral/20">
                {post.category}
              </span>
              <span className="text-muted-foreground">•</span>
              <span className="flex items-center gap-1 text-muted-foreground">
                <Clock size={13} />
                ~{post.readingTimeMin || 4} min de lecture
              </span>
              {post.wordCount && post.wordCount > 0 ? (
                <>
                  <span className="text-muted-foreground">•</span>
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <FileText size={13} />
                    {post.wordCount.toLocaleString("fr-FR")} mots
                  </span>
                </>
              ) : null}
              <span className="text-muted-foreground">•</span>
              <span className="flex items-center gap-1 text-muted-foreground font-mono">
                <Eye size={13} />
                {post.viewsCount} vues
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-ink tracking-tight leading-tight">
              {post.title}
            </h1>

            <p className="text-base sm:text-lg text-ink-soft leading-relaxed font-medium">
              {post.excerpt}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-border text-xs text-muted-foreground">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-coral-tint text-coral font-bold flex items-center justify-center">
                  {post.authorName ? post.authorName[0] : "S"}
                </div>
                <div>
                  <p className="font-semibold text-ink">{post.authorName}</p>
                  <p className="text-[11px]">
                    Publié le {publishedDateStr}
                    {showUpdated ? ` • Mis à jour le ${updatedDateStr}` : ""}
                  </p>
                </div>
              </div>

              {/* Share Buttons */}
              <div className="flex items-center gap-1.5">
                <a
                  href={getShareUrl("whatsapp")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                  title="Partager sur WhatsApp"
                  aria-label="Partager sur WhatsApp"
                >
                  <MessageCircle size={16} />
                </a>
                <a
                  href={getShareUrl("telegram")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors"
                  title="Partager sur Telegram"
                  aria-label="Partager sur Telegram"
                >
                  <Send size={15} />
                </a>
                <a
                  href={getShareUrl("twitter")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors"
                  title="Partager sur X (Twitter)"
                  aria-label="Partager sur X"
                >
                  <Twitter size={15} />
                </a>
                <button
                  type="button"
                  onClick={copyUrl}
                  className="p-2 rounded-lg border border-border text-muted-foreground hover:bg-ivory-deep transition-colors"
                  title="Copier le lien"
                  aria-label="Copier le lien de l'article"
                >
                  {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                </button>
              </div>
            </div>
          </header>

          {/* Cover Image */}
          {post.coverImage && (
            <figure className="space-y-2">
              <div className="relative h-64 sm:h-[420px] w-full rounded-2xl overflow-hidden border border-border bg-ivory-deep">
                <Image
                  src={post.coverImage}
                  alt={post.coverImageAlt || post.title}
                  fill
                  className="object-cover"
                  priority
                  unoptimized
                />
              </div>
              {post.coverImageAlt && (
                <figcaption className="text-xs text-muted-foreground text-center">
                  {post.coverImageAlt}
                </figcaption>
              )}
            </figure>
          )}

          {/* Table of Contents (Sommaire) */}
          {toc.length >= 2 && (
            <nav
              aria-label="Sommaire de l'article"
              className="rounded-2xl border border-border bg-card p-5 sm:p-6"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-coral flex items-center gap-2 mb-3">
                <List size={15} />
                Sommaire de l&apos;article
              </p>
              <ul className="space-y-1.5 text-sm">
                {toc.map((item) => (
                  <li key={item.id} className={item.level === 3 ? "pl-5" : ""}>
                    <a
                      href={`#${item.id}`}
                      className={`hover:text-coral transition-colors inline-flex items-center gap-2 ${
                        item.level === 2 ? "font-semibold text-ink" : "text-ink-soft text-[13px]"
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-coral/60 shrink-0" />
                      {item.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {/* Rendered Markdown Article Body */}
          <div className="max-w-none">
            <MarkdownRenderer content={post.content} />
          </div>

          {/* Structured FAQ Section matching FAQPage JSON-LD */}
          {faq.length > 0 && (
            <section
              id="faq"
              aria-labelledby="faq-heading"
              className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-4 scroll-mt-24"
            >
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-coral-tint text-coral">
                  <HelpCircle size={18} />
                </div>
                <div>
                  <h2 id="faq-heading" className="text-xl sm:text-2xl font-extrabold text-ink">
                    Questions fréquentes (FAQ)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Réponses rapides aux questions les plus posées sur ce sujet
                  </p>
                </div>
              </div>

              <div className="divide-y divide-border pt-2">
                {faq.map((item, idx) => (
                  <details
                    key={idx}
                    open={idx === 0}
                    className="group py-4 first:pt-2 last:pb-0"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-ink text-sm sm:text-base hover:text-coral transition-colors">
                      <span>{item.question}</span>
                      <ChevronDown
                        size={18}
                        className="shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                      />
                    </summary>
                    <p className="mt-3 text-sm text-ink-soft leading-relaxed pr-6">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* Tags */}
          {tagsList.length > 0 && (
            <div className="pt-6 border-t border-border flex flex-wrap gap-2">
              {tagsList.map((tag, idx) => (
                <span
                  key={idx}
                  className="px-3 py-1 rounded-lg text-xs font-medium bg-ivory-deep text-ink-soft border border-border"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Conversion Box */}
          <div className="rounded-2xl border border-coral/30 bg-coral/5 p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-coral uppercase tracking-wider">
                <Sparkles size={14} />
                Passez à l&apos;action
              </span>
              <h3 className="mt-1 text-xl font-bold text-ink">
                Développez vos réseaux sociaux en Dirhams marocains
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-ink-soft">
                Bénéficiez des meilleurs tarifs au Maroc, d&apos;une livraison rapide et d&apos;un support client dédié 7j/7.
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-3">
              <Link
                href="/register"
                className="px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-coral hover:bg-coral-dark transition-colors shadow-sm"
              >
                Créer un compte
              </Link>
              <Link
                href="/catalogue"
                className="px-5 py-2.5 rounded-lg text-xs font-semibold text-ink bg-card border border-border hover:bg-ivory-deep transition-colors"
              >
                Voir le catalogue
              </Link>
            </div>
          </div>

          {/* Related Posts */}
          {related.length > 0 && (
            <div className="pt-8 border-t border-border space-y-4">
              <h3 className="text-xl font-bold text-ink">Articles similaires</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                {related.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/blog/${rel.slug}`}
                    className="group p-4 rounded-xl border border-border bg-card hover:bg-ivory-deep/40 transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <span className="text-[10px] font-bold text-coral uppercase tracking-wider">
                        {rel.category}
                      </span>
                      <h4 className="mt-1 text-sm font-bold text-ink group-hover:text-coral transition-colors line-clamp-2">
                        {rel.title}
                      </h4>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>~{rel.readingTimeMin || 4} min</span>
                      <ChevronRight size={13} className="group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
