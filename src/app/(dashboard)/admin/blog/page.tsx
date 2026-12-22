"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Newspaper,
  PlusCircle,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  Sparkles,
  SearchCheck,
  Loader2,
} from "lucide-react";

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverImage: string | null;
  category: string;
  tags: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  authorName: string;
  viewsCount: number;
  readingTimeMin?: number;
  seoScore?: number | null;
  gscIndexStatus?: string | null;
  gscSubmittedAt?: string | null;
  createdAt: string;
}

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submittingSitemap, setSubmittingSitemap] = useState(false);
  const [inspectingId, setInspectingId] = useState<string | null>(null);

  const fetchPosts = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ admin: "true" });
      if (searchQuery) params.set("q", searchQuery);
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);

      const res = await fetch(`/api/blog?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Impossible de charger les articles");
      setPosts(data.posts || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, categoryFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPosts();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchPosts]);

  const handleDelete = async (post: BlogPost) => {
    if (!confirm(`Supprimer définitivement l'article "${post.title}" ?`)) return;
    try {
      const res = await fetch(`/api/blog/${post.id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Erreur lors de la suppression");
      }
      setSuccess("Article supprimé avec succès.");
      fetchPosts();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitSitemap = async () => {
    setSubmittingSitemap(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/blog/gsc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit_sitemap" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Impossible de soumettre le sitemap à Search Console.");
      }
      setSuccess(`Sitemap soumis à Google Search Console : ${data.sitemapUrl}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmittingSitemap(false);
    }
  };

  const handleInspect = async (post: BlogPost) => {
    setInspectingId(post.id);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/blog/gsc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect_url", postId: post.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Impossible d'inspecter cette URL.");
      }
      setSuccess(`"${post.title}" — Verdict GSC : ${data.verdict} (${data.coverageState})`);
      fetchPosts();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setInspectingId(null);
    }
  };

  const totalViews = posts.reduce((acc, p) => acc + (p.viewsCount || 0), 0);
  const publishedCount = posts.filter((p) => p.isPublished).length;
  const draftCount = posts.filter((p) => !p.isPublished).length;

  const renderGscBadge = (status?: string | null) => {
    switch (status) {
      case "INDEXED":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            Indexé
          </span>
        );
      case "SUBMITTED":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-info-tint text-info border border-info/20">
            Soumis
          </span>
        );
      case "PENDING":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            En attente
          </span>
        );
      case "NOT_INDEXED":
      case "ERROR":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
            {status === "ERROR" ? "Erreur" : "Non indexé"}
          </span>
        );
      default:
        return <span className="text-[11px] text-muted-foreground">—</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink flex items-center gap-2.5">
            <Newspaper className="h-7 w-7 text-coral" />
            Gestion du Blog SEO &amp; Search Console
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Générez des articles SEO avec Google Gemini IA, photos Nano Banana et suivez leur indexation Search Console.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSubmitSitemap}
            disabled={submittingSitemap}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink bg-card border border-border hover:bg-ivory-deep rounded-lg transition-colors disabled:opacity-50"
          >
            {submittingSitemap ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <RefreshCw size={14} className="text-info" />
            )}
            Soumettre Sitemap GSC
          </button>

          <Link
            href="/admin/blog/nouveau?ai=1"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-coral bg-coral-tint border border-coral/20 hover:bg-coral-tint/80 rounded-lg transition-colors"
          >
            <Sparkles size={14} />
            Générer avec IA
          </Link>

          <Link
            href="/admin/blog/nouveau"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-coral hover:bg-coral-dark rounded-lg transition-colors shadow-sm"
          >
            <PlusCircle size={16} />
            Rédiger un article
          </Link>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError("")} className="text-xs font-bold">
            Fermer
          </button>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
          <span>{success}</span>
          <button onClick={() => setSuccess("")} className="text-xs font-bold">
            Fermer
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Total Articles
          </p>
          <p className="mt-2 text-2xl font-bold text-ink">{posts.length}</p>
        </div>
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Articles Publiés
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{publishedCount}</p>
        </div>
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Brouillons
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-600">{draftCount}</p>
        </div>
        <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Vues Totales
          </p>
          <p className="mt-2 text-2xl font-bold text-coral">
            {totalViews.toLocaleString("fr-FR")}
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-3 rounded-xl border border-border bg-card">
        <div className="relative flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            size={16}
          />
          <input
            type="text"
            placeholder="Rechercher un article par titre, mot-clé SEO..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 w-full rounded-lg border border-border pl-9 pr-3 text-sm bg-background"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 rounded-lg border border-border px-3 text-xs font-medium bg-background"
        >
          <option value="ALL">Toutes les catégories</option>
          <option value="Guides">Guides</option>
          <option value="Instagram">Instagram</option>
          <option value="TikTok">TikTok</option>
          <option value="YouTube">YouTube</option>
          <option value="Facebook">Facebook</option>
          <option value="Stratégie">Stratégie</option>
          <option value="E-commerce">E-commerce</option>
        </select>
      </div>

      {/* Articles Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-ivory-deep border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-6 py-3.5 font-semibold">Article</th>
                <th className="px-4 py-3.5 font-semibold">Catégorie</th>
                <th className="px-4 py-3.5 font-semibold">Statut</th>
                <th className="px-4 py-3.5 font-semibold">SEO</th>
                <th className="px-4 py-3.5 font-semibold">GSC</th>
                <th className="px-4 py-3.5 font-semibold">Vues</th>
                <th className="px-6 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-muted-foreground">
                    Chargement des articles...
                  </td>
                </tr>
              ) : posts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
                    <p className="font-semibold text-ink">Aucun article de blog pour le moment.</p>
                    <p className="text-xs mt-1">
                      Commencez par générer votre premier article SEO avec Google Gemini IA.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Link
                        href="/admin/blog/nouveau?ai=1"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-coral hover:bg-coral-dark rounded-lg transition-colors"
                      >
                        <Sparkles size={14} />
                        Générer avec IA
                      </Link>
                    </div>
                  </td>
                </tr>
              ) : (
                posts.map((post) => {
                  const score = post.seoScore;
                  const scoreClass =
                    score == null
                      ? "bg-slate-100 text-slate-600 border-slate-200"
                      : score >= 85
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : score >= 65
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-red-50 text-red-700 border-red-200";

                  return (
                    <tr key={post.id} className="hover:bg-ivory-deep/40 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {post.coverImage ? (
                            <Image
                              src={post.coverImage}
                              alt={post.title}
                              width={48}
                              height={48}
                              className="h-12 w-12 rounded-lg object-cover border border-border shrink-0"
                              unoptimized
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-ivory-deep border border-border flex items-center justify-center text-muted-foreground shrink-0">
                              <Newspaper size={20} />
                            </div>
                          )}
                          <div>
                            <Link
                              href={`/admin/blog/${post.id}`}
                              className="font-bold text-ink hover:text-coral transition-colors line-clamp-1"
                            >
                              {post.title}
                            </Link>
                            <p className="text-xs text-muted-foreground line-clamp-1">
                              {post.excerpt}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          {post.category}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        {post.isPublished ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <CheckCircle2 size={13} />
                            Publié
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            <Clock size={13} />
                            Brouillon
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border font-mono ${scoreClass}`}
                        >
                          {score != null ? `${score}/100` : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-4">{renderGscBadge(post.gscIndexStatus)}</td>
                      <td className="px-4 py-4 font-mono text-xs font-bold text-ink">
                        {post.viewsCount.toLocaleString("fr-FR")}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {post.isPublished && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleInspect(post)}
                                disabled={inspectingId === post.id}
                                className="p-1.5 text-info hover:bg-info-tint rounded-md transition-colors disabled:opacity-50"
                                title="Inspecter dans Google Search Console"
                              >
                                {inspectingId === post.id ? (
                                  <Loader2 size={15} className="animate-spin" />
                                ) : (
                                  <SearchCheck size={15} />
                                )}
                              </button>
                              <Link
                                href={`/blog/${post.slug}`}
                                target="_blank"
                                className="p-1.5 text-muted-foreground hover:text-coral hover:bg-ivory-deep rounded-md transition-colors"
                                title="Voir l'article public"
                              >
                                <ExternalLink size={15} />
                              </Link>
                            </>
                          )}
                          <Link
                            href={`/admin/blog/${post.id}`}
                            className="p-1.5 text-muted-foreground hover:text-ink hover:bg-ivory-deep rounded-md transition-colors"
                            title="Éditer"
                          >
                            <Edit3 size={15} />
                          </Link>
                          <button
                            onClick={() => handleDelete(post)}
                            className="p-1.5 text-destructive/70 hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                            title="Supprimer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
