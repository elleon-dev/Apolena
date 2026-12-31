import { NextResponse } from "next/server";
import { isAdminRole } from "@/lib/auth";
import { getAuthoritativeSessionUser } from "@/lib/db-service";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import {
  listDesignLearningSummaries,
  type DesignLearningProfileDTO,
} from "@/lib/design-learning-engine";

export const dynamic = "force-dynamic";

type RangeKey = "7d" | "30d" | "all";

function resolveSinceDate(range: RangeKey): Date | null {
  if (range === "7d") {
    return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  }
  if (range === "30d") {
    return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  }
  return null;
}

export interface StyleInsightItem {
  id: string;
  name: string;
  imageUrl: string | null;
  category: string | null;
  testedCount: number;
  purchasedUnits: number;
  revenuePen: number;
  conversionRate: number;
  avgQualityScore?: number | null;
  activeRules?: string[];
  ruleSource?: DesignLearningProfileDTO["ruleSource"];
}

export interface BreakdownInsightItem {
  label: string;
  units: number;
  revenuePen: number;
  sharePct: number;
}

export interface CatalogInsightsResponse {
  range: RangeKey;
  summary: {
    totalTested: number;
    totalOrders: number;
    paidOrders: number;
    totalUnitsSold: number;
    totalRevenuePen: number;
    overallConversionRate: number;
    learnedDesignsCount?: number;
    avgGlobalQualityScore?: number | null;
  };
  styles: StyleInsightItem[];
  sizes: BreakdownInsightItem[];
  frames: BreakdownInsightItem[];
  products: BreakdownInsightItem[];
  learningProfiles?: DesignLearningProfileDTO[];
}

export async function GET(request: Request) {
  try {
    const user = await getAuthoritativeSessionUser(request);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Acceso denegado. Se requieren permisos de Administrador." },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const rawRange = (url.searchParams.get("range") || "30d").toLowerCase();
    const range: RangeKey =
      rawRange === "7d" || rawRange === "all" ? rawRange : "30d";
    const sinceDate = resolveSinceDate(range);

    if (!isDatabaseConfigured()) {
      return NextResponse.json<CatalogInsightsResponse>({
        range,
        summary: {
          totalTested: 0,
          totalOrders: 0,
          paidOrders: 0,
          totalUnitsSold: 0,
          totalRevenuePen: 0,
          overallConversionRate: 0,
        },
        styles: [],
        sizes: [],
        frames: [],
        products: [],
      });
    }

    const dateFilter = sinceDate ? { gte: sinceDate } : undefined;

    // Consultas agregadas y ligeras en paralelo (escalables a miles de registros)
    const [testedGroups, templates, validOrders, learningProfiles] =
      await Promise.all([
        prisma.generationJob.groupBy({
          by: ["template_id"],
          where: {
            status: "completed",
            ...(dateFilter ? { created_at: dateFilter } : {}),
          },
          _count: { _all: true },
        }),
        prisma.characterTemplate.findMany({
          select: {
            slug: true,
            name: true,
            category: true,
            character_image_url: true,
          },
        }),
        prisma.order.findMany({
          where: {
            status: { not: "cancelled" },
            ...(dateFilter ? { created_at: dateFilter } : {}),
          },
          select: {
            id: true,
            payment_status: true,
            total_amount: true,
            packages: {
              select: {
                items: {
                  select: {
                    quantity: true,
                    subtotal: true,
                    customizations: true,
                  },
                },
              },
            },
          },
        }),
        listDesignLearningSummaries(),
      ]);

    const learningBySlug = new Map(
      learningProfiles.map((lp) => [lp.templateSlug.toLowerCase(), lp]),
    );

    const templateBySlug = new Map(
      templates.map((t) => [t.slug.toLowerCase(), t]),
    );
    const templateByName = new Map(
      templates.map((t) => [t.name.trim().toLowerCase(), t]),
    );

    const styleAcc = new Map<
      string,
      {
        id: string;
        name: string;
        imageUrl: string | null;
        category: string | null;
        testedCount: number;
        purchasedUnits: number;
        revenuePen: number;
      }
    >();

    let totalTested = 0;
    for (const row of testedGroups) {
      const rawKey = (row.template_id || "").trim();
      if (!rawKey) continue;
      const count = row._count._all;
      totalTested += count;

      const tpl =
        templateBySlug.get(rawKey.toLowerCase()) ||
        templateByName.get(rawKey.toLowerCase());
      const canonicalId = tpl ? tpl.slug : rawKey;
      const existing = styleAcc.get(canonicalId) || {
        id: canonicalId,
        name: tpl?.name || rawKey,
        imageUrl: tpl?.character_image_url || null,
        category: tpl?.category || null,
        testedCount: 0,
        purchasedUnits: 0,
        revenuePen: 0,
      };
      existing.testedCount += count;
      styleAcc.set(canonicalId, existing);
    }

    const sizeAcc = new Map<string, { units: number; revenuePen: number }>();
    const frameAcc = new Map<string, { units: number; revenuePen: number }>();
    const productAcc = new Map<string, { units: number; revenuePen: number }>();

    let totalOrders = validOrders.length;
    let paidOrders = 0;
    let totalUnitsSold = 0;
    let totalRevenuePen = 0;

    for (const order of validOrders) {
      if (order.payment_status === "paid_full") {
        paidOrders += 1;
      }
      totalRevenuePen += Number(order.total_amount || 0);

      for (const pkg of order.packages) {
        for (const item of pkg.items) {
        const qty = Math.max(1, Number(item.quantity || 1));
        const sub = Number(item.subtotal || 0);
        totalUnitsSold += qty;

        const cust = (item.customizations || {}) as Record<string, any>;
        const productType =
          cust.product_type === "fotolienzo"
            ? "Fotolienzo Personalizado"
            : "Estilos Personalizados";

        const pEntry = productAcc.get(productType) || {
          units: 0,
          revenuePen: 0,
        };
        pEntry.units += qty;
        pEntry.revenuePen += sub;
        productAcc.set(productType, pEntry);

        // Medida
        const sizeLabel = String(
          cust.cm_dimensions || cust.size_label || "Sin medida",
        ).trim();
        const sEntry = sizeAcc.get(sizeLabel) || { units: 0, revenuePen: 0 };
        sEntry.units += qty;
        sEntry.revenuePen += sub;
        sizeAcc.set(sizeLabel, sEntry);

        // Marco
        const frameLabel = String(
          cust.frame_name || "Canvas - Estilo 3D",
        ).trim();
        const fEntry = frameAcc.get(frameLabel) || { units: 0, revenuePen: 0 };
        fEntry.units += qty;
        fEntry.revenuePen += sub;
        frameAcc.set(frameLabel, fEntry);

        // Estilo (solo para Estilos Personalizados)
        if (cust.product_type !== "fotolienzo") {
          const rawThemeId = String(cust.theme_id || "").trim();
          const rawThemeName = String(cust.theme_name || "").trim();
          const tpl =
            (rawThemeId && templateBySlug.get(rawThemeId.toLowerCase())) ||
            (rawThemeName && templateByName.get(rawThemeName.toLowerCase())) ||
            null;
          const canonicalId = tpl?.slug || rawThemeId || rawThemeName;
          if (canonicalId) {
            const existing = styleAcc.get(canonicalId) || {
              id: canonicalId,
              name: tpl?.name || rawThemeName || rawThemeId,
              imageUrl: tpl?.character_image_url || null,
              category: tpl?.category || null,
              testedCount: 0,
              purchasedUnits: 0,
              revenuePen: 0,
            };
            existing.purchasedUnits += qty;
            existing.revenuePen += sub;
            styleAcc.set(canonicalId, existing);
          }
        }
      }
      }
    }

    const styles: StyleInsightItem[] = Array.from(styleAcc.values())
      .map((s) => {
        const lp = learningBySlug.get(s.id.toLowerCase());
        return {
          ...s,
          revenuePen: Number(s.revenuePen.toFixed(2)),
          conversionRate:
            s.testedCount > 0
              ? Number(((s.purchasedUnits / s.testedCount) * 100).toFixed(1))
              : s.purchasedUnits > 0
                ? 100
                : 0,
          avgQualityScore:
            lp && lp.avgScore > 0 ? Number(lp.avgScore.toFixed(1)) : null,
          activeRules: lp?.activeRules || [],
          ruleSource: lp?.ruleSource || "none",
        };
      })
      .sort(
        (a, b) =>
          b.testedCount - a.testedCount || b.purchasedUnits - a.purchasedUnits,
      );

    const scoredProfiles = learningProfiles.filter((lp) => lp.avgScore > 0);
    const avgGlobalQualityScore =
      scoredProfiles.length > 0
        ? Number(
            (
              scoredProfiles.reduce((acc, p) => acc + p.avgScore, 0) /
              scoredProfiles.length
            ).toFixed(1),
          )
        : null;
    const learnedDesignsCount = learningProfiles.filter(
      (lp) => lp.activeRules.length > 0,
    ).length;

    const toBreakdown = (
      map: Map<string, { units: number; revenuePen: number }>,
    ): BreakdownInsightItem[] =>
      Array.from(map.entries())
        .map(([label, val]) => ({
          label,
          units: val.units,
          revenuePen: Number(val.revenuePen.toFixed(2)),
          sharePct:
            totalUnitsSold > 0
              ? Number(((val.units / totalUnitsSold) * 100).toFixed(1))
              : 0,
        }))
        .sort((a, b) => b.units - a.units || b.revenuePen - a.revenuePen);

    const overallConversionRate =
      totalTested > 0
        ? Number(((totalOrders / totalTested) * 100).toFixed(1))
        : 0;

    return NextResponse.json<CatalogInsightsResponse>({
      range,
      summary: {
        totalTested,
        totalOrders,
        paidOrders,
        totalUnitsSold,
        totalRevenuePen: Number(totalRevenuePen.toFixed(2)),
        overallConversionRate,
        learnedDesignsCount,
        avgGlobalQualityScore,
      },
      styles,
      sizes: toBreakdown(sizeAcc),
      frames: toBreakdown(frameAcc),
      products: toBreakdown(productAcc),
      learningProfiles,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "No se pudieron cargar los insights." },
      { status: 500 },
    );
  }
}
