"use client";

import React from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ExternalLink } from "lucide-react";
import { getSiteUrl, headingId, isInternalUrl } from "@/lib/blog-seo";

interface MarkdownRendererProps {
  content: string;
}

function getNodeText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getNodeText).join("");
  if (React.isValidElement(node)) {
    return getNodeText((node.props as { children?: React.ReactNode })?.children);
  }
  return "";
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const siteUrl = getSiteUrl();
  const seenIds = new Map<string, number>();

  const nextHeadingId = (children: React.ReactNode) => {
    const base = headingId(getNodeText(children));
    const count = seenIds.get(base) ?? 0;
    seenIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  return (
    <div className="space-y-4 text-ink text-base sm:text-[17px] leading-[1.8]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h2
              id={nextHeadingId(children)}
              className="mt-10 mb-4 scroll-mt-24 text-2xl sm:text-3xl font-extrabold tracking-tight text-ink border-b border-border pb-2"
            >
              {children}
            </h2>
          ),
          h2: ({ children }) => (
            <h2
              id={nextHeadingId(children)}
              className="mt-10 mb-4 scroll-mt-24 text-2xl sm:text-[26px] font-extrabold tracking-tight text-ink border-b border-border/70 pb-2"
            >
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3
              id={nextHeadingId(children)}
              className="mt-7 mb-3 scroll-mt-24 text-xl sm:text-[21px] font-bold tracking-tight text-ink"
            >
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-5 mb-2 text-base sm:text-lg font-bold text-ink">{children}</h4>
          ),
          p: ({ children }) => <p className="my-4 text-ink-soft leading-[1.8]">{children}</p>,
          ul: ({ children }) => (
            <ul className="my-4 list-disc space-y-2 pl-6 text-ink-soft marker:text-coral">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-4 list-decimal space-y-2 pl-6 text-ink-soft marker:font-semibold marker:text-coral">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-relaxed pl-1">{children}</li>,
          strong: ({ children }) => <strong className="font-bold text-ink">{children}</strong>,
          em: ({ children }) => <em className="italic text-ink-soft">{children}</em>,
          blockquote: ({ children }) => (
            <blockquote className="my-6 rounded-r-xl border-l-4 border-coral bg-coral-tint/45 px-5 py-4 text-ink italic">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-8 border-border" />,
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className?.includes("language-"));
            if (isBlock) {
              return (
                <code
                  className="block w-full overflow-x-auto rounded-xl bg-ink p-4 text-xs sm:text-sm font-mono text-ivory leading-relaxed"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded-md bg-ivory-deep px-1.5 py-0.5 text-[0.9em] font-mono text-coral-dark border border-border/60"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-6 overflow-x-auto rounded-xl">{children}</pre>,
          table: ({ children }) => (
            <div className="my-6 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-ivory-deep border-b border-border">{children}</thead>,
          th: ({ children }) => (
            <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => <td className="px-4 py-3 text-ink-soft border-t border-border/70">{children}</td>,
          a: ({ href, children }) => {
            const url = (href || "").trim();
            if (!url) return <span>{children}</span>;

            if (isInternalUrl(url, siteUrl) || url.startsWith("#")) {
              let internalHref = url;
              if (/^https?:\/\//i.test(url)) {
                try {
                  const parsed = new URL(url);
                  internalHref = parsed.pathname + parsed.search + parsed.hash;
                } catch {
                  internalHref = url;
                }
              }
              return (
                <Link
                  href={internalHref}
                  className="font-semibold text-coral underline decoration-coral/40 underline-offset-4 hover:text-coral-dark hover:decoration-coral transition-colors"
                >
                  {children}
                </Link>
              );
            }

            return (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-baseline gap-1 font-semibold text-info underline decoration-info/40 underline-offset-4 hover:opacity-80 transition-opacity"
              >
                <span>{children}</span>
                <ExternalLink size={12} className="inline shrink-0 translate-y-[1px]" aria-hidden="true" />
              </a>
            );
          },
          img: ({ src, alt }) => (
            <figure className="my-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src || ""}
                alt={alt || "Illustration article SMMaroc"}
                loading="lazy"
                className="w-full rounded-xl border border-border object-cover"
              />
              {alt && (
                <figcaption className="mt-2 text-center text-xs text-muted-foreground italic">
                  {alt}
                </figcaption>
              )}
            </figure>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
