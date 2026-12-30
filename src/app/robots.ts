import { MetadataRoute } from "next";
import { resolveAppUrl } from "@/lib/app-url";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveAppUrl();

  const privatePaths = [
    "/admin",
    "/admin/*",
    "/dashboard",
    "/dashboard/*",
    "/partner",
    "/partner/*",
    "/api/*",
    "/cart",
    "/cart/*",
    "/checkout",
    "/checkout/*",
    "/orders",
    "/orders/*",
    "/profile",
    "/profile/*",
    "/preview/*",
    "/personalizar/*",
    "/customize/*",
    "/vista-previa/*",
    "/crear/*",
    "/auth/callback",
    "/auth/reset-password",
    "/auth/forgot-password",
  ];

  const publicPaths = [
    "/",
    "/productos",
    "/productos/*",
    "/producto/*",
    "/products",
    "/products/*",
    "/quienes-somos",
    "/contacto",
    "/track",
    "/llms.txt",
    "/llms-full.txt",
  ];

  const aiCrawlers = [
    "GPTBot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "ClaudeBot",
    "anthropic-ai",
    "PerplexityBot",
    "Google-Extended",
    "Applebot-Extended",
    "Meta-ExternalAgent",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privatePaths,
      },
      ...aiCrawlers.map((userAgent) => ({
        userAgent,
        allow: publicPaths,
        disallow: privatePaths,
      })),
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
