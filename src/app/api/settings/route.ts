import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isAdmin, verifySessionToken } from "@/lib/auth";
import { sendTelegramAlert } from "@/lib/telegram";
import { testGeminiConnection } from "@/lib/google-blog-generator";
import {
  submitSitemapToSearchConsole,
  testSearchConsoleConnection,
} from "@/lib/google-search-console";

function isSensitiveSettingKey(key: string): boolean {
  return (
    key.includes("TOKEN") ||
    key.includes("CREDENTIALS") ||
    key.includes("SECRET") ||
    key.includes("API_KEY")
  );
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role === "USER") {
    return NextResponse.json({ error: "Accès administrateur requis" }, { status: 403 });
  }

  const settings = await db.appSetting.findMany();
  const settingsMap: Record<string, string> = {};
  const adminAccess = isAdmin(session.role);

  for (const s of settings) {
    if (!adminAccess && isSensitiveSettingKey(s.key)) {
      settingsMap[s.key] = "••••••••";
    } else {
      settingsMap[s.key] = s.value;
    }
  }

  return NextResponse.json({ settings: settingsMap, role: session.role });
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get("smm_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (!session || !isAdmin(session.role)) {
    return NextResponse.json({ error: "Only admins can change settings" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { key, value, testTelegram, testGemini, testGsc, submitGscSitemap } = body;

    if (testTelegram) {
      const ok = await sendTelegramAlert("🚀 <b>SMM Panel:</b> Telegram notification test successful!");
      return NextResponse.json({ success: ok, tested: true });
    }

    if (testGemini) {
      const result = await testGeminiConnection();
      return NextResponse.json({ success: result.ok, tested: true, ...result });
    }

    if (testGsc) {
      const result = await testSearchConsoleConnection();
      return NextResponse.json({ success: result.ok, tested: true, ...result });
    }

    if (submitGscSitemap) {
      const result = await submitSitemapToSearchConsole();
      return NextResponse.json({ success: result.ok, tested: true, ...result });
    }

    if (!key) {
      return NextResponse.json({ error: "Setting key is required" }, { status: 400 });
    }

    const stringVal = String(value ?? "");
    // Don't overwrite a real secret with masked placeholder
    if (isSensitiveSettingKey(key) && stringVal === "••••••••") {
      return NextResponse.json({ success: true, key, skippedMasked: true });
    }

    await db.appSetting.upsert({
      where: { key },
      update: { value: stringVal },
      create: { key, value: stringVal },
    });

    return NextResponse.json({ success: true, key, value: isSensitiveSettingKey(key) ? "saved" : stringVal });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update setting" },
      { status: 500 }
    );
  }
}
