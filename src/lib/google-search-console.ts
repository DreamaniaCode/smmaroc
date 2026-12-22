import { google } from "googleapis";
import { db } from "./db";
import { getSiteUrl } from "./blog-seo";

const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters";

export interface SearchConsoleStatus {
  configured: boolean;
  hasCredentials: boolean;
  serviceAccountEmail: string | null;
  siteUrl: string;
  sitemapUrl: string;
  feedUrl: string;
  usingSharedGoogleCredentials: boolean;
}

export interface SearchConsoleSubmitResult {
  ok: boolean;
  siteUrl: string;
  sitemapUrl: string;
  feedSubmitted?: boolean;
  submittedAt: string;
  error?: string;
}

export interface SearchConsoleInspectionResult {
  ok: boolean;
  inspectionUrl: string;
  siteUrl: string;
  verdict: string;
  coverageState: string;
  indexingState: string;
  robotsTxtState: string;
  pageFetchState: string;
  lastCrawlTime: string | null;
  googleCanonical: string | null;
  userCanonical: string | null;
  richResultsVerdict: string | null;
  inspectionResultLink: string | null;
  raw?: unknown;
  error?: string;
}

async function resolveGscConfig() {
  const [gscCredsSetting, sheetsCredsSetting, siteUrlSetting] = await Promise.all([
    db.appSetting.findUnique({ where: { key: "GOOGLE_SEARCH_CONSOLE_CREDENTIALS" } }),
    db.appSetting.findUnique({ where: { key: "GOOGLE_SHEETS_CREDENTIALS" } }),
    db.appSetting.findUnique({ where: { key: "GOOGLE_SEARCH_CONSOLE_SITE_URL" } }),
  ]);

  const gscCredsVal = gscCredsSetting?.value?.trim() || "";
  const sheetsCredsVal = sheetsCredsSetting?.value?.trim() || "";
  const envGscCreds = process.env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS?.trim() || "";
  const envSharedCreds = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || "";

  let rawJson = "";
  let usingSharedGoogleCredentials = false;

  if (gscCredsVal && gscCredsVal !== "••••••••") {
    rawJson = gscCredsVal;
  } else if (envGscCreds) {
    rawJson = envGscCreds;
  } else if (sheetsCredsVal && sheetsCredsVal !== "••••••••") {
    rawJson = sheetsCredsVal;
    usingSharedGoogleCredentials = true;
  } else if (envSharedCreds) {
    rawJson = envSharedCreds;
    usingSharedGoogleCredentials = true;
  }

  const baseUrl = getSiteUrl();
  const configuredSiteUrl =
    siteUrlSetting?.value?.trim() ||
    process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL?.trim() ||
    `${baseUrl}/`;

  return {
    rawJson,
    siteUrl: configuredSiteUrl,
    baseUrl,
    sitemapUrl: `${baseUrl}/sitemap.xml`,
    feedUrl: `${baseUrl}/feed.xml`,
    usingSharedGoogleCredentials,
  };
}

function parseCredentials(rawJson: string): { client_email?: string; [key: string]: unknown } | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson);
    if (parsed && typeof parsed === "object") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function getSearchConsoleClient() {
  const config = await resolveGscConfig();
  const credentials = parseCredentials(config.rawJson);
  if (!credentials) {
    return { client: null, config, credentials: null };
  }

  const auth = new google.auth.GoogleAuth({
    credentials: credentials as Record<string, any>,
    scopes: [GSC_SCOPE],
  });

  const client = google.searchconsole({
    version: "v1",
    auth,
  });

  return { client, config, credentials };
}

export async function getSearchConsoleStatus(): Promise<SearchConsoleStatus> {
  const config = await resolveGscConfig();
  const credentials = parseCredentials(config.rawJson);

  return {
    configured: Boolean(credentials && config.siteUrl),
    hasCredentials: Boolean(credentials),
    serviceAccountEmail: typeof credentials?.client_email === "string" ? credentials.client_email : null,
    siteUrl: config.siteUrl,
    sitemapUrl: config.sitemapUrl,
    feedUrl: config.feedUrl,
    usingSharedGoogleCredentials: config.usingSharedGoogleCredentials,
  };
}

export async function testSearchConsoleConnection(): Promise<{
  ok: boolean;
  siteUrl: string;
  sitemapsCount: number;
  message: string;
}> {
  const { client, config } = await getSearchConsoleClient();
  if (!client) {
    return {
      ok: false,
      siteUrl: config.siteUrl,
      sitemapsCount: 0,
      message:
        "Clé JSON de compte de service Google manquante ou invalide. Configurez-la dans Réglages > Google Search Console.",
    };
  }

  try {
    const res = await client.sitemaps.list({
      siteUrl: config.siteUrl,
    });
    const count = res.data.sitemap?.length ?? 0;
    return {
      ok: true,
      siteUrl: config.siteUrl,
      sitemapsCount: count,
      message: `Connexion Search Console réussie pour ${config.siteUrl} (${count} sitemap(s) enregistré(s)).`,
    };
  } catch (err: any) {
    return {
      ok: false,
      siteUrl: config.siteUrl,
      sitemapsCount: 0,
      message: err?.message || "Échec de la connexion à l'API Google Search Console.",
    };
  }
}

export async function submitSitemapToSearchConsole(): Promise<SearchConsoleSubmitResult> {
  const { client, config } = await getSearchConsoleClient();
  const submittedAt = new Date().toISOString();

  if (!client) {
    return {
      ok: false,
      siteUrl: config.siteUrl,
      sitemapUrl: config.sitemapUrl,
      submittedAt,
      error: "Google Search Console non configuré (clé JSON du compte de service absente).",
    };
  }

  try {
    await client.sitemaps.submit({
      siteUrl: config.siteUrl,
      feedpath: config.sitemapUrl,
    });

    let feedSubmitted = false;
    try {
      await client.sitemaps.submit({
        siteUrl: config.siteUrl,
        feedpath: config.feedUrl,
      });
      feedSubmitted = true;
    } catch {
      // Best effort: some GSC setups prefer sitemap.xml only
    }

    return {
      ok: true,
      siteUrl: config.siteUrl,
      sitemapUrl: config.sitemapUrl,
      feedSubmitted,
      submittedAt,
    };
  } catch (err: any) {
    return {
      ok: false,
      siteUrl: config.siteUrl,
      sitemapUrl: config.sitemapUrl,
      submittedAt,
      error: err?.message || "Erreur lors de la soumission du sitemap à Google Search Console.",
    };
  }
}

export async function inspectUrlInSearchConsole(
  articleUrl: string
): Promise<SearchConsoleInspectionResult> {
  const { client, config } = await getSearchConsoleClient();

  if (!client) {
    return {
      ok: false,
      inspectionUrl: articleUrl,
      siteUrl: config.siteUrl,
      verdict: "UNCONFIGURED",
      coverageState: "Search Console non configuré",
      indexingState: "UNKNOWN",
      robotsTxtState: "UNKNOWN",
      pageFetchState: "UNKNOWN",
      lastCrawlTime: null,
      googleCanonical: null,
      userCanonical: null,
      richResultsVerdict: null,
      inspectionResultLink: null,
      error: "Google Search Console non configuré (clé JSON du compte de service absente).",
    };
  }

  try {
    const response = await client.urlInspection.index.inspect({
      requestBody: {
        inspectionUrl: articleUrl,
        siteUrl: config.siteUrl,
        languageCode: "fr-MA",
      },
    });

    const result = response.data.inspectionResult;
    const indexStatus = result?.indexStatusResult;
    const richResults = result?.richResultsResult;

    return {
      ok: true,
      inspectionUrl: articleUrl,
      siteUrl: config.siteUrl,
      verdict: indexStatus?.verdict || "VERDICT_UNSPECIFIED",
      coverageState: indexStatus?.coverageState || "État inconnu",
      indexingState: indexStatus?.indexingState || "INDEXING_STATE_UNSPECIFIED",
      robotsTxtState: indexStatus?.robotsTxtState || "ROBOTS_TXT_STATE_UNSPECIFIED",
      pageFetchState: indexStatus?.pageFetchState || "PAGE_FETCH_STATE_UNSPECIFIED",
      lastCrawlTime: indexStatus?.lastCrawlTime || null,
      googleCanonical: indexStatus?.googleCanonical || null,
      userCanonical: indexStatus?.userCanonical || null,
      richResultsVerdict: richResults?.verdict || null,
      inspectionResultLink: result?.inspectionResultLink || null,
      raw: result,
    };
  } catch (err: any) {
    return {
      ok: false,
      inspectionUrl: articleUrl,
      siteUrl: config.siteUrl,
      verdict: "ERROR",
      coverageState: "Erreur d'inspection",
      indexingState: "UNKNOWN",
      robotsTxtState: "UNKNOWN",
      pageFetchState: "UNKNOWN",
      lastCrawlTime: null,
      googleCanonical: null,
      userCanonical: null,
      richResultsVerdict: null,
      inspectionResultLink: null,
      error: err?.message || "Impossible d'inspecter l'URL via Google Search Console.",
    };
  }
}

export async function notifySearchConsoleForPost(
  postId: string,
  slug: string
): Promise<SearchConsoleSubmitResult> {
  const result = await submitSitemapToSearchConsole();
  const baseUrl = getSiteUrl();
  const articleUrl = `${baseUrl}/blog/${slug}`;

  try {
    if (result.ok) {
      await db.blogPost.update({
        where: { id: postId },
        data: {
          gscSubmittedAt: new Date(result.submittedAt),
          gscIndexStatus: "SUBMITTED",
          gscLastResult: JSON.stringify({
            type: "sitemap_submit",
            articleUrl,
            sitemapUrl: result.sitemapUrl,
            feedSubmitted: result.feedSubmitted,
            submittedAt: result.submittedAt,
          }),
        },
      });
    } else if (result.error && !result.error.includes("non configuré")) {
      await db.blogPost.update({
        where: { id: postId },
        data: {
          gscIndexStatus: "ERROR",
          gscLastResult: JSON.stringify({
            type: "sitemap_submit_error",
            articleUrl,
            error: result.error,
            attemptedAt: result.submittedAt,
          }),
        },
      });
    }
  } catch (err) {
    console.error("[GSC_POST_UPDATE_ERROR]", err);
  }

  return result;
}
