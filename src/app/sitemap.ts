import { MetadataRoute } from "next";
import { resolveAppUrl } from "@/lib/app-url";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { buildCatalogCategoryHref } from "@/lib/catalog-routes";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = resolveAppUrl();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/productos`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.98,
    },
    {
      url: `${baseUrl}/productos/mas-vendidos`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.96,
    },
    {
      url: `${baseUrl}/productos/colecciones`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/productos/fotolienzo`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/producto/retrato-a-lapiz`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.94,
    },
    {
      url: `${baseUrl}/quienes-somos`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/contacto`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
    },
    {
      url: `${baseUrl}/track`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/terminos`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/privacidad`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];

  const dynamicEntries: MetadataRoute.Sitemap = [];
  const seenUrls = new Set(staticEntries.map((e) => e.url));

  const pushUnique = (entry: MetadataRoute.Sitemap[number]) => {
    if (seenUrls.has(entry.url)) return;
    seenUrls.add(entry.url);
    dynamicEntries.push(entry);
  };

  if (isDatabaseConfigured()) {
    try {
      const [categories, collections, templates] = await Promise.all([
        prisma.portraitCategory.findMany({
          where: { is_active: true, parent_id: null },
          orderBy: [{ position: "asc" }],
          select: { id: true, updated_at: true },
        }),
        prisma.portraitCollection.findMany({
          where: { is_active: true },
          orderBy: [{ position: "asc" }],
          select: { name: true, updated_at: true },
        }),
        prisma.characterTemplate.findMany({
          where: { is_available: true },
          orderBy: [{ is_featured: "desc" }, { position: "asc" }],
          select: { slug: true, updated_at: true },
        }),
      ]);

      for (const cat of categories) {
        pushUnique({
          url: `${baseUrl}${buildCatalogCategoryHref(cat.id)}`,
          lastModified: cat.updated_at || now,
          changeFrequency: "weekly",
          priority: 0.92,
        });
      }

      for (const col of collections) {
        pushUnique({
          url: `${baseUrl}/productos/coleccion/${encodeURIComponent(col.name.toLowerCase())}`,
          lastModified: col.updated_at || now,
          changeFrequency: "weekly",
          priority: 0.88,
        });
      }

      for (const tpl of templates) {
        if (!tpl.slug) continue;
        pushUnique({
          url: `${baseUrl}/producto/${encodeURIComponent(tpl.slug)}`,
          lastModified: tpl.updated_at || now,
          changeFrequency: "weekly",
          priority: 0.85,
        });
      }
    } catch (err) {
      console.warn("[sitemap] Fallback a URLs estáticas por error de BD:", err);
    }
  }

  return [...staticEntries, ...dynamicEntries];
}
