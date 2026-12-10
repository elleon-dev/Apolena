import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { resolveIntegrationCredential } from "@/lib/integrations-service";

export const dynamic = "force-dynamic";

function getEnvKeyLive(key: string): string {
  const fromProcess = (process.env[key] || "").trim();
  if (fromProcess && !fromProcess.includes("your_")) {
    return fromProcess;
  }
  try {
    const envPath = path.join(process.cwd(), ".env.local");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const match = content.match(new RegExp(`^${key}=(.*)$`, "m"));
      if (match && match[1]) {
        const val = match[1].trim().replace(/^["']|["']$/g, "");
        if (val && !val.includes("your_")) {
          process.env[key] = val;
          return val;
        }
      }
    }
  } catch (e) {}
  return "";
}

export async function GET() {
  const [openaiCred, geminiCred] = await Promise.all([
    resolveIntegrationCredential("openai").catch(() => null),
    resolveIntegrationCredential("gemini").catch(() => null),
  ]);
  const hasOpenAI = Boolean(
    openaiCred
      ? openaiCred.isEnabled && openaiCred.apiKey.length > 5
      : getEnvKeyLive("OPENAI_API_KEY").length > 5,
  );
  const hasGemini = Boolean(
    geminiCred
      ? geminiCred.isEnabled && geminiCred.apiKey.length > 5
      : getEnvKeyLive("GEMINI_API_KEY").length > 5,
  );
  const hasFal = getEnvKeyLive("FAL_KEY").length > 5;

  return NextResponse.json({
    success: true,
    envConfigured: {
      openai: hasOpenAI,
      gemini: hasGemini,
      fal: hasFal,
    },
  });
}
