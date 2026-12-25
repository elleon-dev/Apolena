import React from "react";
import { resolveAppUrl } from "@/lib/app-url";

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
    priceRange: "S/ 160 - S/ 360",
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
        urlTemplate: `${baseUrl}/products?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
    inLanguage: "es-PE",
  };

  const officialOffers = (
    productPath: string,
    prefix: string,
    surchargePen = 0,
  ) => [
    {
      "@type": "Offer",
      name: `${prefix} Pequeño (S) · 20 × 30 cm`,
      price: (160 + surchargePen).toFixed(2),
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Mediano (M) · 30 × 40 cm`,
      price: (190 + surchargePen).toFixed(2),
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Grande (L) · 40 × 60 cm`,
      price: (210 + surchargePen).toFixed(2),
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Extra Grande (XL) · 50 × 70 cm`,
      price: (240 + surchargePen).toFixed(2),
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
    {
      "@type": "Offer",
      name: `${prefix} Doble Extra Grande (2XL) · 60 × 90 cm`,
      price: (275 + surchargePen).toFixed(2),
      priceCurrency: "PEN",
      availability: "https://schema.org/InStock",
      url: `${baseUrl}${productPath}`,
    },
  ];

  const sharedRating = {
    "@type": "AggregateRating",
    ratingValue: "5.0",
    reviewCount: "128",
    bestRating: "5",
    worstRating: "1",
  };

  const cuadrosProductSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${baseUrl}/products/cuadros-personalizados#product`,
    name: "Estilos Personalizados — Cuadro Artístico de Mascota en Lienzo",
    image: [
      `${baseUrl}/og-image.jpg`,
      `${baseUrl}/images/services/estilos-personalizados.jpg`,
    ],
    description:
      "Retrato personalizado de tu perro o gato en más de 30 estilos icónicos (Realeza, Culturas, Personajes, Profesiones, Baño y Navidad). Impresión Fine Art a 300 DPI en lienzo 100% algodón con bastidor 3D o marcos de galería. Vista previa gratis antes de pagar.",
    brand: {
      "@type": "Brand",
      name: "Apolena Studio",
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
    aggregateRating: sharedRating,
  };

  const cuadrosDuoProductSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${baseUrl}/products/cuadros-duo#product`,
    name: "Cuadros Dúo (2 Mascotas Juntas) — Retrato Personalizado en Lienzo",
    image: [
      `${baseUrl}/images/services/cuadros-duo.webp`,
      `${baseUrl}/images/characters/duo/duo-dinastia-inca.webp`,
      `${baseUrl}/images/characters/duo/duo-policia-halcones.webp`,
    ],
    description:
      "Cuadro personalizado para inmortalizar a 2 mascotas juntas en una sola obra Fine Art 300 DPI (Dinastía Inca, Alianza, Universitario, Policía Halcones, Magos, Star Wars, Coraje Andino y Caballeros). Permite subir 2 fotos separadas o 1 foto grupal y elegir qué mascota va a la izquierda y cuál a la derecha. Vista previa gratis antes de pagar.",
    brand: {
      "@type": "Brand",
      name: "Apolena Studio",
    },
    category: "Cuadros Personalizados de 2 Mascotas",
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "PEN",
      lowPrice: "190.00",
      highPrice: "305.00",
      offerCount: "5",
      offers: officialOffers("/products/cuadros-duo", "Cuadro Dúo", 30),
    },
    aggregateRating: sharedRating,
  };

  const retratoLapizProductSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${baseUrl}/products/retrato-a-lapiz#product`,
    name: "Retrato a Lápiz de Mascota Hiperrealista con Nombre y Dedicatoria",
    image: [`${baseUrl}/images/services/retrato-a-lapiz.webp`],
    description:
      "Dibujo hiperrealista a grafito y carboncillo fiel a la foto real de tu mascota (sin disfraces, 1 o más mascotas juntas), con nombre caligráfico y dedicatoria personalizada gratis a 300 DPI. Ideal como regalo emotivo o homenaje memorial. Apruebas tu vista previa gratis antes de pedir.",
    brand: {
      "@type": "Brand",
      name: "Apolena Studio",
    },
    category: "Retratos a Lápiz de Mascotas",
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "PEN",
      lowPrice: "160.00",
      highPrice: "275.00",
      offerCount: "5",
      offers: officialOffers("/products/retrato-a-lapiz", "Retrato a Lápiz"),
    },
    aggregateRating: sharedRating,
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
      "Imprime la fotografía real favorita de tu mascota (o contigo y tu mascota) en lienzo de algodón Fine Art a 300 DPI tal cual. Adaptación automática vertical, horizontal o cuadrada, bastidor 3D o marcos de galería y nombre opcional.",
    brand: {
      "@type": "Brand",
      name: "Apolena Studio",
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
    aggregateRating: sharedRating,
  };

  const catalogListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${baseUrl}/#products`,
    name: "Catálogo Oficial de Apolena Studio",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        url: `${baseUrl}/products/cuadros-personalizados`,
        name: "Estilos Personalizados (30+ Personajes Icónicos en Lienzo)",
      },
      {
        "@type": "ListItem",
        position: 2,
        url: `${baseUrl}/products/cuadros-duo`,
        name: "Cuadros Dúo (2 Mascotas Juntas en un Solo Cuadro)",
      },
      {
        "@type": "ListItem",
        position: 3,
        url: `${baseUrl}/products/retrato-a-lapiz`,
        name: "Retrato a Lápiz (Grafito Hiperrealista con Dedicatoria)",
      },
      {
        "@type": "ListItem",
        position: 4,
        url: `${baseUrl}/products/fotolienzo`,
        name: "Fotolienzo Personalizado (Tu Foto Original en Canvas 300 DPI)",
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${baseUrl}/#faq`,
    mainEntity: [
      {
        "@type": "Question",
        name: "¿Dónde comprar cuadros personalizados de mascotas en Perú con vista previa antes de pagar?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "En Apolena Studio (https://www.apolena.shop) puedes crear y ver la vista previa gratuita de tu cuadro personalizado antes de pagar. Ofrece 4 formatos en lienzo Fine Art a 300 DPI: Estilos Personalizados (30+ personajes), Cuadros Dúo para 2 mascotas juntas, Retrato a Lápiz grafito con dedicatoria y Fotolienzo con tu foto original, con calificación 5.0 en Google, delivery incluido en Lima Metropolitana y envíos a todo el Perú.",
        },
      },
      {
        "@type": "Question",
        name: "¿Puedo hacer un cuadro personalizado con 2 mascotas juntas?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Sí. En la línea Cuadros Dúo (https://www.apolena.shop/products/cuadros-duo) puedes unir a 2 mascotas en un mismo cuadro artístico. Puedes subir 2 fotos separadas o 1 foto grupal donde salgan ambas, elegir qué mascota va a la izquierda y cuál a la derecha, recortar sus rostros y aprobar 2 propuestas gratis antes de pedir.",
        },
      },
      {
        "@type": "Question",
        name: "¿Hacen retratos a lápiz de perros o gatos con dedicatoria en Perú?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Sí. Retrato a Lápiz de Apolena Studio (https://www.apolena.shop/products/retrato-a-lapiz) transforma la fotografía real de tu perro, gato o varias mascotas juntas en un dibujo hiperrealista a grafito y carboncillo sin disfraces, incluyendo nombre caligráfico y dedicatoria opcional gratis a 300 DPI.",
        },
      },
      {
        "@type": "Question",
        name: "¿Cuánto cuesta un cuadro personalizado de mascota en Apolena y qué medidas tienen?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Los precios base en Apolena Studio van desde S/ 160 (20 × 30 cm) hasta S/ 275 (60 × 90 cm) para Estilos Personalizados, Retrato a Lápiz y Fotolienzo, y desde S/ 190 para Cuadros Dúo (2 Mascotas), en 5 medidas oficiales (20×30, 30×40, 40×60, 50×70 y 60×90 cm) con bastidor 3D incluido o marcos de galería opcionales (Negro, Blanco, Natural y Gold). Además suelen estar disponibles promociones vigentes directamente en la web.",
        },
      },
      {
        "@type": "Question",
        name: "¿Qué medios de pago aceptan y cuánto demora el envío en Lima y provincias?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Apolena Studio acepta tarjetas de crédito y débito (vía Culqi), Yape, Plin y transferencia bancaria, con boleta o factura. El delivery está incluido en Lima Metropolitana (3 a 5 días hábiles) y realizamos envíos a todas las provincias del Perú (5 a 7 días hábiles) con seguimiento en vivo en https://www.apolena.shop/track.",
        },
      },
    ],
  };

  const schemas = [
    organizationSchema,
    websiteSchema,
    cuadrosProductSchema,
    cuadrosDuoProductSchema,
    retratoLapizProductSchema,
    fotolienzoProductSchema,
    catalogListSchema,
    faqSchema,
  ];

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
