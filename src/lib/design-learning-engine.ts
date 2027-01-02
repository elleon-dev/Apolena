import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { resolveIntegrationCredential } from "@/lib/integrations-service";
import type { QualityBreakdown } from "@/lib/ai-quality-judge";

export type LearningSignalSource =
  | "storefront"
  | "retry"
  | "admin_test"
  | "admin_feedback"
  | "purchase";

export type AdminFeedbackTag =
  | "no_match_pet"
  | "bad_proportions"
  | "invented_accessory"
  | "sample_fur_bleed"
  | "cropped_ears"
  | "too_dark"
  | "wrong_style"
  | "wrong_layout";

export interface DesignLearningSignalEntry {
  ts: string;
  source: LearningSignalSource;
  score?: number | null;
  breakdown?: QualityBreakdown | null;
  correctionNote?: string | null;
  wasAutoRetried?: boolean;
  verdict?: "approve" | "improve";
  tags?: AdminFeedbackTag[];
  adminNote?: string | null;
}

export interface DesignLearningProfileDTO {
  templateSlug: string;
  totalRuns: number;
  avgScore: number;
  avgPetFidelity: number;
  avgProportions: number;
  avgCharacterMatch: number;
  avgFraming: number;
  retryCount: number;
  approvalCount: number;
  purchaseCount: number;
  baselineAvgScore: number | null;
  postRuleRuns: number;
  postRuleAvg: number | null;
  activeRules: string[];
  ruleSource: "none" | "auto_distilled" | "admin_feedback" | "hybrid";
  lastDistilledAt: string | null;
}

export const ADMIN_FEEDBACK_TAG_RULES: Record<AdminFeedbackTag, string> = {
  no_match_pet:
    "Strictly preserve the customer pet's exact species, snout geometry, eye iris color, ear shape, and every unique facial marking from the customer's reference photo(s).",
  bad_proportions:
    "Maintain 100% realistic head-to-neck and head-to-shoulder proportions matching natural anatomy — never draw an oversized head or shrunken torso.",
  invented_accessory:
    "Render ONLY clothing, collars, or accessories visibly present in the design template — strictly never invent collars, medallions, jewelry, or hats.",
  sample_fur_bleed:
    "Paint 100% the customer pet's own natural coat color, fur length, and chest/shoulder fur — strictly never graft the sample animal's fur coat from the design template.",
  cropped_ears:
    "Leave comfortable open background headroom above the highest ear tip or headwear matching the design template's framing so heads and ears are never awkwardly cropped.",
  too_dark:
    "Preserve the exact bright, luminous color palette and ambient lighting of the design template — never darken the background or add gloomy shadows.",
  wrong_style:
    "Mirror the exact artistic rendering medium, brushwork, grain, and color finish of the design template without switching to another medium.",
  wrong_layout:
    "Strictly reproduce the exact layout, camera lens/perspective, and multi-panel structure of the design template (e.g., 2x2 4-panel photobooth grid with white dividers, 3-panel strip, or wide-angle close-up) — never collapse a collage into a single portrait.",
};

const MAX_RECENT_SIGNALS = 20;
const MAX_ACTIVE_RULES = 3;
const DIRECTIVE_CACHE_TTL_MS = 10 * 60 * 1000;
const AUTO_ROLLBACK_MIN_RUNS = 3;
const AUTO_ROLLBACK_DROP_THRESHOLD = 0.35;

const directiveCache = new Map<
  string,
  { directives: string | null; expiresAt: number }
>();

export function invalidateDesignLearningCache(templateSlug?: string): void {
  if (!templateSlug) {
    directiveCache.clear();
    return;
  }
  directiveCache.delete(templateSlug.trim().toLowerCase());
}

export function computeRollingAverage(
  prevAvg: number,
  prevCount: number,
  nextValue: number,
): number {
  const safePrevCount = Math.max(0, Math.floor(prevCount));
  if (safePrevCount === 0) return round2(nextValue);
  const total = prevAvg * safePrevCount + nextValue;
  return round2(total / (safePrevCount + 1));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function shouldRollbackLearnedRules(params: {
  baselineAvg: number | null;
  postRuleAvg: number | null;
  postRuleRuns: number;
}): boolean {
  const { baselineAvg, postRuleAvg, postRuleRuns } = params;
  if (
    baselineAvg === null ||
    postRuleAvg === null ||
    postRuleRuns < AUTO_ROLLBACK_MIN_RUNS
  ) {
    return false;
  }
  return postRuleAvg < baselineAvg - AUTO_ROLLBACK_DROP_THRESHOLD;
}

export function deriveDeterministicRulesFromSignals(params: {
  avgPetFidelity: number;
  avgProportions: number;
  avgCharacterMatch: number;
  avgFraming: number;
  totalRuns: number;
  signals: DesignLearningSignalEntry[];
}): string[] {
  const {
    avgPetFidelity,
    avgProportions,
    avgCharacterMatch,
    avgFraming,
    totalRuns,
    signals,
  } = params;

  const rules: string[] = [];
  const pushRule = (rule: string) => {
    const clean = rule.trim();
    if (!clean) return;
    if (!rules.includes(clean) && rules.length < MAX_ACTIVE_RULES) {
      rules.push(clean);
    }
  };

  // 1. Prioritize explicit admin feedback tags (most recent first)
  const tagCounts = new Map<AdminFeedbackTag, number>();
  for (const sig of [...signals].reverse()) {
    if (Array.isArray(sig.tags)) {
      for (const tag of sig.tags) {
        if (ADMIN_FEEDBACK_TAG_RULES[tag]) {
          tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
        }
      }
    }
  }
  const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]);
  for (const [tag] of sortedTags) {
    pushRule(ADMIN_FEEDBACK_TAG_RULES[tag]);
  }

  // 2. Include concrete recurring metric weaknesses once >= 2 runs exist
  if (totalRuns >= 2) {
    if (avgPetFidelity > 0 && avgPetFidelity < 7.6) {
      pushRule(ADMIN_FEEDBACK_TAG_RULES.no_match_pet);
    }
    if (avgProportions > 0 && avgProportions < 7.5) {
      pushRule(ADMIN_FEEDBACK_TAG_RULES.bad_proportions);
    }
    if (avgCharacterMatch > 0 && avgCharacterMatch < 7.5) {
      pushRule(ADMIN_FEEDBACK_TAG_RULES.wrong_style);
    }
    if (avgFraming > 0 && avgFraming < 7.5) {
      pushRule(ADMIN_FEEDBACK_TAG_RULES.cropped_ears);
    }
  }

  return rules.slice(0, MAX_ACTIVE_RULES);
}

export function sanitizeLearnedDirective(rule: string): string {
  return String(rule || "")
    .replace(/\bIMAGE\s*B\b/gi, "the design template")
    .replace(/\bIMAGE\s*A\b/gi, "the customer's photo")
    .replace(/\bIMAGE\s*C\b/gi, "the generated portrait")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatLearnedRulesPromptBlock(rules: string[]): string | null {
  const clean = rules
    .map((r) => sanitizeLearnedDirective(r))
    .filter((r) => r.length >= 10)
    .slice(0, MAX_ACTIVE_RULES);
  if (clean.length === 0) return null;
  return [
    "LEARNED DESIGN-SPECIFIC QUALITY OPTIMIZATIONS (AUTO-CALIBRATED FROM PAST RESULTS):",
    ...clean.map((r, idx) => `${idx + 1}. ${r}`),
  ].join("\n");
}

function parseJsonArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

interface RawLearningProfileRow {
  template_slug: string;
  total_runs: number | string;
  avg_score: number | string;
  avg_pet_fidelity: number | string;
  avg_proportions: number | string;
  avg_character_match: number | string;
  avg_framing: number | string;
  retry_count: number | string;
  approval_count: number | string;
  purchase_count: number | string;
  baseline_avg_score: number | string | null;
  post_rule_runs: number | string;
  post_rule_avg: number | string | null;
  active_rules: unknown;
  rule_source: string;
  recent_signals: unknown;
  last_distilled_at: Date | string | null;
}

interface UpsertLearningProfileInput {
  template_slug: string;
  total_runs: number;
  avg_score: number;
  avg_pet_fidelity: number;
  avg_proportions: number;
  avg_character_match: number;
  avg_framing: number;
  retry_count: number;
  approval_count: number;
  purchase_count: number;
  baseline_avg_score: number | null;
  post_rule_runs: number;
  post_rule_avg: number | null;
  active_rules: string[];
  rule_source: string;
  recent_signals: DesignLearningSignalEntry[];
  last_distilled_at: Date | null;
}

function getLearningDelegate() {
  return (
    prisma as unknown as {
      designLearningProfile?: typeof prisma.designLearningProfile;
    }
  ).designLearningProfile;
}

async function dbFindProfile(
  slug: string,
): Promise<RawLearningProfileRow | null> {
  const delegate = getLearningDelegate();
  if (delegate) {
    return (await delegate.findUnique({
      where: { template_slug: slug },
    })) as unknown as RawLearningProfileRow | null;
  }
  const rows = await prisma.$queryRaw<RawLearningProfileRow[]>`
    SELECT *
    FROM "design_learning_profiles"
    WHERE "template_slug" = ${slug}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

async function dbUpsertProfile(
  data: UpsertLearningProfileInput,
): Promise<RawLearningProfileRow> {
  const delegate = getLearningDelegate();
  if (delegate) {
    return (await delegate.upsert({
      where: { template_slug: data.template_slug },
      create: {
        template_slug: data.template_slug,
        total_runs: data.total_runs,
        avg_score: data.avg_score,
        avg_pet_fidelity: data.avg_pet_fidelity,
        avg_proportions: data.avg_proportions,
        avg_character_match: data.avg_character_match,
        avg_framing: data.avg_framing,
        retry_count: data.retry_count,
        approval_count: data.approval_count,
        purchase_count: data.purchase_count,
        baseline_avg_score: data.baseline_avg_score,
        post_rule_runs: data.post_rule_runs,
        post_rule_avg: data.post_rule_avg,
        active_rules: data.active_rules,
        rule_source: data.rule_source,
        recent_signals: data.recent_signals as any,
        last_distilled_at: data.last_distilled_at,
      },
      update: {
        total_runs: data.total_runs,
        avg_score: data.avg_score,
        avg_pet_fidelity: data.avg_pet_fidelity,
        avg_proportions: data.avg_proportions,
        avg_character_match: data.avg_character_match,
        avg_framing: data.avg_framing,
        retry_count: data.retry_count,
        approval_count: data.approval_count,
        purchase_count: data.purchase_count,
        baseline_avg_score: data.baseline_avg_score,
        post_rule_runs: data.post_rule_runs,
        post_rule_avg: data.post_rule_avg,
        active_rules: data.active_rules,
        rule_source: data.rule_source,
        recent_signals: data.recent_signals as any,
        last_distilled_at: data.last_distilled_at,
      },
    })) as unknown as RawLearningProfileRow;
  }

  const activeRulesJson = JSON.stringify(data.active_rules);
  const recentSignalsJson = JSON.stringify(data.recent_signals);
  const rows = await prisma.$queryRaw<RawLearningProfileRow[]>`
    INSERT INTO "design_learning_profiles" (
      "template_slug",
      "total_runs",
      "avg_score",
      "avg_pet_fidelity",
      "avg_proportions",
      "avg_character_match",
      "avg_framing",
      "retry_count",
      "approval_count",
      "purchase_count",
      "baseline_avg_score",
      "post_rule_runs",
      "post_rule_avg",
      "active_rules",
      "rule_source",
      "recent_signals",
      "last_distilled_at",
      "updated_at"
    ) VALUES (
      ${data.template_slug},
      ${data.total_runs},
      ${data.avg_score},
      ${data.avg_pet_fidelity},
      ${data.avg_proportions},
      ${data.avg_character_match},
      ${data.avg_framing},
      ${data.retry_count},
      ${data.approval_count},
      ${data.purchase_count},
      ${data.baseline_avg_score},
      ${data.post_rule_runs},
      ${data.post_rule_avg},
      ${activeRulesJson}::jsonb,
      ${data.rule_source},
      ${recentSignalsJson}::jsonb,
      ${data.last_distilled_at},
      NOW()
    )
    ON CONFLICT ("template_slug") DO UPDATE SET
      "total_runs" = EXCLUDED."total_runs",
      "avg_score" = EXCLUDED."avg_score",
      "avg_pet_fidelity" = EXCLUDED."avg_pet_fidelity",
      "avg_proportions" = EXCLUDED."avg_proportions",
      "avg_character_match" = EXCLUDED."avg_character_match",
      "avg_framing" = EXCLUDED."avg_framing",
      "retry_count" = EXCLUDED."retry_count",
      "approval_count" = EXCLUDED."approval_count",
      "purchase_count" = EXCLUDED."purchase_count",
      "baseline_avg_score" = EXCLUDED."baseline_avg_score",
      "post_rule_runs" = EXCLUDED."post_rule_runs",
      "post_rule_avg" = EXCLUDED."post_rule_avg",
      "active_rules" = EXCLUDED."active_rules",
      "rule_source" = EXCLUDED."rule_source",
      "recent_signals" = EXCLUDED."recent_signals",
      "last_distilled_at" = EXCLUDED."last_distilled_at",
      "updated_at" = NOW()
    RETURNING *
  `;
  return rows[0];
}

async function dbIncrementPurchase(slug: string): Promise<void> {
  const delegate = getLearningDelegate();
  if (delegate) {
    await delegate.upsert({
      where: { template_slug: slug },
      create: {
        template_slug: slug,
        purchase_count: 1,
      },
      update: {
        purchase_count: { increment: 1 },
      },
    });
    return;
  }
  await prisma.$executeRaw`
    INSERT INTO "design_learning_profiles" ("template_slug", "purchase_count", "updated_at")
    VALUES (${slug}, 1, NOW())
    ON CONFLICT ("template_slug") DO UPDATE SET
      "purchase_count" = "design_learning_profiles"."purchase_count" + 1,
      "updated_at" = NOW()
  `;
}

async function dbResetProfileRules(
  slug: string,
): Promise<RawLearningProfileRow | null> {
  const delegate = getLearningDelegate();
  if (delegate) {
    const existing = await delegate.findUnique({
      where: { template_slug: slug },
    });
    if (!existing) return null;
    return (await delegate.update({
      where: { template_slug: slug },
      data: {
        active_rules: [],
        rule_source: "none",
        baseline_avg_score: null,
        post_rule_runs: 0,
        post_rule_avg: null,
      },
    })) as unknown as RawLearningProfileRow;
  }
  const rows = await prisma.$queryRaw<RawLearningProfileRow[]>`
    UPDATE "design_learning_profiles"
    SET
      "active_rules" = '[]'::jsonb,
      "rule_source" = 'none',
      "baseline_avg_score" = NULL,
      "post_rule_runs" = 0,
      "post_rule_avg" = NULL,
      "updated_at" = NOW()
    WHERE "template_slug" = ${slug}
    RETURNING *
  `;
  return rows[0] ?? null;
}

async function dbListProfiles(): Promise<RawLearningProfileRow[]> {
  const delegate = getLearningDelegate();
  if (delegate) {
    return (await delegate.findMany({
      orderBy: [{ total_runs: "desc" }, { avg_score: "desc" }],
      take: 250,
    })) as unknown as RawLearningProfileRow[];
  }
  return await prisma.$queryRaw<RawLearningProfileRow[]>`
    SELECT *
    FROM "design_learning_profiles"
    ORDER BY "total_runs" DESC, "avg_score" DESC
    LIMIT 250
  `;
}

function mapRowToDTO(row: any): DesignLearningProfileDTO {
  return {
    templateSlug: row.template_slug,
    totalRuns: Number(row.total_runs || 0),
    avgScore: Number(row.avg_score || 0),
    avgPetFidelity: Number(row.avg_pet_fidelity || 0),
    avgProportions: Number(row.avg_proportions || 0),
    avgCharacterMatch: Number(row.avg_character_match || 0),
    avgFraming: Number(row.avg_framing || 0),
    retryCount: Number(row.retry_count || 0),
    approvalCount: Number(row.approval_count || 0),
    purchaseCount: Number(row.purchase_count || 0),
    baselineAvgScore:
      row.baseline_avg_score !== null && row.baseline_avg_score !== undefined
        ? Number(row.baseline_avg_score)
        : null,
    postRuleRuns: Number(row.post_rule_runs || 0),
    postRuleAvg:
      row.post_rule_avg !== null && row.post_rule_avg !== undefined
        ? Number(row.post_rule_avg)
        : null,
    activeRules: parseJsonArray<string>(row.active_rules),
    ruleSource: (row.rule_source || "none") as DesignLearningProfileDTO["ruleSource"],
    lastDistilledAt: row.last_distilled_at
      ? new Date(row.last_distilled_at).toISOString()
      : null,
  };
}

/**
 * Síntesis ligera con `gpt-4o-mini` (~$0.0001 en background) para destilar
 * 1 a 3 reglas quirúrgicas y concisas específicas para un diseño a partir de
 * sus señales recientes (notas del Quality Judge + feedback del admin).
 */
async function distillRulesWithOpenAI(params: {
  templateSlug: string;
  stats: {
    totalRuns: number;
    avgScore: number;
    avgPetFidelity: number;
    avgProportions: number;
    avgCharacterMatch: number;
    avgFraming: number;
    retryCount: number;
  };
  signals: DesignLearningSignalEntry[];
  existingRules: string[];
}): Promise<string[] | null> {
  try {
    const [geminiCred, openaiCred] = await Promise.all([
      resolveIntegrationCredential("gemini").catch(() => null),
      resolveIntegrationCredential("openai").catch(() => null),
    ]);
    const geminiKey = (
      geminiCred ? geminiCred.apiKey : process.env.GEMINI_API_KEY?.trim() || ""
    ).trim();
    const openaiKey = (
      openaiCred ? openaiCred.apiKey : process.env.OPENAI_API_KEY?.trim() || ""
    ).trim();
    const hasGemini = Boolean(
      geminiKey &&
        !geminiKey.includes("your_") &&
        (geminiCred ? geminiCred.isEnabled : true),
    );
    const hasOpenAI = Boolean(
      openaiKey &&
        !openaiKey.includes("your_") &&
        (openaiCred ? openaiCred.isEnabled : true),
    );
    if (!hasGemini && !hasOpenAI) {
      return null;
    }

    const compactNotes = params.signals
      .slice(-10)
      .map((s) => {
        const parts: string[] = [`source=${s.source}`];
        if (typeof s.score === "number") parts.push(`score=${s.score}`);
        if (s.breakdown) {
          parts.push(
            `fid=${s.breakdown.petFidelity},prop=${s.breakdown.proportions},match=${s.breakdown.characterMatch},frame=${s.breakdown.framing}`,
          );
        }
        if (s.tags?.length) parts.push(`tags=[${s.tags.join(",")}]`);
        if (s.adminNote) parts.push(`admin="${s.adminNote}"`);
        if (s.correctionNote) parts.push(`judge="${s.correctionNote}"`);
        return `- ${parts.join(" | ")}`;
      })
      .join("\n");

    const prompt = `You are a prompt-optimization engineer for Apolena (custom pet & owner fine-art portrait studio).
Analyze recent generation quality telemetry for design "${params.templateSlug}":
Stats: runs=${params.stats.totalRuns}, avgScore=${params.stats.avgScore}/10, petFidelity=${params.stats.avgPetFidelity}, proportions=${params.stats.avgProportions}, sceneMatch=${params.stats.avgCharacterMatch}, framing=${params.stats.avgFraming}, retries=${params.stats.retryCount}.
Previous active rules: ${JSON.stringify(params.existingRules)}

Recent signals:
${compactNotes}

Distill 1 to 3 ultra-specific, actionable English prompt directives (max 24 words each) that fix the recurring issues for THIS design WITHOUT breaking species-neutrality, WITHOUT forcing oil painting on non-oil designs, and WITHOUT inventing clothing/collars.
NEVER reference raw internal labels like "IMAGE A", "IMAGE B", "IMAGE C", "Image 1", or "Image 2" — ALWAYS refer to "the design template" and "the customer's photo(s)".
Whenever an explicit admin improvement note (admin="...") or admin tag is present in Recent signals, you MUST include a crystal-clear English directive fixing that exact admin note (translate Spanish admin notes into concise, unambiguous English image-generation rules, e.g., preserving a 2x2 4-panel photobooth grid or wide-angle foreshortened noses).
Only return {"rules": []} if performance is already consistently >= 8.4 across all metrics AND no admin improvement feedback exists.
Return STRICT JSON: { "rules": ["...", "..."] }`;

    const parseRules = (rawContent: string): string[] | null => {
      const cleaned = rawContent
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned);
      if (!Array.isArray(parsed.rules)) return null;
      return parsed.rules
        .map((r: unknown) => sanitizeLearnedDirective(String(r || "")))
        .filter((r: string) => r.length >= 12 && r.length <= 220)
        .slice(0, MAX_ACTIVE_RULES);
    };

    // 1. Primario: Gemini Flash Lite (mismo proveedor principal que el motor v2)
    if (hasGemini) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.15,
                maxOutputTokens: 260,
                responseMimeType: "application/json",
                thinkingConfig: { thinkingBudget: 0 },
              },
            }),
          },
        );
        if (res.ok) {
          const json = await res.json();
          const content = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (content) {
            const rules = parseRules(content);
            if (rules) return rules;
          }
        }
      } catch {
        // Fall through cleanly to emergency OpenAI backup
      } finally {
        clearTimeout(timer);
      }
    }

    // 2. Respaldo de emergencia: OpenAI gpt-4o-mini
    if (hasOpenAI) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: "gpt-4o-mini",
            temperature: 0.15,
            max_tokens: 220,
            response_format: { type: "json_object" },
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (!res.ok) return null;
        const json = await res.json();
        const content = json?.choices?.[0]?.message?.content?.trim();
        if (!content) return null;
        return parseRules(content);
      } finally {
        clearTimeout(timer);
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Obtiene las directivas aprendidas para inyectar al prompt de generación.
 * O(1) por PK `template_slug` con caché en memoria (10 min TTL) = 0 ms en caliente.
 */
export async function getLearnedDesignDirectives(
  templateSlug: string,
): Promise<string | null> {
  const slug = String(templateSlug || "").trim().toLowerCase();
  if (!slug || !isDatabaseConfigured()) return null;

  const cached = directiveCache.get(slug);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.directives;
  }

  try {
    const profile = await dbFindProfile(slug);
    const rules = parseJsonArray<string>(profile?.active_rules);
    const directives = formatLearnedRulesPromptBlock(rules);
    directiveCache.set(slug, {
      directives,
      expiresAt: Date.now() + DIRECTIVE_CACHE_TTL_MS,
    });
    return directives;
  } catch (err) {
    console.warn("[DesignLearning getLearnedDesignDirectives]:", err);
    return null;
  }
}

export async function getLearnedDesignProfile(
  templateSlug: string,
): Promise<DesignLearningProfileDTO | null> {
  const slug = String(templateSlug || "").trim().toLowerCase();
  if (!slug || !isDatabaseConfigured()) return null;

  try {
    const row = await dbFindProfile(slug);
    return row ? mapRowToDTO(row) : null;
  } catch (err) {
    console.warn("[DesignLearning getLearnedDesignProfile]:", err);
    return null;
  }
}

/**
 * Registra una señal de generación completada (tienda, reintento o prueba en Dashboard),
 * ejecuta auto-validación/rollback de reglas activas y destila nuevas reglas en background
 * cuando detecta debilidades recurrentes. Diseñado para ejecutarse fire-and-forget.
 */
export async function recordDesignGenerationSignal(params: {
  templateSlug: string;
  source: "storefront" | "retry" | "admin_test";
  qualityScore?: number | null;
  qualityBreakdown?: QualityBreakdown | null;
  correctionNote?: string | null;
  wasAutoRetried?: boolean;
}): Promise<void> {
  const slug = String(params.templateSlug || "").trim().toLowerCase();
  if (!slug || slug === "custom-reference" || !isDatabaseConfigured()) return;

  try {
    const existing = await dbFindProfile(slug);

    const prevRuns = existing ? Number(existing.total_runs || 0) : 0;
    const score =
      typeof params.qualityScore === "number" &&
      Number.isFinite(params.qualityScore) &&
      params.qualityScore > 0
        ? params.qualityScore
        : null;
    const bd = params.qualityBreakdown || null;

    const nextTotalRuns = prevRuns + 1;
    const nextAvgScore =
      score !== null
        ? computeRollingAverage(Number(existing?.avg_score || 0), prevRuns, score)
        : Number(existing?.avg_score || 0);
    const nextAvgFid =
      bd && bd.petFidelity > 0
        ? computeRollingAverage(
            Number(existing?.avg_pet_fidelity || 0),
            prevRuns,
            bd.petFidelity,
          )
        : Number(existing?.avg_pet_fidelity || 0);
    const nextAvgProp =
      bd && bd.proportions > 0
        ? computeRollingAverage(
            Number(existing?.avg_proportions || 0),
            prevRuns,
            bd.proportions,
          )
        : Number(existing?.avg_proportions || 0);
    const nextAvgMatch =
      bd && bd.characterMatch > 0
        ? computeRollingAverage(
            Number(existing?.avg_character_match || 0),
            prevRuns,
            bd.characterMatch,
          )
        : Number(existing?.avg_character_match || 0);
    const nextAvgFrame =
      bd && bd.framing > 0
        ? computeRollingAverage(
            Number(existing?.avg_framing || 0),
            prevRuns,
            bd.framing,
          )
        : Number(existing?.avg_framing || 0);

    const nextRetryCount =
      Number(existing?.retry_count || 0) + (params.source === "retry" ? 1 : 0);

    const prevSignals = parseJsonArray<DesignLearningSignalEntry>(
      existing?.recent_signals,
    );
    const newSignal: DesignLearningSignalEntry = {
      ts: new Date().toISOString(),
      source: params.source,
      score,
      breakdown: bd,
      correctionNote: params.correctionNote?.trim().slice(0, 220) || null,
      wasAutoRetried: Boolean(params.wasAutoRetried),
    };
    const nextSignals = [...prevSignals, newSignal].slice(-MAX_RECENT_SIGNALS);

    let activeRules = parseJsonArray<string>(existing?.active_rules);
    let ruleSource = existing?.rule_source || "none";
    let baselineAvgScore =
      existing?.baseline_avg_score !== null &&
      existing?.baseline_avg_score !== undefined
        ? Number(existing.baseline_avg_score)
        : null;
    let postRuleRuns = Number(existing?.post_rule_runs || 0);
    let postRuleAvg =
      existing?.post_rule_avg !== null && existing?.post_rule_avg !== undefined
        ? Number(existing.post_rule_avg)
        : null;
    let lastDistilledAt = existing?.last_distilled_at
      ? new Date(existing.last_distilled_at)
      : null;

    // 1. Auto-validación & rollback seguro si había reglas activas y bajó la calidad
    let didRollbackThisRun = false;
    if (activeRules.length > 0 && score !== null) {
      postRuleAvg = computeRollingAverage(
        postRuleAvg ?? score,
        postRuleRuns,
        score,
      );
      postRuleRuns += 1;

      if (
        shouldRollbackLearnedRules({
          baselineAvg: baselineAvgScore,
          postRuleAvg,
          postRuleRuns,
        })
      ) {
        console.warn(
          `[DesignLearning] Auto-rollback on "${slug}": baseline=${baselineAvgScore} -> postRuleAvg=${postRuleAvg} over ${postRuleRuns} runs.`,
        );
        activeRules = [];
        ruleSource = "none";
        baselineAvgScore = null;
        postRuleRuns = 0;
        postRuleAvg = null;
        lastDistilledAt = new Date();
        didRollbackThisRun = true;
      }
    }

    // 2. Auto-destilación en background cuando aparecen debilidades recurrentes
    const hasMetricWeakness =
      nextTotalRuns >= 2 &&
      ((nextAvgProp > 0 && nextAvgProp < 7.6) ||
        (nextAvgFid > 0 && nextAvgFid < 7.8) ||
        (nextAvgMatch > 0 && nextAvgMatch < 7.6) ||
        (nextAvgFrame > 0 && nextAvgFrame < 7.6) ||
        nextRetryCount >= 2);
    const judgeNotesCount = nextSignals.filter((s) =>
      Boolean(s.correctionNote),
    ).length;
    const msSinceLastDistill = lastDistilledAt
      ? Date.now() - new Date(lastDistilledAt).getTime()
      : Infinity;
    const shouldDistill =
      !didRollbackThisRun &&
      (hasMetricWeakness || judgeNotesCount >= 2) &&
      (activeRules.length === 0 ||
        (postRuleRuns >= 3 && msSinceLastDistill > 60 * 60 * 1000));

    if (shouldDistill) {
      const aiRules = await distillRulesWithOpenAI({
        templateSlug: slug,
        stats: {
          totalRuns: nextTotalRuns,
          avgScore: nextAvgScore,
          avgPetFidelity: nextAvgFid,
          avgProportions: nextAvgProp,
          avgCharacterMatch: nextAvgMatch,
          avgFraming: nextAvgFrame,
          retryCount: nextRetryCount,
        },
        signals: nextSignals,
        existingRules: activeRules,
      });

      const resolvedRules =
        aiRules && aiRules.length > 0
          ? aiRules
          : deriveDeterministicRulesFromSignals({
              avgPetFidelity: nextAvgFid,
              avgProportions: nextAvgProp,
              avgCharacterMatch: nextAvgMatch,
              avgFraming: nextAvgFrame,
              totalRuns: nextTotalRuns,
              signals: nextSignals,
            });

      if (resolvedRules.length > 0) {
        activeRules = resolvedRules;
        ruleSource = ruleSource === "admin_feedback" ? "hybrid" : "auto_distilled";
        baselineAvgScore = nextAvgScore > 0 ? nextAvgScore : null;
        postRuleRuns = 0;
        postRuleAvg = null;
        lastDistilledAt = new Date();
      }
    }

    await dbUpsertProfile({
      template_slug: slug,
      total_runs: nextTotalRuns,
      avg_score: nextAvgScore,
      avg_pet_fidelity: nextAvgFid,
      avg_proportions: nextAvgProp,
      avg_character_match: nextAvgMatch,
      avg_framing: nextAvgFrame,
      retry_count: nextRetryCount,
      approval_count: Number(existing?.approval_count || 0),
      purchase_count: Number(existing?.purchase_count || 0),
      baseline_avg_score: baselineAvgScore,
      post_rule_runs: postRuleRuns,
      post_rule_avg: postRuleAvg,
      active_rules: activeRules,
      rule_source: ruleSource,
      recent_signals: nextSignals,
      last_distilled_at: lastDistilledAt,
    });

    invalidateDesignLearningCache(slug);
  } catch (err) {
    console.warn("[DesignLearning recordDesignGenerationSignal]:", err);
  }
}

/**
 * Feedback inmediato en 1 clic desde el modal "Probar" del Dashboard:
 * - "approve": consolida confianza y suma aprobación.
 * - "improve": destila y activa inmediatamente la regla para que la siguiente
 *   prueba o generación de cliente ya salga corregida.
 */
export async function recordAdminDesignFeedback(params: {
  templateSlug: string;
  verdict: "approve" | "improve";
  tags?: AdminFeedbackTag[];
  adminNote?: string | null;
  lastScore?: number | null;
}): Promise<DesignLearningProfileDTO | null> {
  const slug = String(params.templateSlug || "").trim().toLowerCase();
  if (!slug || !isDatabaseConfigured()) return null;

  const existing = await dbFindProfile(slug);

  const cleanTags = Array.isArray(params.tags)
    ? params.tags.filter((t): t is AdminFeedbackTag =>
        Boolean(ADMIN_FEEDBACK_TAG_RULES[t]),
      )
    : [];
  const cleanNote = params.adminNote?.trim().slice(0, 220) || null;

  const prevSignals = parseJsonArray<DesignLearningSignalEntry>(
    existing?.recent_signals,
  );
  const nextSignals: DesignLearningSignalEntry[] = [
    ...prevSignals,
    {
      ts: new Date().toISOString(),
      source: "admin_feedback" as const,
      verdict: params.verdict,
      tags: cleanTags,
      adminNote: cleanNote,
      score: typeof params.lastScore === "number" ? params.lastScore : null,
    },
  ].slice(-MAX_RECENT_SIGNALS);

  let activeRules = parseJsonArray<string>(existing?.active_rules);
  let ruleSource = existing?.rule_source || "none";
  let baselineAvgScore =
    existing?.baseline_avg_score !== null &&
    existing?.baseline_avg_score !== undefined
      ? Number(existing.baseline_avg_score)
      : null;
  let postRuleRuns = Number(existing?.post_rule_runs || 0);
  let postRuleAvg =
    existing?.post_rule_avg !== null && existing?.post_rule_avg !== undefined
      ? Number(existing.post_rule_avg)
      : null;
  let lastDistilledAt = existing?.last_distilled_at
    ? new Date(existing.last_distilled_at)
    : null;
  const nextApprovalCount =
    Number(existing?.approval_count || 0) +
    (params.verdict === "approve" ? 1 : 0);

  if (params.verdict === "improve" && (cleanTags.length > 0 || cleanNote)) {
    const aiRules = await distillRulesWithOpenAI({
      templateSlug: slug,
      stats: {
        totalRuns: Number(existing?.total_runs || 1),
        avgScore: Number(existing?.avg_score || params.lastScore || 7.5),
        avgPetFidelity: Number(existing?.avg_pet_fidelity || 7.5),
        avgProportions: Number(existing?.avg_proportions || 7.5),
        avgCharacterMatch: Number(existing?.avg_character_match || 7.5),
        avgFraming: Number(existing?.avg_framing || 7.5),
        retryCount: Number(existing?.retry_count || 0),
      },
      signals: nextSignals,
      existingRules: activeRules,
    });

    if (aiRules && aiRules.length > 0) {
      activeRules = aiRules;
    } else {
      const merged = [...activeRules];
      for (const tag of cleanTags) {
        const rule = ADMIN_FEEDBACK_TAG_RULES[tag];
        if (rule && !merged.includes(rule)) merged.unshift(rule);
      }
      if (cleanNote) {
        const noteRule = `Admin studio adjustment: ${cleanNote}`;
        if (!merged.includes(noteRule)) merged.unshift(noteRule);
      }
      activeRules = merged.slice(0, MAX_ACTIVE_RULES);
    }

    ruleSource =
      ruleSource === "auto_distilled" ? "hybrid" : "admin_feedback";
    baselineAvgScore =
      Number(existing?.avg_score || 0) > 0
        ? Number(existing?.avg_score)
        : params.lastScore ?? null;
    postRuleRuns = 0;
    postRuleAvg = null;
    lastDistilledAt = new Date();
  }

  const saved = await dbUpsertProfile({
    template_slug: slug,
    total_runs: Number(existing?.total_runs || 0),
    avg_score: Number(existing?.avg_score || 0),
    avg_pet_fidelity: Number(existing?.avg_pet_fidelity || 0),
    avg_proportions: Number(existing?.avg_proportions || 0),
    avg_character_match: Number(existing?.avg_character_match || 0),
    avg_framing: Number(existing?.avg_framing || 0),
    retry_count: Number(existing?.retry_count || 0),
    approval_count: nextApprovalCount,
    purchase_count: Number(existing?.purchase_count || 0),
    baseline_avg_score: baselineAvgScore,
    post_rule_runs: postRuleRuns,
    post_rule_avg: postRuleAvg,
    active_rules: activeRules,
    rule_source: ruleSource,
    recent_signals: nextSignals,
    last_distilled_at: lastDistilledAt,
  });

  invalidateDesignLearningCache(slug);
  return mapRowToDTO(saved);
}

/**
 * Refuerzo positivo cuando un cliente compra realmente un cuadro generado con este diseño.
 */
export async function recordDesignPurchaseSignals(
  templateSlugs: string[],
): Promise<void> {
  if (!isDatabaseConfigured() || !Array.isArray(templateSlugs)) return;
  const uniqueSlugs = Array.from(
    new Set(
      templateSlugs
        .map((s) => String(s || "").trim().toLowerCase())
        .filter((s) => s.length > 0 && s !== "fotolienzo" && s !== "custom-reference"),
    ),
  );
  if (uniqueSlugs.length === 0) return;

  await Promise.all(
    uniqueSlugs.map(async (slug) => {
      try {
        await dbIncrementPurchase(slug);
      } catch (err) {
        console.warn("[DesignLearning recordDesignPurchaseSignals]:", err);
      }
    }),
  );
}

export async function resetDesignLearnedRules(
  templateSlug: string,
): Promise<DesignLearningProfileDTO | null> {
  const slug = String(templateSlug || "").trim().toLowerCase();
  if (!slug || !isDatabaseConfigured()) return null;

  try {
    const updated = await dbResetProfileRules(slug);
    if (!updated) return null;
    invalidateDesignLearningCache(slug);
    return mapRowToDTO(updated);
  } catch (err) {
    console.warn("[DesignLearning resetDesignLearnedRules]:", err);
    return null;
  }
}

export async function listDesignLearningSummaries(): Promise<
  DesignLearningProfileDTO[]
> {
  if (!isDatabaseConfigured()) return [];
  try {
    const rows = await dbListProfiles();
    return rows.map(mapRowToDTO);
  } catch (err) {
    console.warn("[DesignLearning listDesignLearningSummaries]:", err);
    return [];
  }
}
