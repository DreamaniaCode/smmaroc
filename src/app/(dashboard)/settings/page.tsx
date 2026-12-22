"use client";
import { useEffect, useState } from "react";
import {
  Send,
  FileSpreadsheet,
  Save,
  CheckCircle,
  AlertCircle,
  Sparkles,
  Loader2,
  Globe,
  SearchCheck,
  RefreshCw,
} from "lucide-react";

export default function SettingsPage() {
  const [payments, setPayments] = useState<Record<string, string>>({});
  const [telegramToken, setTelegramToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [sheetId, setSheetId] = useState("");
  const [sheetTabName, setSheetTabName] = useState("Orders");
  const [sheetCredentials, setSheetCredentials] = useState("");

  // Google Gemini API settings
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [geminiTextModel, setGeminiTextModel] = useState("gemini-4-hydrogen");
  const [geminiImageModel, setGeminiImageModel] = useState("gemini-nano-banana-2.1");

  // Google Search Console settings
  const [gscSiteUrl, setGscSiteUrl] = useState("https://www.smmaroc.site/");
  const [gscCredentials, setGscCredentials] = useState("");

  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [testSuccess, setTestSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        const s = data.settings || {};
        setPayments(
          Object.fromEntries(
            ["BANK_TRANSFER", "BINANCE_PAY", "PAYPAL"].map((m) => [
              m,
              s["PAYMENT_" + m] ??
                (
                  {
                    BANK_TRANSFER: "007 450 0013991700300104 14",
                    BINANCE_PAY: "13110721",
                    PAYPAL: "transwbox2@gmail.com",
                  } as Record<string, string>
                )[m],
            ])
          )
        );
        if (s.TELEGRAM_BOT_TOKEN) setTelegramToken(s.TELEGRAM_BOT_TOKEN);
        if (s.TELEGRAM_CHAT_ID) setTelegramChatId(s.TELEGRAM_CHAT_ID);
        if (s.GOOGLE_SPREADSHEET_ID) setSheetId(s.GOOGLE_SPREADSHEET_ID);
        if (s.GOOGLE_SHEET_TAB_NAME) setSheetTabName(s.GOOGLE_SHEET_TAB_NAME);
        if (s.GOOGLE_SHEETS_CREDENTIALS) setSheetCredentials(s.GOOGLE_SHEETS_CREDENTIALS);
        if (s.GEMINI_API_KEY) setGeminiApiKey(s.GEMINI_API_KEY);
        if (s.GEMINI_TEXT_MODEL) setGeminiTextModel(s.GEMINI_TEXT_MODEL);
        if (s.GEMINI_IMAGE_MODEL) setGeminiImageModel(s.GEMINI_IMAGE_MODEL);
        if (s.GOOGLE_SEARCH_CONSOLE_SITE_URL) setGscSiteUrl(s.GOOGLE_SEARCH_CONSOLE_SITE_URL);
        if (s.GOOGLE_SEARCH_CONSOLE_CREDENTIALS) {
          setGscCredentials(s.GOOGLE_SEARCH_CONSOLE_CREDENTIALS);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const saveSetting = async (key: string, value: string, silent = false) => {
    setSavingKey(key);
    setError(null);
    if (!silent) setTestSuccess(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Enregistrement impossible");
      if (!silent) setTestSuccess(`Paramètre "${key}" enregistré avec succès !`);
      return true;
    } catch (err: any) {
      setError(err.message);
      return false;
    } finally {
      setSavingKey(null);
    }
  };

  const runActionTest = async (
    actionKey: string,
    payload: Record<string, boolean>,
    fallbackError: string
  ) => {
    setSavingKey(actionKey);
    setError(null);
    setTestSuccess(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || fallbackError);
      }
      setTestSuccess(data.message || "Action réussie !");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingKey(null);
    }
  };

  const extractServiceAccountEmail = (rawJson: string): string | null => {
    if (!rawJson || rawJson === "••••••••") return null;
    try {
      const parsed = JSON.parse(rawJson);
      return typeof parsed?.client_email === "string" ? parsed.client_email : null;
    } catch {
      return null;
    }
  };

  const gscEmail =
    extractServiceAccountEmail(gscCredentials) || extractServiceAccountEmail(sheetCredentials);

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Réglages et intégrations</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configurez les API Google Gemini, Google Search Console, Telegram, Sheets et les moyens de paiement.
        </p>
      </div>

      {testSuccess && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 flex items-center gap-3">
          <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600" />
          <p className="text-sm">{testSuccess}</p>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-danger flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Chargement des paramètres...
        </div>
      ) : (
        <>
          {/* 1. Google Gemini API (Blog SEO & Images IA) */}
          <div className="p-6 rounded-2xl bg-card border border-border space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-coral-tint text-coral border border-coral/20">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">
                  Google Gemini API (Blog SEO &amp; Images IA)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Générez des articles SEO complets avec Google Search Grounding, FAQ structurée, liens internes/externes et photo de couverture Nano Banana 16:9.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                  Clé API Google Gemini (GEMINI_API_KEY)
                </label>
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
                />
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Créez une clé sur Google AI Studio (aistudio.google.com). Stockée de façon sécurisée en base de données (prioritaire sur la variable d&apos;environnement).
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                    Modèle rédaction SEO
                  </label>
                  <select
                    value={geminiTextModel}
                    onChange={(e) => setGeminiTextModel(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink text-xs font-medium"
                  >
                    <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recommandé — Gratuit &amp; Payant)</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Ultra rapide — Gratuit &amp; Payant)</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Léger &amp; haute disponibilité — Gratuit &amp; Payant)</option>
                    <option value="gemini-4-neon">gemini-4-neon (Qualité maximale — Compte facturé uniquement)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                    Modèle photo de couverture (Nano Banana)
                  </label>
                  <select
                    value={geminiImageModel}
                    onChange={(e) => setGeminiImageModel(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink text-xs font-medium"
                  >
                    <option value="gemini-nano-banana-2.1">gemini-nano-banana-2.1 (Recommandé)</option>
                    <option value="gemini-nano-banana-3">gemini-nano-banana-3 (Premium — compte facturé)</option>
                    <option value="gemini-3.1-flash-lite-image">gemini-3.1-flash-lite-image (Ultra rapide)</option>
                  </select>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Les modèles image Nano Banana nécessitent la facturation activée sur Google AI Studio (aistudio.google.com/spend). Sans facturation, l&apos;article texte se génère tout de même et vous pouvez coller une URL d&apos;image.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  runActionTest(
                    "test-gemini",
                    { testGemini: true },
                    "Connexion à Google Gemini API impossible. Vérifiez la clé API."
                  )
                }
                disabled={savingKey !== null || !geminiApiKey}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-ivory-deep hover:bg-secondary text-ink text-xs font-semibold transition border border-border disabled:opacity-50"
              >
                {savingKey === "test-gemini" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-coral" />
                )}
                Tester Gemini API
              </button>

              <button
                type="button"
                onClick={async () => {
                  const ok1 = await saveSetting("GEMINI_API_KEY", geminiApiKey, true);
                  const ok2 = await saveSetting("GEMINI_TEXT_MODEL", geminiTextModel, true);
                  const ok3 = await saveSetting("GEMINI_IMAGE_MODEL", geminiImageModel, true);
                  if (ok1 && ok2 && ok3) {
                    setTestSuccess("Configuration Google Gemini API enregistrée avec succès !");
                  }
                }}
                disabled={savingKey !== null}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-coral hover:bg-coral-dark text-white text-xs font-semibold transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Enregistrer Gemini
              </button>
            </div>
          </div>

          {/* 2. Google Search Console API */}
          <div className="p-6 rounded-2xl bg-card border border-border space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-info-tint text-info border border-info/20">
                <SearchCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">
                  Google Search Console API (Indexation SEO)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Soumission automatique du sitemap XML / flux RSS à chaque publication et inspection d&apos;URL en direct dans Search Console.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-ivory-deep border border-border text-xs text-muted-foreground space-y-2">
              <p className="font-semibold text-ink flex items-center gap-1.5">
                <Globe size={14} className="text-coral" />
                Étapes de configuration rapide :
              </p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Activez <strong>Google Search Console API</strong> dans Google Cloud Console.</li>
                <li>Créez un compte de service et collez sa clé JSON ci-dessous (ou laissez vide pour réutiliser la clé Google Sheets si déjà configurée).</li>
                <li>
                  Ajoutez l&apos;e-mail du compte de service comme <strong>Utilisateur complet / Propriétaire</strong> dans Search Console → Paramètres → Utilisateurs et autorisations.
                </li>
              </ol>
              {gscEmail && (
                <p className="pt-1 font-mono text-[11px] text-coral">
                  Compte de service détecté : {gscEmail}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                  Propriété Search Console (siteUrl)
                </label>
                <input
                  type="text"
                  value={gscSiteUrl}
                  onChange={(e) => setGscSiteUrl(e.target.value)}
                  placeholder="https://www.smmaroc.site/ ou sc-domain:smmaroc.site"
                  className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Doit correspondre exactement à la propriété vérifiée : <code>https://www.smmaroc.site/</code> (préfixe d&apos;URL avec slash final) ou <code>sc-domain:smmaroc.site</code> (propriété domaine).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                  Clé JSON du compte de service Search Console (optionnel si Sheets est déjà rempli)
                </label>
                <textarea
                  rows={5}
                  value={gscCredentials}
                  onChange={(e) => setGscCredentials(e.target.value)}
                  placeholder='{"type": "service_account", "project_id": "...", "private_key": "...", "client_email": "..."}'
                  className="w-full p-4 rounded-xl bg-ivory-deep border border-border text-ink focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    runActionTest(
                      "test-gsc",
                      { testGsc: true },
                      "Échec de connexion à Google Search Console."
                    )
                  }
                  disabled={savingKey !== null}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-ivory-deep hover:bg-secondary text-ink text-xs font-semibold transition border border-border disabled:opacity-50"
                >
                  {savingKey === "test-gsc" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <SearchCheck className="w-3.5 h-3.5 text-info" />
                  )}
                  Tester Search Console
                </button>

                <button
                  type="button"
                  onClick={() =>
                    runActionTest(
                      "submit-gsc",
                      { submitGscSitemap: true },
                      "Impossible de soumettre le sitemap."
                    )
                  }
                  disabled={savingKey !== null}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-ivory-deep hover:bg-secondary text-ink text-xs font-semibold transition border border-border disabled:opacity-50"
                >
                  {savingKey === "submit-gsc" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-coral" />
                  )}
                  Soumettre Sitemap
                </button>
              </div>

              <button
                type="button"
                onClick={async () => {
                  const ok1 = await saveSetting("GOOGLE_SEARCH_CONSOLE_SITE_URL", gscSiteUrl, true);
                  const ok2 = await saveSetting(
                    "GOOGLE_SEARCH_CONSOLE_CREDENTIALS",
                    gscCredentials,
                    true
                  );
                  if (ok1 && ok2) {
                    setTestSuccess("Configuration Google Search Console enregistrée avec succès !");
                  }
                }}
                disabled={savingKey !== null}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-coral hover:bg-coral-dark text-white text-xs font-semibold transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Enregistrer Search Console
              </button>
            </div>
          </div>

          {/* 3. Payment Settings */}
          <section className="p-6 rounded-2xl glass-panel space-y-5">
            <h2 className="font-bold text-ink">Coordonnées de paiement</h2>
            <p className="text-sm text-muted-foreground">
              Renseignez les coordonnées réelles, le bénéficiaire et les instructions. Un champ vide désactive ce moyen de paiement.
            </p>
            {["BANK_TRANSFER", "BINANCE_PAY", "PAYPAL"].map((method) => (
              <div key={method} className="space-y-2">
                <label className="block text-xs font-bold">{method}</label>
                <textarea
                  aria-label={method}
                  value={payments[method] || ""}
                  onChange={(e) => setPayments({ ...payments, [method]: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border p-3 text-sm"
                  placeholder="Bénéficiaire, RIB ou adresse et instructions…"
                />
                <button
                  disabled={savingKey !== null}
                  onClick={() => saveSetting("PAYMENT_" + method, payments[method] || "")}
                  className="primary-gradient px-4 py-2 rounded-xl text-xs"
                >
                  Enregistrer
                </button>
              </div>
            ))}
          </section>

          {/* 4. Telegram Bot Integration */}
          <div className="p-6 rounded-2xl bg-card border border-border space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">Alertes Telegram</h2>
                <p className="text-xs text-muted-foreground">
                  Paramétrez les alertes de solde et de suivi envoyées par votre processus d’automatisation.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                  Jeton du bot Telegram
                </label>
                <input
                  type="password"
                  value={telegramToken}
                  onChange={(e) => setTelegramToken(e.target.value)}
                  placeholder="123456789:ABCdefGHIjklMNO..."
                  className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                  Identifiant du chat ou canal Telegram
                </label>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="e.g. 987654321 or -10012345678"
                  className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() =>
                  runActionTest(
                    "test-tg",
                    { testTelegram: true },
                    "Could not send Telegram test message. Check your Token and Chat ID."
                  )
                }
                disabled={savingKey === "test-tg" || !telegramToken}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-ivory-deep hover:bg-secondary text-ink text-xs font-semibold transition border border-border disabled:opacity-50"
              >
                {savingKey === "test-tg" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-warning" />
                )}
                Tester l’envoi
              </button>

              <button
                onClick={async () => {
                  await saveSetting("TELEGRAM_BOT_TOKEN", telegramToken);
                  await saveSetting("TELEGRAM_CHAT_ID", telegramChatId);
                }}
                disabled={savingKey !== null}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-coral hover:bg-coral-dark text-white text-xs font-semibold transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Enregistrer Telegram
              </button>
            </div>
          </div>

          {/* 5. Google Sheets 2-Way Sync */}
          <div className="p-6 rounded-2xl bg-card border border-border space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-coral border border-emerald-500/20">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">Synchronisation Google Sheets</h2>
                <p className="text-xs text-muted-foreground">
                  Reliez votre feuille au processus d’automatisation pour importer les lignes et mettre à jour leur suivi.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-ivory-deep border border-border text-xs text-muted-foreground space-y-2">
              <p className="font-semibold text-ink">En-têtes recommandés pour la feuille :</p>
              <div className="p-2.5 rounded-lg bg-card border border-border font-mono text-[11px] text-coral overflow-x-auto">
                [A: Timestamp] | [B: Client] | [C: Service Name/ID] | [D: Link] | [E: Quantity] | [F: Status] | [G: Order ID] | [H: Start Count] | [I: Remains]
              </div>
              <p className="text-[11px] text-muted-foreground">
                Tip: Share your Google Sheet with the <code>client_email</code> found in your Google Service Account JSON with &quot;Editor&quot; permissions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                  Identifiant du document Google Sheets
                </label>
                <input
                  type="text"
                  value={sheetId}
                  onChange={(e) => setSheetId(e.target.value)}
                  placeholder="e.g. 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                  className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                  Nom de l’onglet
                </label>
                <input
                  type="text"
                  value={sheetTabName}
                  onChange={(e) => setSheetTabName(e.target.value)}
                  placeholder="Orders"
                  className="w-full px-4 py-2.5 rounded-xl bg-ivory-deep border border-border text-ink placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink uppercase tracking-wider mb-2">
                Clé JSON du compte de service Google
              </label>
              <textarea
                rows={5}
                value={sheetCredentials}
                onChange={(e) => setSheetCredentials(e.target.value)}
                placeholder='{"type": "service_account", "project_id": "...", "private_key": "...", "client_email": "..."}'
                className="w-full p-4 rounded-xl bg-ivory-deep border border-border text-ink placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-coral text-xs font-mono"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={async () => {
                  await saveSetting("GOOGLE_SPREADSHEET_ID", sheetId);
                  await saveSetting("GOOGLE_SHEET_TAB_NAME", sheetTabName);
                  await saveSetting("GOOGLE_SHEETS_CREDENTIALS", sheetCredentials);
                }}
                disabled={savingKey !== null}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-coral hover:bg-coral-dark text-white text-xs font-semibold transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Enregistrer Google Sheets
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
