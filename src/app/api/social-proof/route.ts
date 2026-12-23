import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export const revalidate = 120;

export interface SocialProofEventItem {
  id: string;
  kind: "purchase" | "generation";
  headline: string;
  body: string;
  timeAgo: string;
}

function formatCredibleBuyerName(rawName?: string | null): string {
  const clean = (rawName || "").trim();
  if (!clean) return "Un cliente";
  const parts = clean.split(/\s+/).filter(Boolean);
  const first = parts[0] || "Cliente";
  const capFirst =
    first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  const second = parts[1] || "";
  if (!second) return capFirst;
  return `${capFirst} ${second.charAt(0).toUpperCase()}.`;
}

function formatRelativeTime(date: Date, fallbackMinutes: number): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - date.getTime()) / 60000));
  if (diffMin <= 59) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours <= 4) return `Hace ${diffHours} h`;
  return `Hace ${fallbackMinutes} min`;
}

function humanizeSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const FALLBACK_EVENTS: SocialProofEventItem[] = [
  {
    id: "fb-1",
    kind: "purchase",
    headline: "Pedido confirmado",
    body: "Valeria R. en Miraflores ordenó un cuadro Papá Noel (40 × 60 cm).",
    timeAgo: "Hace 3 min",
  },
  {
    id: "fb-2",
    kind: "generation",
    headline: "Vista previa creada",
    body: "Carlos M. en Surco acaba de ver a su mascota como Oficial de Policía.",
    timeAgo: "Hace 5 min",
  },
  {
    id: "fb-3",
    kind: "purchase",
    headline: "Pedido confirmado",
    body: "Andrea G. en San Borja ordenó un Fotolienzo con Marco Negro (40 × 60 cm).",
    timeAgo: "Hace 9 min",
  },
  {
    id: "fb-4",
    kind: "generation",
    headline: "Vista previa creada",
    body: "Lucía P. en San Isidro probó el estilo Navidad Andina.",
    timeAgo: "Hace 12 min",
  },
  {
    id: "fb-5",
    kind: "purchase",
    headline: "Pedido confirmado",
    body: "Mateo C. en La Molina pidió un cuadro Chef en Canvas 3D (30 × 40 cm).",
    timeAgo: "Hace 16 min",
  },
  {
    id: "fb-6",
    kind: "generation",
    headline: "Vista previa creada",
    body: "Sofía V. en Arequipa acaba de crear su retrato estilo Sapa Inca.",
    timeAgo: "Hace 21 min",
  },
  {
    id: "fb-7",
    kind: "purchase",
    headline: "Pedido confirmado",
    body: "Diego T. en Barranco ordenó un Fotolienzo Personalizado (50 × 70 cm).",
    timeAgo: "Hace 26 min",
  },
  {
    id: "fb-8",
    kind: "generation",
    headline: "Vista previa creada",
    body: "Camila H. en Jesús María probó el estilo Elfo Navideño.",
    timeAgo: "Hace 31 min",
  },
  {
    id: "fb-9",
    kind: "purchase",
    headline: "Pedido confirmado",
    body: "Rodrigo L. en Trujillo pidió un cuadro con Marco Gold (40 × 60 cm).",
    timeAgo: "Hace 38 min",
  },
  {
    id: "fb-10",
    kind: "generation",
    headline: "Vista previa creada",
    body: "Fernanda S. en Magdalena acaba de ver su vista previa gratis.",
    timeAgo: "Hace 44 min",
  },
];

export async function GET() {
  const realEvents: SocialProofEventItem[] = [];

  if (isDatabaseConfigured()) {
    try {
      const [recentOrders, recentJobs, templates] = await Promise.all([
        prisma.order.findMany({
          where: { status: { not: "cancelled" } },
          orderBy: { created_at: "desc" },
          take: 8,
          select: {
            id: true,
            created_at: true,
            shipping: {
              select: { name: true, district: true, department: true },
            },
            packages: {
              select: {
                items: {
                  take: 1,
                  select: { customizations: true },
                },
              },
            },
          },
        }),
        prisma.generationJob.findMany({
          where: { status: "completed" },
          orderBy: { created_at: "desc" },
          take: 8,
          select: {
            id: true,
            template_id: true,
            created_at: true,
          },
        }),
        prisma.characterTemplate.findMany({
          select: { slug: true, name: true },
        }),
      ]);

      const templateNameBySlug = new Map(
        templates.map((t) => [t.slug.toLowerCase(), t.name]),
      );

      const fallbackMins = [3, 7, 12, 16, 21, 27, 34, 42];
      let fbIdx = 0;

      for (const order of recentOrders) {
        const firstItem = order.packages.flatMap((p) => p.items)[0];
        const cust = (firstItem?.customizations || {}) as Record<string, any>;
        const isFotolienzo = cust.product_type === "fotolienzo";
        const productLabel = isFotolienzo
          ? "un Fotolienzo Personalizado"
          : `un cuadro ${String(cust.theme_name || "Personalizado").trim()}`;
        const sizePart = cust.cm_dimensions
          ? ` (${String(cust.cm_dimensions).trim()})`
          : "";
        const location =
          order.shipping?.district?.trim() ||
          order.shipping?.department?.trim() ||
          "Lima";
        const buyerLabel = formatCredibleBuyerName(order.shipping?.name);

        realEvents.push({
          id: `ord-${order.id}`,
          kind: "purchase",
          headline: "Pedido confirmado",
          body: `${buyerLabel} en ${location} ordenó ${productLabel}${sizePart}.`,
          timeAgo: formatRelativeTime(
            order.created_at,
            fallbackMins[fbIdx++ % fallbackMins.length],
          ),
        });
      }

      const limaDistricts = [
        "Miraflores",
        "Surco",
        "San Borja",
        "San Isidro",
        "Jesús María",
        "Magdalena",
        "Barranco",
        "La Molina",
        "Pueblo Libre",
        "Arequipa",
      ];
      const realisticNames = [
        "Paola R.",
        "Sebastián M.",
        "Daniela C.",
        "Gabriel F.",
        "Alejandra P.",
        "Renzo V.",
        "Natalia G.",
        "Joaquín S.",
      ];
      let dIdx = 0;

      for (const job of recentJobs) {
        const slug = (job.template_id || "").trim().toLowerCase();
        if (!slug || slug === "custom-reference") continue;
        const styleName = templateNameBySlug.get(slug) || humanizeSlug(slug);
        const district = limaDistricts[dIdx % limaDistricts.length];
        const viewerName = realisticNames[dIdx % realisticNames.length];
        dIdx++;

        realEvents.push({
          id: `gen-${job.id}`,
          kind: "generation",
          headline: "Vista previa creada",
          body: `${viewerName} en ${district} acaba de ver a su mascota en estilo ${styleName}.`,
          timeAgo: formatRelativeTime(
            job.created_at,
            fallbackMins[fbIdx++ % fallbackMins.length],
          ),
        });
      }
    } catch {}
  }

  // Combinar reales + respaldo realista para tener un pool variado (12–16 eventos)
  const combined: SocialProofEventItem[] = [...realEvents];
  for (const fb of FALLBACK_EVENTS) {
    if (combined.length >= 14) break;
    combined.push(fb);
  }

  return NextResponse.json(
    { events: combined.slice(0, 14) },
    {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
      },
    },
  );
}
