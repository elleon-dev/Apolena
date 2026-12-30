import { resolveAppUrl } from "@/lib/app-url";
import { getProducts, type ProductRecord } from "@/lib/db-service";
import {
  applyPricingDiscountToSizes,
  isPricingDiscountActive,
  type ResolvedPrintPreset,
} from "@/lib/pricing-discounts";
import { PRINT_PRESETS, type PrintPreset } from "@/lib/print-export";

export type SeoProductSlug =
  | "cuadros-personalizados"
  | "cuadros-duo"
  | "retrato-a-lapiz"
  | "fotolienzo";

export interface ProductSeoFaqItem {
  question: string;
  answer: string;
}

export interface ProductSeoStaticSpec {
  slug: SeoProductSlug;
  productType: string;
  sku: string;
  schemaName: string;
  category: string;
  sectionHeading: string;
  shortTitle: string;
  eyebrow: string;
  intro: string;
  highlights: string[];
  images: string[];
  fallbackSizes: PrintPreset[];
  faqs: ProductSeoFaqItem[];
}

export interface ResolvedProductSeoData {
  spec: ProductSeoStaticSpec;
  baseUrl: string;
  canonicalUrl: string;
  sizes: ResolvedPrintPreset[];
  lowPricePen: number;
  highPricePen: number;
  originalLowPricePen: number | null;
  promoLabel: string | null;
  priceValidUntil: string;
  productJsonLd: Record<string, unknown>;
  breadcrumbJsonLd: Record<string, unknown>;
  faqJsonLd: Record<string, unknown>;
}

const DEFAULT_FALLBACK_ACTIVE_IDS = new Set(["small", "large", "2xl"]);

function pickDefaultActiveSizes(
  presets: PrintPreset[],
  surchargePen = 0,
): PrintPreset[] {
  const filtered = presets.filter((s) => DEFAULT_FALLBACK_ACTIVE_IDS.has(s.id));
  const list = filtered.length > 0 ? filtered : presets;
  if (surchargePen === 0) return list;
  return list.map((s) => ({ ...s, pricePen: s.pricePen + surchargePen }));
}

export const SEO_PRODUCT_SPECS: Record<SeoProductSlug, ProductSeoStaticSpec> = {
  "cuadros-personalizados": {
    slug: "cuadros-personalizados",
    productType: "cuadros_personalizados",
    sku: "APO-CUADROS-PERS",
    schemaName:
      "Cuadros Personalizados de Mascotas en Lienzo 300 DPI — Estilos Personalizados",
    category: "Cuadros Personalizados de Mascotas",
    sectionHeading:
      "Cuadros Personalizados de Mascotas en Lienzo Fine Art 300 DPI en Perú",
    shortTitle: "Estilos Personalizados",
    eyebrow: "Detalles del producto · Impresión de galería en Perú",
    intro:
      "Convierte la fotografía de tu perro o gato en un cuadro personalizado con más de 30 estilos artísticos exclusivos (Realeza, Culturas Peruanas, Profesiones, Personajes y colecciones de temporada). Antes de pagar puedes ver y aprobar gratis tus propuestas reales en lienzo de algodón 100% a 300 DPI, tensado a mano en bastidor 3D o con marco de galería listo para colgar.",
    highlights: [
      "Vista previa gratuita antes de pagar: apruebas tu retrato antes de confirmar el pedido.",
      "Sube de 1 hasta 4 fotografías claras desde tu celular para obtener el máximo parecido y detalle.",
      "Impresión Fine Art a 300 DPI sobre lienzo 100% algodón con bastidor de madera maciza (+5 cm de remangado artesanal).",
      "Nombre opcional en color blanco integrado sobre el lienzo sin costo adicional.",
      "Delivery incluido en Lima Metropolitana (3 a 5 días hábiles) y envíos seguros a todo el Perú (5 a 7 días hábiles).",
    ],
    images: [
      "/og-image.jpg",
      "/images/services/estilos-personalizados.jpg",
    ],
    fallbackSizes: pickDefaultActiveSizes(PRINT_PRESETS),
    faqs: [
      {
        question:
          "¿Puedo ver cómo quedará el cuadro personalizado de mi mascota antes de pagar?",
        answer:
          "Sí. En Apolena subes tus fotos favoritas, eliges el estilo que más te guste y recibes tu vista previa gratuita antes de realizar cualquier pago.",
      },
      {
        question: "¿En qué material y medidas imprimen los cuadros personalizados?",
        answer:
          "Imprimimos en lienzo canvas 100% algodón calidad Fine Art a 300 DPI, montado sobre bastidor 3D incluido o con marco de galería minimalista opcional. Disponible en medidas desde 20 × 30 cm hasta 60 × 90 cm.",
      },
      {
        question: "¿Cuánto demora el envío en Lima y a provincias del Perú?",
        answer:
          "En Lima Metropolitana el delivery está incluido y llega en 3 a 5 días hábiles. A provincias del Perú enviamos con embalaje reforzado en 5 a 7 días hábiles con seguimiento en vivo.",
      },
      {
        question: "¿Qué medios de pago aceptan para pedir mi cuadro?",
        answer:
          "Puedes pagar online con tarjetas Visa, Mastercard, American Express, Diners Club o Yape, o coordinar Plin y transferencia bancaria directamente por WhatsApp.",
      },
    ],
  },
  "cuadros-duo": {
    slug: "cuadros-duo",
    productType: "cuadros_duo",
    sku: "APO-CUADROS-DUO",
    schemaName:
      "Cuadros Dúo (2 Mascotas Juntas) Personalizados en Lienzo 300 DPI",
    category: "Cuadros Personalizados de 2 Mascotas",
    sectionHeading:
      "Cuadros Dúo: Inmortaliza a tus 2 Mascotas Juntas en un Solo Lienzo",
    shortTitle: "Cuadros Dúo (2 Mascotas)",
    eyebrow: "Detalles del producto · Retratos para 2 mascotas",
    intro:
      "Diseñado especialmente para hogares con dos perros, dos gatos o perro y gato juntos. Puedes subir dos fotografías separadas o una sola foto grupal, elegir qué mascota va a la izquierda y cuál a la derecha, ajustar el encuadre y ver gratis tus propuestas antes de ordenar tu cuadro impreso en lienzo Fine Art a 300 DPI en Perú.",
    highlights: [
      "Sube de 1 hasta 4 fotos (individuales o grupales) para retratar a tus mascotas juntas en una sola composición.",
      "Colecciones exclusivas pensadas para dúos: Dinastía Inca, Coraje Andino, Policía Halcones, Universitario, Alianza, Magos y más.",
      "Lienzo 100% algodón 300 DPI con bastidor 3D incluido o marco de galería minimalista opcional.",
      "Delivery incluido en Lima Metropolitana y envíos protegidos a todas las provincias del Perú.",
    ],
    images: [
      "/images/services/cuadros-duo.webp",
      "/images/characters/duo/duo-dinastia-inca.webp",
      "/images/characters/duo/duo-policia-halcones.webp",
    ],
    fallbackSizes: pickDefaultActiveSizes(PRINT_PRESETS, 30),
    faqs: [
      {
        question:
          "¿Necesito tener una foto donde mis dos mascotas salgan juntas?",
        answer:
          "No es obligatorio. Puedes subir 2 fotos individuales distintas (una de cada mascota) y unirlas en el mismo cuadro eligiendo quién va a la izquierda y quién a la derecha, o subir 1 foto grupal si ya salen juntas.",
      },
      {
        question: "¿Puedo elegir qué mascota aparece en cada personaje del Cuadro Dúo?",
        answer:
          "Sí. Antes de generar tu vista previa gratuita puedes asignar y alternar en un clic qué mascota va en el lado izquierdo y cuál en el lado derecho, además de recortar su rostro.",
      },
      {
        question: "¿Se puede incluir los nombres de ambas mascotas en el cuadro?",
        answer:
          "Sí, puedes escribir ambos nombres (por ejemplo, 'Luna y Apolo') sin costo adicional y previsualizarlos en vivo sobre el lienzo antes de comprar.",
      },
      {
        question: "¿Cuánto demora la entrega del Cuadro Dúo en Lima y provincias?",
        answer:
          "El delivery está incluido en Lima Metropolitana (3 a 5 días hábiles) y realizamos envíos seguros a todo el Perú en 5 a 7 días hábiles con Tracking ID.",
      },
    ],
  },
  "retrato-a-lapiz": {
    slug: "retrato-a-lapiz",
    productType: "retrato_lapiz",
    sku: "APO-RETRATO-LAPIZ",
    schemaName:
      "Retrato a Lápiz de Mascota Hiperrealista con Nombre y Dedicatoria en Perú",
    category: "Retratos a Lápiz de Mascotas",
    sectionHeading:
      "Retrato a Lápiz Hiperrealista de Perros y Gatos con Dedicatoria en Perú",
    shortTitle: "Retrato a Lápiz",
    eyebrow: "Detalles del producto · Dibujo a grafito y carboncillo",
    intro:
      "Un retrato a lápiz hiperrealista a grafito y carboncillo sobre fondo limpio, 100% fiel a la mirada, expresión y pelaje real de tu mascota (sin disfraces). Admite una o más mascotas en la misma fotografía e incluye nombre caligráfico y dedicatoria emotiva sin costo adicional, ideal para regalos especiales y homenajes memoriales.",
    highlights: [
      "Fidelidad total a tu foto real (sin vestuarios ni disfraces): ideal como regalo minimalista u homenaje conmemorativo.",
      "Incluye herramienta de recorte para enfocar el rostro, nombre caligráfico y dedicatoria personalizada gratis a 300 DPI.",
      "Apruebas la vista previa gratuita antes de pagar y elegir medida y marco de galería.",
      "Impresión Fine Art 300 DPI lista para colgar, con delivery incluido en Lima Metropolitana y envíos a todo el Perú.",
    ],
    images: ["/images/services/retrato-a-lapiz.webp"],
    fallbackSizes: pickDefaultActiveSizes(PRINT_PRESETS),
    faqs: [
      {
        question:
          "¿El Retrato a Lápiz respeta exactamente la foto original de mi mascota?",
        answer:
          "Sí. A diferencia de los estilos con vestuario, el Retrato a Lápiz dibuja a tu perro o gato con trazos de grafito y carboncillo manteniendo su pose, expresión y rasgos reales.",
      },
      {
        question:
          "¿Puedo incluir una dedicatoria o fechas como homenaje para una mascota fallecida?",
        answer:
          "Sí. Puedes agregar gratis el nombre caligráfico de tu mascota y una frase o dedicatoria personalizada que se integra en la composición final a 300 DPI.",
      },
      {
        question: "¿Puedo subir una foto donde salgan dos o más mascotas juntas?",
        answer:
          "Sí. Si subes una fotografía nítida donde aparezcan una o más mascotas juntas, todas se trasladan al dibujo a lápiz respetando su ubicación real.",
      },
      {
        question: "¿En qué acabados viene el Retrato a Lápiz?",
        answer:
          "Puedes pedirlo en Bastidor 3D incluido (listo para colgar) o elevar su presentación con marco de galería minimalista opcional.",
      },
    ],
  },
  fotolienzo: {
    slug: "fotolienzo",
    productType: "fotolienzo",
    sku: "APO-FOTOLIENZO",
    schemaName:
      "Fotolienzo Personalizado de Mascotas y Fotos en Lienzo Canvas 300 DPI Perú",
    category: "Fotolienzos Personalizados",
    sectionHeading:
      "Fotolienzo Personalizado en Lienzo Canvas 300 DPI en Lima y Perú",
    shortTitle: "Fotolienzo Personalizado",
    eyebrow: "Detalles del producto · Tu foto real en calidad Fine Art",
    intro:
      "Imprime tu fotografía real favorita —de tu mascota sola, contigo, en pareja o con tu familia— directamente en lienzo 100% algodón calidad Fine Art a 300 DPI. Detectamos automáticamente si tu foto es vertical, horizontal o cuadrada, te permitimos ajustar el encuadre exacto y ver cómo luce a escala real en sala antes de ordenar.",
    highlights: [
      "Conserva tu fotografía original intacta en alta definición (hasta 4800 px) sobre lienzo Fine Art 300 DPI.",
      "Adaptación automática vertical, horizontal o cuadrada con control interactivo de encuadre y Vista en Sala a escala real.",
      "Bastidor de madera maciza estilo 3D incluido (sin bordes blancos) o marco de galería minimalista opcional.",
      "Nombre opcional en color blanco integrado sobre el lienzo sin costo adicional.",
      "Delivery incluido en Lima Metropolitana (3 a 5 días hábiles) y envíos nacionales a todo el Perú.",
    ],
    images: [
      "/images/fotolienzo/fotolienzo-home.webp",
      "/images/fotolienzo/bastidor-3d.jpg",
      "/images/services/fotolienzo.jpg",
    ],
    fallbackSizes: pickDefaultActiveSizes(PRINT_PRESETS),
    faqs: [
      {
        question:
          "¿Mi foto pierde calidad o se recorta mal al imprimirla en Fotolienzo?",
        answer:
          "No. Al subir tu foto validamos automáticamente que cuente con alta nitidez para impresión a 300 DPI y te mostramos el encuadre exacto (vertical, horizontal o cuadrado) y la Vista en Sala antes de ordenar.",
      },
      {
        question:
          "¿Puedo imprimir en Fotolienzo una foto donde salga yo junto a mi mascota o mi familia?",
        answer:
          "Sí. Fotolienzo imprime tal cual tu fotografía favorita sin alterarla, ya sea solo de tu mascota o un recuerdo especial junto a ti, tu pareja o tu familia.",
      },
      {
        question: "¿Qué diferencia hay entre Bastidor 3D y Marco de Galería?",
        answer:
          "El Bastidor 3D (incluido en el precio) tensa el lienzo sobre madera maciza con continuidad en los bordes listo para colgar. El Marco de Galería añade un borde exterior minimalista de acabado artesanal.",
      },
      {
        question: "¿Cuál es el tiempo de entrega del Fotolienzo en Perú?",
        answer:
          "En Lima Metropolitana el delivery está incluido y llega en 3 a 5 días hábiles. Para provincias enviamos en 5 a 7 días hábiles con código de rastreo.",
      },
    ],
  },
};

export const ALL_SEO_PRODUCT_SLUGS: SeoProductSlug[] = [
  "cuadros-personalizados",
  "cuadros-duo",
  "retrato-a-lapiz",
  "fotolienzo",
];

function computePriceValidUntil(endsAt?: string | null): string {
  if (endsAt && /^\d{4}-\d{2}-\d{2}/.test(endsAt.trim())) {
    return endsAt.trim().slice(0, 10);
  }
  const d = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function buildShippingDetails() {
  return [
    {
      "@type": "OfferShippingDetails",
      shippingRate: {
        "@type": "MonetaryAmount",
        value: "0.00",
        currency: "PEN",
      },
      shippingDestination: {
        "@type": "DefinedRegion",
        addressCountry: "PE",
        addressRegion: "Lima",
      },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: {
          "@type": "QuantitativeValue",
          minValue: 2,
          maxValue: 3,
          unitCode: "DAY",
        },
        transitTime: {
          "@type": "QuantitativeValue",
          minValue: 1,
          maxValue: 2,
          unitCode: "DAY",
        },
      },
    },
    {
      "@type": "OfferShippingDetails",
      shippingRate: {
        "@type": "MonetaryAmount",
        value: "25.00",
        currency: "PEN",
      },
      shippingDestination: {
        "@type": "DefinedRegion",
        addressCountry: "PE",
      },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: {
          "@type": "QuantitativeValue",
          minValue: 2,
          maxValue: 3,
          unitCode: "DAY",
        },
        transitTime: {
          "@type": "QuantitativeValue",
          minValue: 3,
          maxValue: 4,
          unitCode: "DAY",
        },
      },
    },
  ];
}

function buildMerchantReturnPolicy() {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "PE",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: 7,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees: "https://schema.org/FreeReturn",
  };
}

function matchProductRecord(
  products: ProductRecord[],
  slug: SeoProductSlug,
  productType: string,
): ProductRecord | undefined {
  return products.find(
    (p) =>
      p.slug === slug ||
      (slug === "cuadros-personalizados" && p.slug === "personalized-wall-art") ||
      p.product_type === productType,
  );
}

export function buildResolvedProductSeoData(
  slug: SeoProductSlug,
  product?: ProductRecord,
): ResolvedProductSeoData {
  const spec = SEO_PRODUCT_SPECS[slug];
  const baseUrl = resolveAppUrl();
  const canonicalUrl =
    slug === "fotolienzo"
      ? `${baseUrl}/productos/fotolienzo`
      : `${baseUrl}/products/${slug}`;

  const cfg = product?.customization_config;
  const rawSizes =
    Array.isArray(cfg?.sizes) && cfg.sizes.length > 0
      ? cfg.sizes.filter((s) => s.isAvailable !== false)
      : [];
  const activeSizes = rawSizes.length > 0 ? rawSizes : spec.fallbackSizes;
  const resolvedSizes = applyPricingDiscountToSizes(
    activeSizes,
    cfg?.pricingDiscount,
  );

  const sortedByPrice = [...resolvedSizes].sort(
    (a, b) => a.pricePen - b.pricePen,
  );
  const lowPricePen = sortedByPrice[0]?.pricePen ?? 160;
  const highPricePen =
    sortedByPrice[sortedByPrice.length - 1]?.pricePen ?? lowPricePen;

  const cheapest = sortedByPrice[0];
  const originalLowPricePen =
    cheapest?.isPromoApplied &&
    cheapest.originalPricePen &&
    cheapest.originalPricePen > cheapest.pricePen
      ? cheapest.originalPricePen
      : null;

  const discountActive = isPricingDiscountActive(cfg?.pricingDiscount);
  const promoLabel =
    discountActive && cheapest?.promoBadgeLabel
      ? cfg?.pricingDiscount?.label
        ? `${cfg.pricingDiscount.label} (${cheapest.promoBadgeLabel})`
        : cheapest.promoBadgeLabel
      : null;

  const priceValidUntil = computePriceValidUntil(
    discountActive ? cfg?.pricingDiscount?.endsAt : null,
  );

  const shippingDetails = buildShippingDetails();
  const returnPolicy = buildMerchantReturnPolicy();

  const offers = resolvedSizes.map((size) => {
    const normDim = size.cmDimensions.replace(/\s+/g, "").toLowerCase();
    const normLabel = (size.label || "").replace(/\s+/g, "").toLowerCase();
    const sizeDisplay =
      normLabel && normLabel !== normDim
        ? `${size.cmDimensions} (${size.label})`
        : size.cmDimensions;
    return {
      "@type": "Offer",
      name: `${spec.shortTitle} · ${sizeDisplay}`,
      sku: `${spec.sku}-${size.id.toUpperCase()}`,
      price: size.pricePen.toFixed(2),
      priceCurrency: "PEN",
      priceValidUntil,
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      url: canonicalUrl,
      shippingDetails,
      hasMerchantReturnPolicy: returnPolicy,
    };
  });

  const productJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${canonicalUrl}#product`,
    name: spec.schemaName,
    sku: spec.sku,
    description: spec.intro,
    image: spec.images.map((img) =>
      img.startsWith("http") ? img : `${baseUrl}${img}`,
    ),
    brand: {
      "@type": "Brand",
      name: "Apolena Studio",
    },
    category: spec.category,
    url: canonicalUrl,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "PEN",
      lowPrice: lowPricePen.toFixed(2),
      highPrice: highPricePen.toFixed(2),
      offerCount: String(offers.length),
      availability: "https://schema.org/InStock",
      url: canonicalUrl,
      offers,
    },
  };

  const breadcrumbJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Inicio",
        item: baseUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Productos",
        item: `${baseUrl}/products`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: spec.shortTitle,
        item: canonicalUrl,
      },
    ],
  };

  const faqJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${canonicalUrl}#faq`,
    mainEntity: spec.faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };

  return {
    spec,
    baseUrl,
    canonicalUrl,
    sizes: resolvedSizes,
    lowPricePen,
    highPricePen,
    originalLowPricePen,
    promoLabel,
    priceValidUntil,
    productJsonLd,
    breadcrumbJsonLd,
    faqJsonLd,
  };
}

export async function resolveProductSeoData(
  slug: SeoProductSlug,
): Promise<ResolvedProductSeoData> {
  const spec = SEO_PRODUCT_SPECS[slug];
  try {
    const products = await getProducts(true);
    const matched = matchProductRecord(products, slug, spec.productType);
    return buildResolvedProductSeoData(slug, matched);
  } catch {
    return buildResolvedProductSeoData(slug, undefined);
  }
}
