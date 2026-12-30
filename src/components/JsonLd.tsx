import React from "react";
import { resolveAppUrl } from "@/lib/app-url";

/**
 * Schemas globales de identidad del sitio (Organization/OnlineStore, WebSite + SearchAction
 * e ItemList del catálogo).
 *
 * IMPORTANTE SEO: Los schemas `Product` individuales (con precios vigentes desde BD,
 * envío y devoluciones) viven exclusivamente en cada URL `/products/*` mediante
 * `<ProductSeoEnhancer />`, y el `FAQPage` de la portada vive exclusivamente en `/`,
 * evitando duplicación global en rutas secundarias y rich snippets desactualizados.
 */
export function JsonLd() {
  const baseUrl = resolveAppUrl();

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": ["Organization", "OnlineStore"],
    "@id": `${baseUrl}/#organization`,
    name: "Apolena Studio",
    alternateName: ["Apolena", "Apolena Perú", "Apolena Shop"],
    url: baseUrl,
    logo: `${baseUrl}/logo.png`,
    image: `${baseUrl}/og-image.jpg`,
    description:
      "Tienda peruana especializada en cuadros personalizados y productos personalizados para mascotas en lienzo Fine Art a 300 DPI: Estilos Personalizados (30+ personajes), Cuadros Dúo para 2 mascotas juntas, Retrato a Lápiz grafito con dedicatoria y Fotolienzo con tu foto original. Vista previa gratis antes de pagar, delivery incluido en Lima Metropolitana y envíos a todo el Perú.",
    areaServed: {
      "@type": "Country",
      name: "Perú",
    },
    priceRange: "S/ 91 - S/ 360",
    knowsAbout: [
      "Cuadros personalizados",
      "Productos personalizados para mascotas",
      "Cuadros personalizados de mascotas en Perú",
      "Cuadros Dúo de dos mascotas juntas",
      "Retratos a lápiz y grafito de perros y gatos",
      "Fotolienzos Fine Art 300 DPI en bastidor 3D y marcos de galería",
      "Regalos personalizados y homenajes memoriales para amantes de mascotas en Lima y provincias",
    ],
    address: {
      "@type": "PostalAddress",
      addressLocality: "Lima",
      addressRegion: "Lima",
      addressCountry: "PE",
    },
    contactPoint: {
      "@type": "ContactPoint",
      telephone: "+51-993-920-853",
      contactType: "customer service",
      areaServed: "PE",
      availableLanguage: ["Spanish"],
    },
    sameAs: [
      "https://www.instagram.com/apolenastudio",
      "https://www.tiktok.com/@apolenastudio",
      "https://www.facebook.com/profile.php?id=61596492996732",
    ],
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    url: baseUrl,
    name: "Apolena — Cuadros Personalizados y Productos Personalizados para Mascotas",
    alternateName: "Apolena",
    description:
      "Transforma la foto de tu mascota en un cuadro artístico personalizado, un Cuadro Dúo de 2 mascotas juntas, un Retrato a Lápiz grafito con dedicatoria o un Fotolienzo Fine Art 300 DPI. Delivery incluido en Lima Metropolitana y envíos a todo el Perú.",
    publisher: {
      "@id": `${baseUrl}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${baseUrl}/productos?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
    inLanguage: "es-PE",
  };

  const catalogListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${baseUrl}/#products`,
    name: "Catálogo Oficial de Cuadros Personalizados de Mascotas — Apolena Studio",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        url: `${baseUrl}/productos`,
        name: "Retratos Artísticos Personalizados (30+ Estilos en Lienzo Fine Art)",
      },
      {
        "@type": "ListItem",
        position: 2,
        url: `${baseUrl}/productos/multiples-mascotas`,
        name: "Retratos de Múltiples Mascotas (2 o más Mascotas en un Solo Cuadro)",
      },
      {
        "@type": "ListItem",
        position: 3,
        url: `${baseUrl}/producto/retrato-a-lapiz`,
        name: "Retrato a Lápiz (Grafito Hiperrealista con Dedicatoria)",
      },
      {
        "@type": "ListItem",
        position: 4,
        url: `${baseUrl}/productos/fotolienzo`,
        name: "Fotolienzo Personalizado (Tu Foto Original en Canvas 300 DPI)",
      },
    ],
  };

  const schemas = [organizationSchema, websiteSchema, catalogListSchema];

  return (
    <>
      {schemas.map((schema, idx) => (
        <script
          key={idx}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(schema),
          }}
        />
      ))}
    </>
  );
}
