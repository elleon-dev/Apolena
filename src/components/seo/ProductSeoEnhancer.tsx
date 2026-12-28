import Link from "next/link";
import {
  ALL_SEO_PRODUCT_SLUGS,
  SEO_PRODUCT_SPECS,
  resolveProductSeoData,
  type SeoProductSlug,
} from "@/lib/seo-products";

interface ProductSeoEnhancerProps {
  slug: SeoProductSlug;
}

function formatSol(value: number): string {
  return Number.isInteger(value) ? `S/ ${value}` : `S/ ${value.toFixed(2)}`;
}

/**
 * Componente de servidor SSR que inyecta en cada página de producto:
 * 1) JSON-LD específico de esa URL (Product con precios reales de BD, BreadcrumbList y FAQPage).
 * 2) Bloque editorial visible y limpio con medidas/precios reales, especificaciones,
 *    preguntas frecuentes y enlaces internos entre los 4 productos oficiales de Apolena.
 *
 * Se renderiza en el `layout.tsx` de cada producto para garantizar HTML rico en el
 * primer byte para Googlebot incluso mientras el estudio interactivo hidrata.
 */
export async function ProductSeoEnhancer({ slug }: ProductSeoEnhancerProps) {
  const data = await resolveProductSeoData(slug);
  const { spec, sizes, lowPricePen, originalLowPricePen, promoLabel } = data;
  const siblingSlugs = ALL_SEO_PRODUCT_SLUGS.filter((s) => s !== slug);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data.productJsonLd),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data.breadcrumbJsonLd),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data.faqJsonLd),
        }}
      />

      <section
        aria-labelledby={`seo-heading-${slug}`}
        className="w-full bg-[#FAF7F2] border-t border-[#E8DEC8] text-[#141414]"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
          {/* Migas de pan semánticas + Resumen principal */}
          <div className="space-y-4 max-w-3xl">
            <nav
              aria-label="Ruta de navegación"
              className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500"
            >
              <Link href="/" className="hover:text-[#174B3D] transition-colors">
                Inicio
              </Link>
              <span aria-hidden="true">/</span>
              <Link
                href="/products"
                className="hover:text-[#174B3D] transition-colors"
              >
                Productos
              </Link>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#174B3D]">
                {spec.shortTitle}
              </span>
            </nav>

            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9A7438]">
              {spec.eyebrow}
            </p>

            <h2
              id={`seo-heading-${slug}`}
              className="font-serif text-2xl sm:text-3xl font-bold text-[#174B3D] leading-tight"
            >
              {spec.sectionHeading}
            </h2>

            <p className="text-sm sm:text-[15px] text-stone-700 leading-relaxed">
              {spec.intro}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E8DEC8] font-bold text-[#174B3D]">
                <span>Desde</span>
                {originalLowPricePen ? (
                  <span className="line-through text-stone-400 font-medium">
                    {formatSol(originalLowPricePen)}
                  </span>
                ) : null}
                <span>{formatSol(lowPricePen)}</span>
              </span>
              {promoLabel ? (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#9B1C24]/10 border border-[#9B1C24]/25 font-bold text-[#9B1C24]">
                  {promoLabel}
                </span>
              ) : null}
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-[#E8DEC8] font-medium text-stone-700">
                Delivery incluido en Lima · Envíos a todo el Perú
              </span>
            </div>
          </div>

          {/* Grilla 2 columnas: Ventajas + Medidas y Precios Oficiales */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
            <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E8DEC8] p-6 space-y-3.5">
              <h3 className="font-serif text-lg font-bold text-[#174B3D]">
                Qué incluye tu {spec.shortTitle} en Apolena
              </h3>
              <ul className="space-y-2.5 text-sm text-stone-700 leading-relaxed">
                {spec.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#174B3D] shrink-0"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E8DEC8] p-6 space-y-3.5">
              <h3 className="font-serif text-lg font-bold text-[#174B3D]">
                Medidas y precios vigentes ({sizes.length} formatos 300 DPI)
              </h3>
              <div className="divide-y divide-[#EFE7D8]">
                {sizes.map((size) => (
                  <div
                    key={size.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-stone-900">
                        {size.cmDimensions}{" "}
                        <span className="text-xs font-normal text-stone-500">
                          ({size.label})
                        </span>
                      </p>
                      <p className="text-xs text-stone-500">
                        Bastidor 3D incluido · Marcos de galería opcionales
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {size.isPromoApplied &&
                      size.originalPricePen &&
                      size.originalPricePen > size.pricePen ? (
                        <span className="block text-xs line-through text-stone-400">
                          {formatSol(size.originalPricePen)}
                        </span>
                      ) : null}
                      <span className="font-bold text-[#174B3D]">
                        {formatSol(size.pricePen)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-stone-500 pt-1">
                Aceptamos Tarjetas y Yape online (Culqi), además de Plin y
                transferencia bancaria vía WhatsApp. Emitimos Boleta o Factura.
              </p>
            </div>
          </div>

          {/* Preguntas Frecuentes del Producto (100% alineadas con FAQPage JSON-LD) */}
          <div className="space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#174B3D]">
              Preguntas frecuentes sobre {spec.shortTitle}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {spec.faqs.map((faq) => (
                <details
                  key={faq.question}
                  className="group bg-white rounded-2xl border border-[#E8DEC8] px-5 py-4"
                >
                  <summary className="cursor-pointer list-none font-semibold text-sm text-[#174B3D] flex items-center justify-between gap-3">
                    <span>{faq.question}</span>
                    <span
                      aria-hidden="true"
                      className="text-stone-400 group-open:rotate-45 transition-transform text-base font-bold shrink-0"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 text-xs sm:text-sm text-stone-600 leading-relaxed">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>

          {/* Enlazado interno a los otros formatos de Apolena */}
          <div className="pt-2 border-t border-[#E8DEC8] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-stone-500">
              Explora otros cuadros personalizados de mascotas:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {siblingSlugs.map((otherSlug) => (
                <Link
                  key={otherSlug}
                  href={`/products/${otherSlug}`}
                  className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#174B3D] hover:text-white border border-[#E8DEC8] text-xs font-semibold text-[#174B3D] transition-colors"
                >
                  {SEO_PRODUCT_SPECS[otherSlug].shortTitle}
                </Link>
              ))}
              <Link
                href="/products"
                className="px-3.5 py-1.5 rounded-full bg-[#174B3D]/10 hover:bg-[#174B3D] hover:text-white text-xs font-bold text-[#174B3D] transition-colors"
              >
                Ver catálogo completo
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
