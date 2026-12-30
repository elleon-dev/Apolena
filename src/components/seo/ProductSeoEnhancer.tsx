import Link from "next/link";
import {
  resolveProductSeoData,
  type SeoProductSlug,
} from "@/lib/seo-products";

interface ProductSeoEnhancerProps {
  slug: SeoProductSlug;
}

function formatSol(value: number): string {
  return Number.isInteger(value) ? `S/ ${value}` : `S/ ${value.toFixed(2)}`;
}

function isDistinctLabel(cmDimensions: string, label?: string | null): boolean {
  if (!label) return false;
  return (
    cmDimensions.replace(/\s+/g, "").toLowerCase() !==
    label.replace(/\s+/g, "").toLowerCase()
  );
}

/**
 * Componente de servidor SSR que inyecta en cada página de producto:
 * 1) JSON-LD específico de esa URL (Product con precios reales de BD, BreadcrumbList y FAQPage).
 * 2) Una barra colapsable compacta (`<details>` cerrado por defecto, ~56 px) encima del Footer
 *    para priorizar la UX sin scroll innecesario, manteniendo el contenido 100% indexable y
 *    conforme con las políticas de Google Search.
 */
export async function ProductSeoEnhancer({ slug }: ProductSeoEnhancerProps) {
  const data = await resolveProductSeoData(slug);
  const { spec, sizes, lowPricePen, originalLowPricePen, promoLabel } = data;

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
        className="w-full bg-[#F2F4F3] border-t border-stone-200/80 text-[#111816]"
      >
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <details className="group">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-3 py-1.5 text-xs sm:text-[13px] text-stone-600 hover:text-[#111816] transition-colors select-none [&::-webkit-details-marker]:hidden">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <span className="font-semibold text-[#111816]">
                  Detalles de {spec.shortTitle}
                </span>
                <span aria-hidden="true" className="text-stone-300">
                  ·
                </span>
                <span className="text-stone-500">
                  Medidas 300 DPI, envíos y preguntas frecuentes
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-stone-200/90 text-[11px] font-semibold text-[#111816] tabular-nums">
                  Desde {formatSol(lowPricePen)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#111816] shrink-0">
                <span className="hidden sm:inline group-open:hidden">
                  Ver información
                </span>
                <span className="hidden sm:group-open:inline">Ocultar</span>
                <span
                  aria-hidden="true"
                  className="w-5 h-5 rounded-full border border-stone-300 bg-white inline-flex items-center justify-center text-sm leading-none transition-transform duration-200 group-open:rotate-45"
                >
                  +
                </span>
              </span>
            </summary>

            <div className="pt-5 pb-5 mt-2 border-t border-stone-200/80 space-y-6">
              {/* Migas de pan semánticas + Resumen principal */}
              <div className="space-y-3 max-w-3xl">
                <nav
                  aria-label="Ruta de navegación"
                  className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500"
                >
                  <Link
                    href="/"
                    className="hover:text-[#111816] transition-colors"
                  >
                    Inicio
                  </Link>
                  <span aria-hidden="true">/</span>
                  <Link
                    href="/productos"
                    className="hover:text-[#111816] transition-colors"
                  >
                    Productos
                  </Link>
                  <span aria-hidden="true">/</span>
                  <span className="font-semibold text-[#111816]">
                    {spec.shortTitle}
                  </span>
                </nav>

                <h2
                  id={`seo-heading-${slug}`}
                  className="font-serif italic text-xl sm:text-2xl font-bold text-[#111816] leading-tight"
                >
                  {spec.sectionHeading}
                </h2>

                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {spec.intro}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200/90 font-bold text-[#111816] tabular-nums">
                    <span>Desde</span>
                    {originalLowPricePen ? (
                      <span className="line-through text-stone-400 font-medium">
                        {formatSol(originalLowPricePen)}
                      </span>
                    ) : null}
                    <span>{formatSol(lowPricePen)}</span>
                  </span>
                  {promoLabel ? (
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-primary-600 font-semibold text-white">
                      {promoLabel}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-stone-200/90 font-medium text-stone-700">
                    Delivery incluido en Lima · Envíos a todo el Perú
                  </span>
                </div>
              </div>

              {/* Grilla 2 columnas: Ventajas + Medidas y Precios Oficiales */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200/80 p-5 space-y-3">
                  <h3 className="font-sans text-sm sm:text-[15px] font-bold text-[#111816]">
                    Qué incluye tu {spec.shortTitle} en Apolena
                  </h3>
                  <ul className="space-y-2 text-xs sm:text-sm text-stone-600 leading-relaxed">
                    {spec.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200/80 p-5 space-y-3">
                  <h3 className="font-sans text-sm sm:text-[15px] font-bold text-[#111816]">
                    Medidas y precios vigentes ({sizes.length} formatos 300 DPI)
                  </h3>
                  <div className="divide-y divide-stone-200/70">
                    {sizes.map((size) => (
                      <div
                        key={size.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#111816]">
                            {size.cmDimensions}
                            {isDistinctLabel(size.cmDimensions, size.label) ? (
                              <span className="text-xs font-normal text-stone-500">
                                {" "}
                                ({size.label})
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[11px] sm:text-xs text-stone-500">
                            Bastidor 3D incluido · Marco de galería opcional
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          {size.isPromoApplied &&
                          size.originalPricePen &&
                          size.originalPricePen > size.pricePen ? (
                            <span className="block text-[11px] line-through text-stone-400">
                              {formatSol(size.originalPricePen)}
                            </span>
                          ) : null}
                          <span className="font-bold text-[#111816]">
                            {formatSol(size.pricePen)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] sm:text-xs text-stone-500 pt-1">
                    Aceptamos Visa, Mastercard, Amex, Diners Club y Yape online,
                    además de Plin y transferencia bancaria vía WhatsApp.
                    Emitimos Boleta o Factura.
                  </p>
                </div>
              </div>

              {/* Preguntas Frecuentes del Producto */}
              <div className="space-y-3">
                <h3 className="font-sans text-sm sm:text-[15px] font-bold text-[#111816]">
                  Preguntas frecuentes sobre {spec.shortTitle}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {spec.faqs.map((faq) => (
                    <div
                      key={faq.question}
                      className="bg-white rounded-2xl border border-stone-200/80 px-4 py-3.5 space-y-1.5"
                    >
                      <h4 className="font-semibold text-xs sm:text-sm text-[#111816]">
                        {faq.question}
                      </h4>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        {faq.answer}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Enlazado interno actualizado al catálogo v2 */}
              <div className="pt-3 border-t border-stone-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">
                  Explora más estilos en Apolena:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/productos/mas-vendidos"
                    className="px-3 py-1 rounded-full bg-white hover:bg-[#111816] hover:text-white border border-stone-200/90 text-xs font-semibold text-[#111816] transition-colors"
                  >
                    Los más vendidos
                  </Link>
                  <Link
                    href="/productos/perros"
                    className="px-3 py-1 rounded-full bg-white hover:bg-[#111816] hover:text-white border border-stone-200/90 text-xs font-semibold text-[#111816] transition-colors"
                  >
                    Perros
                  </Link>
                  <Link
                    href="/productos/gatos"
                    className="px-3 py-1 rounded-full bg-white hover:bg-[#111816] hover:text-white border border-stone-200/90 text-xs font-semibold text-[#111816] transition-colors"
                  >
                    Gatos
                  </Link>
                  <Link
                    href="/productos/mascotas-y-duenos"
                    className="px-3 py-1 rounded-full bg-white hover:bg-[#111816] hover:text-white border border-stone-200/90 text-xs font-semibold text-[#111816] transition-colors"
                  >
                    Mascotas y dueños
                  </Link>
                  {slug !== "fotolienzo" && (
                    <Link
                      href="/productos/fotolienzo"
                      className="px-3 py-1 rounded-full bg-white hover:bg-[#111816] hover:text-white border border-stone-200/90 text-xs font-semibold text-[#111816] transition-colors"
                    >
                      Fotolienzo
                    </Link>
                  )}
                  <Link
                    href="/productos"
                    className="px-3 py-1 rounded-full bg-[#111816] hover:bg-primary text-xs font-semibold text-white transition-colors"
                  >
                    Ver catálogo completo
                  </Link>
                </div>
              </div>
            </div>
          </details>
        </div>
      </section>
    </>
  );
}
