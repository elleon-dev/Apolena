import React from "react";
import { resolveAppUrl } from "@/lib/app-url";

export function JsonLd() {
  const baseUrl = resolveAppUrl();

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${baseUrl}/#organization`,
    name: "Apolena",
    url: baseUrl,
    logo: `${baseUrl}/logo.png`,
    image: `${baseUrl}/og-image.jpg`,
    description:
      "Estudio peruano de cuadros personalizados para mascotas con inteligencia artificial (Estilos Personalizados) y Fotolienzos Fine Art a 300 DPI sobre lienzo de algodón en bastidor 3D o marcos de galería.",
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
    name: "Apolena — Cuadros Personalizados y Fotolienzos para Mascotas",
    description:
      "Transforma la foto de tu mascota en un cuadro artístico con IA o imprime tu fotografía favorita en Fotolienzo Fine Art 300 DPI. Delivery incluido en Lima Metropolitana y envíos a todo el Perú.",
    publisher: {
      "@id": `${baseUrl}/#organization`,
    },
    inLanguage: "es-PE",
  };

  const officialOffers = (productPath: string, prefix: string) => [
    {
      "@type": "Offer",
      name: `${prefix} Pequeño (S) · 20 × 30 cm`,
      price: "160.00",
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Mediano (M) · 30 × 40 cm`,
      price: "190.00",
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Grande (L) · 40 × 60 cm`,
      price: "210.00",
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Extra Grande (XL) · 50 × 70 cm`,
      price: "240.00",
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Doble Extra Grande (2XL) · 60 × 90 cm`,
      price: "275.00",
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
  ];

  const cuadrosProductSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${baseUrl}/products/cuadros-personalizados#product`,
    name: "Estilos Personalizados — Cuadro Artístico de Mascota con IA en Lienzo",
    image: [
      `${baseUrl}/og-image.jpg`,
      `${baseUrl}/images/services/estilos-personalizados.jpg`,
    ],
    description:
      "Retrato personalizado de tu perro o gato creado con IA en estilos de Realeza, Culturas, Personajes, Profesiones y Navidad. Impresión Fine Art a 300 DPI en lienzo 100% algodón con bastidor 3D o marcos de galería.",
    brand: {
      "@type": "Brand",
      name: "Apolena",
    },
    category: "Cuadros Personalizados de Mascotas",
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "PEN",
      lowPrice: "160.00",
      highPrice: "275.00",
      offerCount: "5",
      offers: officialOffers("/products/cuadros-personalizados", "Cuadro"),
    },
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: "4.9",
      reviewCount: "128",
      bestRating: "5",
      worstRating: "1",
    },
  };

  const fotolienzoProductSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${baseUrl}/products/fotolienzo#product`,
    name: "Fotolienzo Personalizado de Mascotas en Lienzo Fine Art 300 DPI",
    image: [
      `${baseUrl}/images/fotolienzo/bastidor-3d.jpg`,
      `${baseUrl}/images/fotolienzo/marco-gold.jpg`,
      `${baseUrl}/images/services/fotolienzo.jpg`,
    ],
    description:
      "Imprime la fotografía real favorita de tu mascota en lienzo de algodón Fine Art a 300 DPI sin fusión IA. Adaptación automática vertical, horizontal o cuadrada, bastidor 3D o marcos de galería y nombre opcional.",
    brand: {
      "@type": "Brand",
      name: "Apolena",
    },
    category: "Fotolienzos Personalizados",
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "PEN",
      lowPrice: "160.00",
      highPrice: "275.00",
      offerCount: "5",
      offers: officialOffers("/products/fotolienzo", "Fotolienzo"),
    },
  };

  const catalogListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${baseUrl}/#products`,
    name: "Productos Personalizados de Apolena",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        url: `${baseUrl}/products/cuadros-personalizados`,
        name: "Estilos Personalizados (Cuadros con IA)",
      },
      {
        "@type": "ListItem",
        position: 2,
        url: `${baseUrl}/products/fotolienzo`,
        name: "Fotolienzo Personalizado (Tu Foto en Lienzo 300 DPI)",
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organizationSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(websiteSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(cuadrosProductSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(fotolienzoProductSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(catalogListSchema),
        }}
      />
    </>
  );
}
